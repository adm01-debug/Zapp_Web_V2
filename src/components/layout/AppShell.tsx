import { Suspense, useCallback, forwardRef, lazy, useMemo } from 'react';
 import { ZenModeToggle } from '@/components/layout/ZenModeToggle';
 import { VoiceActionBridge } from '@/components/layout/VoiceActionBridge';
import { ActiveCallBar } from '@/components/calls/ActiveCallBar';
import { LayoutProvider } from '@/contexts/LayoutContext';
import { useViewTransition } from '@/hooks/ui/useViewTransition';
import { cn } from '@/lib/utils';
import { Sidebar } from '@/components/layout/Sidebar';
import { OnboardingChecklist } from '@/components/onboarding/OnboardingChecklist';
import { ViewRouter } from '@/pages/ViewRouter';
import { EntradaDeepLinkZapp } from '@/components/system/EntradaDeepLinkZapp';
import { ViewLoadingFallback } from '@/components/layout/ViewLoadingFallback';
import { RouteLoadingBar } from '@/components/ui/route-loading-bar';
 const MobileShell = lazy(() => import('@/components/mobile/MobileShell').then(m => ({ default: m.MobileShell })));
 import { A11yBoilerplate } from '@/components/layout/A11yBoilerplate';
import { useIsMobile } from '@/hooks/ui/use-mobile';
import { useSwipeNavigation } from '@/hooks/ui/useSwipeNavigation';
import { useZenMode } from '@/hooks/ui/useZenMode';
import { useNavShortcuts } from '@/hooks/ui/useNavShortcuts';
import { useAgentPresenceJoin } from '@/hooks/crm/useAgentPresence';

interface AppShellProps {
  currentView: string;
  setCurrentView: (viewId: string) => void;
  userId?: string;
  canGoBack: boolean;
  canGoForward: boolean;
  goBack: () => void;
  goForward: () => void;
  breadcrumbTrail: string[];
  navDirectionRef: React.MutableRefObject<'forward' | 'back'>;
  profile: { name?: string | null; avatar_url?: string | null } | null;
  userEmail: string;
  signOut: () => void;
  unreadNotifications: number;
  /** PE-31 — total de não lidas do Teams (mesma fonte do selo do Chat). */
  teamsUnread?: number;
  showChecklist: boolean;
  loading: boolean;
}

export const AppShell = forwardRef<HTMLDivElement, AppShellProps>(function AppShell({
  currentView,
  setCurrentView,
  userId,
  canGoBack,
  canGoForward,
  goBack,
  goForward,
  breadcrumbTrail,
  navDirectionRef,
  profile,
  userEmail,
  signOut,
  unreadNotifications,
  teamsUnread,
  showChecklist,
  loading,
}, _ref) {
  const isMobile = useIsMobile();
  useAgentPresenceJoin(userId);
  const { isZen, toggleZen } = useZenMode();
  const showFloatingZenToggle = currentView === 'team-chat';
  const { startTransition } = useViewTransition();

  const handleViewChange = useCallback((viewId: string) => {
    startTransition(() => setCurrentView(viewId));
  }, [startTransition, setCurrentView]);

  const layoutContextValue = useMemo(
    () => ({ hidePageBreadcrumbs: false, isZen, toggleZen }),
    [isZen, toggleZen]
  );
  useNavShortcuts(handleViewChange);

  // Mobile edge-swipe navigation
  useSwipeNavigation({
    onSwipeBack: goBack,
    onSwipeForward: goForward,
    canGoBack,
    canGoForward,
    enabled: isMobile,
    edgeWidth: 20,
    threshold: 60,
  });

  return (
    <div className="flex h-screen max-h-screen min-h-screen h-[100dvh] max-h-[100dvh] min-h-[100dvh] bg-background overflow-hidden relative">
      <RouteLoadingBar isLoading={loading} />

       <A11yBoilerplate />

      {/* Mobile wrapper */}
      {isMobile && (
        <Suspense fallback={null}>
          <MobileShell
            currentView={currentView}
            setCurrentView={setCurrentView}
            profile={profile}
            userEmail={userEmail}
            signOut={signOut}
            unreadNotifications={unreadNotifications}
            teamsUnread={teamsUnread}
          />
        </Suspense>
      )}

      {/* Desktop Sidebar — hidden in zen mode */}
      {!isMobile && !isZen && (
        <Sidebar
          currentView={currentView}
          onViewChange={handleViewChange}
          inboxBadge={unreadNotifications || undefined}
          teamsBadge={teamsUnread || undefined}
          profile={profile}
          userEmail={userEmail}
          signOut={signOut}
          canGoBack={canGoBack}
          onGoBack={goBack}
        />
      )}

      <LayoutProvider value={layoutContextValue}>
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <main
          id="main-content"
          role="main"
          aria-label="Conteúdo principal"
          tabIndex={-1}
          className={cn(
            'flex flex-1 items-stretch overflow-hidden relative min-w-0 min-h-0 focus:outline-2 focus:outline-primary/40 focus:outline-offset-[-2px]',
            isMobile && 'pt-12 pb-[56px]'
          )}
        >
          {/* T69: a chamada em curso vive no topo do main, acima do conteudo. */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <ActiveCallBar />
            {/* Link externo (ex.: cobrança do Promo Finance) → abre a conversa
                certa já com o texto do atendente pronto para revisão. */}
            <EntradaDeepLinkZapp onNavigate={handleViewChange} />
            {isMobile && showChecklist && currentView === 'dashboard' && (
              <div className="shrink-0 px-4 pt-4">
                <OnboardingChecklist onNavigate={handleViewChange} startCollapsed />
              </div>
            )}
            <div className="flex min-h-0 min-w-0 flex-1 items-stretch overflow-hidden">

           {!isMobile && showFloatingZenToggle && <ZenModeToggle isZen={isZen} toggleZen={toggleZen} />}
          {!isMobile && showChecklist && currentView === 'dashboard' && (
            <div className="absolute top-4 right-4 z-20 w-96 max-w-[calc(100%-2rem)]">
              <OnboardingChecklist onNavigate={handleViewChange} />
            </div>
          )}

          <Suspense fallback={<ViewLoadingFallback />}>
                <ViewRouter
                  currentView={currentView}
                  userId={userId}
                  canGoBack={canGoBack}
                  canGoForward={canGoForward}
                  onGoBack={goBack}
                  onGoForward={goForward}
                  breadcrumbTrail={breadcrumbTrail}
                  onNavigateTo={handleViewChange}
                />
          </Suspense>
              </div>
          </div>
      </main>
      </div>
      </LayoutProvider>

       {!isMobile && <VoiceActionBridge onNavigate={handleViewChange} />}

    </div>
  );
});
