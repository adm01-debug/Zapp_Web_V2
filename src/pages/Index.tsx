import React, { useState, useEffect, useCallback, useRef, forwardRef, memo, useMemo, lazy, Suspense, useTransition } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigationHistory } from '@/hooks/system/useNavigationHistory';
import { useNavigate } from 'react-router-dom';
import { SLANotificationProvider } from '@/components/notifications/SLANotificationProvider';
import { GoalNotificationProvider } from '@/components/notifications/GoalNotificationProvider';
import { TourProvider, DEFAULT_ONBOARDING_STEPS, useTour } from '@/components/onboarding/OnboardingTour';
import { useGlobalKeyboard } from '@/components/keyboard/GlobalKeyboardProvider';
import { useAuth } from '@/hooks/auth/useAuth';
import { useOnboarding } from '@/hooks/ui/useOnboarding';
import { useOnboardingChecklist } from '@/hooks/ui/useOnboardingChecklist';
import { useTranscriptionNotifications } from '@/hooks/communication/useTranscriptionNotifications';
import { logAudit } from '@/lib/audit';
import { useKeyboardNavigation } from '@/hooks/ui/useKeyboardNavigation';
import { useGmailOAuth } from '@/hooks/integrations/useGmailOAuth';
import { useInboxUnreadTotal } from '@/hooks/inbox/useInboxUnreadTotal';
import { useDeepLinkTelefone } from '@/hooks/system/useDeepLinkTelefone';
import { Sparkles } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { toast } from 'sonner';

// Lazy load non-critical secondary components
const WelcomeModal = lazy(() => import('@/components/onboarding/WelcomeModal').then(m => ({ default: m.WelcomeModal })));
const OfflineIndicator = lazy(() => import('@/components/ui/offline-indicator').then(m => ({ default: m.OfflineIndicator })));
const ConnectionToast = lazy(() => import('@/components/ui/offline-indicator').then(m => ({ default: m.ConnectionToast })));
const SupabaseConnectivityBanner = lazy(() => import('@/components/ui/supabase-connectivity-banner').then(m => ({ default: m.SupabaseConnectivityBanner })));
const EvolutionFlavorSync = lazy(() => import('@/components/evolution/EvolutionFlavorSync').then(m => ({ default: m.EvolutionFlavorSync })));
const EvolutionDisconnectBanner = lazy(() => import('@/components/alerts/EvolutionDisconnectBanner').then(m => ({ default: m.EvolutionDisconnectBanner })));
const UnstableConnectionsBanner = lazy(() => import('@/components/alerts/UnstableConnectionsBanner').then(m => ({ default: m.UnstableConnectionsBanner })));
const MfaAdminNudge = lazy(() => import('@/components/security/MfaAdminNudge').then(m => ({ default: m.MfaAdminNudge })));
// E35 — pré-carrega em tempo ocioso os chunks das views quentes (Chat/Teams/Email/Dashboard).
// Não entra no bundle inicial: todos continuam lazy, apenas saem antes do clique.
const HotRoutePrefetcher = lazy(() => import('@/components/performance/HotRoutePrefetcher').then(m => ({ default: m.HotRoutePrefetcher })));

const IndexContent = forwardRef<HTMLDivElement>(function IndexContent(_props, _ref) {
   const navigate = useNavigate();
   const { user, profile, signOut } = useAuth();
  const { hasCompletedOnboarding, loading: loadingOnboarding, completeOnboarding } = useOnboarding();
  const { startTour } = useTour();
  const { currentView, navigateTo: rawNavigateTo, goBack: rawGoBack, goForward: rawGoForward, canGoBack, canGoForward, breadcrumbTrail } = useNavigationHistory('inbox');
  const navDirectionRef = useRef<'forward' | 'back'>('forward');
  const [isPending, startTransition] = useTransition();

  // Only run checklist queries when on dashboard view
  const { isComplete: checklistComplete, isDismissed: checklistDismissed } = useOnboardingChecklist({
    enabled: currentView === 'dashboard',
  });

  const setCurrentView = useCallback((viewId: string) => {
    navDirectionRef.current = 'forward';
    rawNavigateTo(viewId);
  }, [rawNavigateTo]);

  const goBack = useCallback(() => {
    startTransition(() => {
      navDirectionRef.current = 'back';
      rawGoBack();
    });
  }, [rawGoBack]);

  const goForward = useCallback(() => {
    startTransition(() => {
      navDirectionRef.current = 'forward';
      rawGoForward();
    });
  }, [rawGoForward]);

  const [welcomeDismissed, setWelcomeDismissed] = useState(false);

  const { registerNavigationHandler, unregisterNavigationHandler } = useGlobalKeyboard();

  useEffect(() => {
    registerNavigationHandler(setCurrentView);
    return () => unregisterNavigationHandler();
  }, [registerNavigationHandler, unregisterNavigationHandler, setCurrentView]);

  const canGoBackMemo = useMemo(() => canGoBack, [canGoBack]);
  useKeyboardNavigation({ goBack, goForward, setCurrentView, canGoBack: canGoBackMemo });

  // Defer transcription notifications by 2s after mount to not block first paint
  const [notifReady, setNotifReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setNotifReady(true), 2000);
    return () => clearTimeout(t);
  }, []);
  useTranscriptionNotifications({ enabled: !!user && notifReady });

  const showChecklist = !checklistComplete && !checklistDismissed && currentView === 'dashboard';

   const hasLoggedAudit = useRef(false);
   useEffect(() => {
     if (user && !hasLoggedAudit.current) {
       hasLoggedAudit.current = true;
       void logAudit({ action: 'login', details: { email: user.email } });
     }
   }, [user]);
 
   useGmailOAuth(user, false, setCurrentView);

  // PE-30/31 — o shell recebia `unreadNotifications={0}` fixo: nem o selo do Chat
  // nem o do Teams existiam. Uma única instância do hook alimenta as duas barras
  // (lateral e do celular) e o título da aba; sem sessão ele não consulta nem
  // abre canal (`enabled`).
  const unreadTotal = useInboxUnreadTotal(!!user);

  // Deep link `?view=inbox&telefone=<numero>`: o link de WhatsApp dos outros
  // sistemas aponta para cá, e a conversa abre na inbox da equipe.
  useDeepLinkTelefone();

  const showWelcome = !welcomeDismissed && !loadingOnboarding
    && hasCompletedOnboarding === false && !!user;

  if (!user) return <LoadingSplash />;

  return (
    <SLANotificationProvider>
      <GoalNotificationProvider>
        <AppShell
          currentView={currentView}
          setCurrentView={setCurrentView}
          userId={user.id}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          goBack={goBack}
          goForward={goForward}
          breadcrumbTrail={breadcrumbTrail}
          navDirectionRef={navDirectionRef}
          profile={profile}
          userEmail={user.email || ''}
          signOut={signOut}
          unreadNotifications={unreadTotal.count}
          teamsUnread={unreadTotal.teams}
          showChecklist={showChecklist}
          loading={false}
        />

        <Suspense fallback={null}>
          <OfflineIndicator />
          <SupabaseConnectivityBanner />
          <ConnectionToast />
          <EvolutionDisconnectBanner />
          <UnstableConnectionsBanner />
          <EvolutionFlavorSync />
          <MfaAdminNudge onNavigate={setCurrentView} />
          <HotRoutePrefetcher />
          <WelcomeModal
            isOpen={showWelcome}
            onClose={() => { setWelcomeDismissed(true); completeOnboarding(); }}
            onStartTour={() => {
              setWelcomeDismissed(true);
              setTimeout(() => startTour(DEFAULT_ONBOARDING_STEPS), 400);
            }}
            userName={profile?.name}
          />
        </Suspense>
      </GoalNotificationProvider>
    </SLANotificationProvider>
  );
});

function LoadingSplash() {
  return (
    <div
      className="flex items-center justify-center h-screen bg-background relative overflow-hidden"
      role="status"
      aria-busy="true"
      aria-label="Carregando aplicação"
    >
      <div className="absolute inset-0">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-primary-glow/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
      </div>
      <div className="text-center relative z-10 animate-fade-in">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 relative animate-pulse"
          style={{ background: 'var(--gradient-primary)' }}
        >
          <Sparkles className="w-8 h-8 text-primary-foreground" />
        </div>
        <h2 className="font-display text-xl font-semibold text-foreground mb-2">Carregando</h2>
        <p className="text-muted-foreground text-sm">Preparando sua experiência...</p>
        <div className="flex gap-1.5 justify-center mt-6" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-2 h-2 rounded-full bg-primary animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

const Index = memo(forwardRef<HTMLDivElement>(function Index(_props, _ref) {
  const { user } = useAuth();
  const { completeOnboarding } = useOnboarding();

  if (!user) {
    return <LoadingSplash />;
  }

  return (
    <TourProvider onComplete={completeOnboarding}>
      <IndexContent />
    </TourProvider>
  );
}));

export default Index;
