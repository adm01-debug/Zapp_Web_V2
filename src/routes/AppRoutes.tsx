import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Suspense, lazy, useState, type ReactNode } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { Sparkles } from "lucide-react";
import { ErrorBoundary } from "@/components/errors/ErrorBoundary";
import { PageTransitionProvider } from "@/components/transitions";

// Route components
const Index = lazyWithRetry(() => import("../pages/Index"));
const Auth = lazyWithRetry(() => import("../pages/Auth"));
const NotFound = lazyWithRetry(() => import("../pages/NotFound"));
const ForgotPassword = lazyWithRetry(() => import("../pages/ForgotPassword"));
const ResetPassword = lazyWithRetry(() => import("../pages/ResetPassword"));
const VerifyEmail = lazyWithRetry(() => import("../pages/VerifyEmail"));
const SSOCallback = lazyWithRetry(() => import("../pages/SSOCallback"));
const TwoFactorAuth = lazyWithRetry(() => import("../pages/TwoFactorAuth"));
const QueueDetails = lazyWithRetry(() => import("../pages/QueueDetails"));
const QueuesComparison = lazyWithRetry(() => import("../pages/QueuesComparison"));
const SLADashboard = lazyWithRetry(() => import("../pages/SLADashboard"));
const SLAHistory = lazyWithRetry(() => import("../pages/SLAHistory"));
const RolesPage = lazyWithRetry(() => import("../pages/admin/RolesPage"));
const RateLimitDashboard = lazyWithRetry(() => import("../pages/admin/RateLimitDashboard"));
const ContactAuditPage = lazyWithRetry(() => import("../pages/admin/ContactAuditPage"));
const ContactProtectionPage = lazyWithRetry(() => import("../pages/admin/ContactProtectionPage"));
const LinkPreviewCachePage = lazyWithRetry(() => import("../pages/admin/LinkPreviewCachePage"));
const Install = lazyWithRetry(() => import("../pages/Install"));
const AccessDenied = lazyWithRetry(() => import("../pages/AccessDenied"));
const ChatPopup = lazyWithRetry(() => import("../pages/ChatPopup"));

function RouteLoadingFallback() {
  return (
    <div className="flex items-center justify-center h-screen bg-background" role="status" aria-busy="true" aria-label="Carregando página">
      <div className="text-center space-y-6 max-w-xs w-full px-4">
        <div className="w-20 h-20 rounded-3xl bg-primary/10 flex items-center justify-center mx-auto animate-pulse-soft border border-primary/20 shadow-glow-primary/20">
          <Sparkles className="w-10 h-10 text-primary" aria-hidden="true" />
        </div>
        <div className="space-y-3">
          <div className="h-5 w-40 bg-muted rounded-full mx-auto animate-pulse-soft" />
          <div className="h-3 w-28 bg-muted/60 rounded-full mx-auto animate-pulse-soft" />
        </div>
        <span className="sr-only">Carregando página...</span>
      </div>
    </div>
  );
}

/**
 * Boundary das rotas. Fica DENTRO do Router (usa `useLocation`) para que
 * trocar de rota limpe o erro: o `resetKey` muda junto com o `pathname`, o
 * ErrorBoundary zera o estado e a tela nova tenta renderizar. Sem isso, o erro
 * de uma rota prendia o usuario numa tela de texto fixo ("Erro ao carregar
 * roteamento") sem botao e sem saida — navegar nao adiantava.
 *
 * "Tentar novamente" bumpa um contador local para relancar a MESMA rota (o
 * pathname nao muda, entao o resetKey precisa desse sufixo para forcar o reset).
 */
function RotaErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [tentativa, setTentativa] = useState(0);

  return (
    <ErrorBoundary
      resetKey={`${location.pathname}::${tentativa}`}
      fallback={
        <div
          className="min-h-screen flex items-center justify-center bg-background p-4 text-center"
          role="alert"
        >
          <div className="max-w-md space-y-4">
            <p className="text-muted-foreground">
              Nao foi possivel carregar esta tela. Tente de novo ou va para outra area.
            </p>
            <button
              onClick={() => setTentativa((n) => n + 1)}
              className="px-6 py-2 bg-primary text-primary-foreground rounded-md font-medium min-h-11"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      }
    >
      {children}
    </ErrorBoundary>
  );
}

export function AppRoutes() {
  return (
    <RotaErrorBoundary>
      <Suspense fallback={<RouteLoadingFallback />}>
        <PageTransitionProvider>
        <Routes>
          {/* Rota publica: a tela de acesso negado abre sem papel. */}
          <Route {...{ path: '/access-denied' }} element={<AccessDenied />} />
          <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/auth/callback" element={<SSOCallback />} />
          <Route path="/2fa" element={<TwoFactorAuth />} />
          <Route path="/install" element={<Install />} />
          <Route
            path="/chat-popup/:contactId"
            element={
              <ProtectedRoute>
                <ChatPopup />
              </ProtectedRoute>
            }
          />
          <Route
            path="/queue/:id"
            element={
              <ProtectedRoute requiredRoles={["admin", "supervisor"]}>
                <QueueDetails />
              </ProtectedRoute>
            }
          />
          <Route
            path="/queues/comparison"
            element={
              <ProtectedRoute requiredRoles={["admin", "supervisor"]}>
                <QueuesComparison />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sla"
            element={
              <ProtectedRoute requiredRoles={["admin", "supervisor"]}>
                <SLADashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sla/history"
            element={
              <ProtectedRoute requiredRoles={["admin", "supervisor"]}>
                <SLAHistory />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/roles"
            element={
              <ProtectedRoute requiredRoles={["admin"]}>
                <RolesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/rate-limit"
            element={
              <ProtectedRoute requiredRoles={["admin"]}>
                <RateLimitDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/auditoria-contatos"
            element={
              <ProtectedRoute requiredRoles={["admin", "supervisor"]}>
                <ContactAuditPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/protecao-contatos"
            element={
              <ProtectedRoute requiredRoles={["admin"]}>
                <ContactProtectionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/cache-previas"
            element={
              <ProtectedRoute requiredRoles={["admin", "supervisor"]}>
                <LinkPreviewCachePage />
              </ProtectedRoute>
            }
          />
          <Route path="/multiplix" element={<Navigate to="/?view=multiplix" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </PageTransitionProvider>
      </Suspense>
    </RotaErrorBoundary>
  );
}
