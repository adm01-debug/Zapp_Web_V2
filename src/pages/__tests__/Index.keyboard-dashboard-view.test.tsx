/**
 * P2 #447 — REGRESSÃO DE INTEGRAÇÃO do atalho "Ir para Dashboard" (Ctrl+2).
 *
 * O defeito original: a ação `go-to-dashboard` do registry global de atalhos só
 * chamava `navigate('/')`, então a view do shell continuava `inbox`. Um teste
 * que olhasse apenas o efeito colateral do aviso passaria com o bug de pé — por
 * isso este teste observa o PONTO QUE RECEBE A VIEW: o `currentView` entregue
 * ao `AppShell`.
 *
 * Fluxo coberto (o mesmo do app):
 *   GlobalKeyboardProvider → useGlobalKeyboardShortcuts (registry global)
 *     → `navigateToView('dashboard')` (fonte única em
 *       `src/hooks/system/useNavigationHistory.ts`: grava `?view=dashboard` e
 *       emite `zapp:navigate`)
 *     → `useNavigationHistory` do `Index` (escuta `zapp:navigate`)
 *     → prop `currentView` do `AppShell`.
 *
 * Com a implementação antiga (`navigate('/')`) a URL canônica seguia
 * `?view=inbox`, nenhum `zapp:navigate` saía e o shell recebia `inbox` — as duas
 * asserções de mudança do primeiro caso falham.
 *
 * Observação de escopo: cartão só de regressão. Nenhum arquivo de produção foi
 * tocado; a correção do hook `go-to-dashboard` em
 * `src/hooks/ui/useGlobalKeyboardShortcuts.ts` (5dc966476, entrada equivalente
 * na branch do dia em dbf679062) já está na base, e é ela que faz o fluxo real
 * passar. Os dublês abaixo são só os painéis e hooks de dados do shell, que não
 * participam do fluxo em teste.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, screen, act, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

// ---------------------------------------------------------------------------
// Dublês mínimos — só o que o shell puxa e não participa do fluxo do atalho.
// ---------------------------------------------------------------------------

vi.mock('sonner', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

// O cliente real carrega a URL/chave de produção fixas no código; nada aqui
// precisa dele (e a guarda de rede do setup recusa qualquer chamada real).
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), channel: vi.fn(), removeChannel: vi.fn(), auth: {} },
}));
vi.mock('@/lib/audit', () => ({ logAudit: vi.fn() }));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'u-regressao-ctrl2', email: 'regressao@local.test' },
    profile: { name: 'Regressão Ctrl+2' },
    signOut: vi.fn(),
  }),
}));
const onboarding = vi.hoisted(() => ({
  complete: true,
  loading: false,
  completeOnboarding: vi.fn(),
}));
vi.mock('@/hooks/ui/useOnboarding', () => ({
  useOnboarding: () => ({
    hasCompletedOnboarding: onboarding.complete,
    loading: onboarding.loading,
    completeOnboarding: onboarding.completeOnboarding,
  }),
}));
vi.mock('@/hooks/ui/useOnboardingChecklist', () => ({
  useOnboardingChecklist: () => ({ isComplete: true, isDismissed: true }),
}));
vi.mock('@/hooks/communication/useTranscriptionNotifications', () => ({
  useTranscriptionNotifications: () => undefined,
}));
vi.mock('@/hooks/integrations/useGmailOAuth', () => ({
  useGmailOAuth: () => undefined,
}));
// PE-30/31: o total de não lidas (Chat/Teams) é fonte de SELO, não participa do
// fluxo do atalho. O dublê entrega número NÃO nulo para o caso que prova que a
// página repassa o número do hook (e não um `0` cravado) ao shell.
const naoLidas = vi.hoisted(() => ({ count: 0, teams: 0 }));
vi.mock('@/hooks/inbox/useInboxUnreadTotal', () => ({
  useInboxUnreadTotal: () => naoLidas,
}));
// Setas/voltar-avançar ficam fora do fluxo do Ctrl+2.
vi.mock('@/hooks/ui/useKeyboardNavigation', () => ({
  useKeyboardNavigation: () => undefined,
}));
vi.mock('@/components/onboarding/OnboardingTour', () => ({
  TourProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useTour: () => ({ startTour: vi.fn() }),
  DEFAULT_ONBOARDING_STEPS: [],
}));
vi.mock('@/components/notifications/GoalNotificationProvider', () => ({
  GoalNotificationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
// O provider de SLA abre queries (`useSLANotifications`) — dado de shell, não do
// fluxo do atalho.
vi.mock('@/components/notifications/SLANotificationProvider', () => ({
  SLANotificationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Painéis secundários do shell (todos lazy no `Index`): fora do escopo.
vi.mock('@/components/onboarding/WelcomeModal', () => ({
  WelcomeModal: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => isOpen
    ? <div role="dialog" aria-label="Boas-vindas"><button onClick={onClose}>Fechar boas-vindas</button></div>
    : null,
}));
vi.mock('@/components/ui/offline-indicator', () => ({
  OfflineIndicator: () => null,
  ConnectionToast: () => null,
}));
vi.mock('@/components/alerts/EvolutionDisconnectBanner', () => ({
  EvolutionDisconnectBanner: () => null,
}));
vi.mock('@/components/security/MfaAdminNudge', () => ({ MfaAdminNudge: () => null }));
vi.mock('@/components/performance/HotRoutePrefetcher', () => ({
  HotRoutePrefetcher: () => null,
}));
// E43: o sincronizador de flavor da Evolution roda uma query e não desenha nada.
// No app real ele fica dentro do `QueryClientProvider`; este dublê entrega o
// mesmo comportamento (nada na tela) sem depender do provider.
vi.mock('@/components/evolution/EvolutionFlavorSync', () => ({
  EvolutionFlavorSync: () => null,
}));

// O ponto que RECEBE a view — é aqui que a regressão é observada. O dublê
// publica `currentView` no DOM para a asserção ler o que o shell de verdade
// receberia.
vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ currentView, unreadNotifications, teamsUnread }: {
    currentView: string;
    unreadNotifications?: number;
    teamsUnread?: number;
  }) => (
    <div
      data-testid="app-shell"
      data-view={currentView}
      data-nao-lidas={String(unreadNotifications)}
      data-teams-nao-lidas={String(teamsUnread)}
    />
  ),
}));

import Index from '@/pages/Index';
import { GlobalKeyboardProvider } from '@/components/keyboard/GlobalKeyboardProvider';

/** Mesmo caminho do app: registry de atalhos por fora, `Index` (shell) por dentro. */
async function montarShell(entrada = '/?view=inbox') {
  // O `await act` deixa os painéis `lazy` do shell resolverem DENTRO do act
  // (senão o React avisa "suspended resource finished loading").
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[entrada]}>
        <GlobalKeyboardProvider>
          <Index />
        </GlobalKeyboardProvider>
      </MemoryRouter>,
    );
  });
}

function teclar(key: string, extra: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...extra }));
  });
}

/** View entregue ao shell agora (é o `currentView` que o AppShell recebe). */
function viewNoShell(): string | null {
  return screen.getByTestId('app-shell').getAttribute('data-view');
}

/** View da URL canônica do app (`?view=<id>`) — o outro sintoma do #447. */
function viewNaUrl(): string | null {
  return new URLSearchParams(window.location.search).get('view');
}

describe('#447 — Ctrl+2 troca a view do shell para dashboard', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    naoLidas.count = 0;
    naoLidas.teams = 0;
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('Ctrl+2 partindo de ?view=inbox faz o shell receber dashboard', async () => {
    window.history.replaceState(null, '', '/?view=inbox');
    await montarShell('/?view=inbox');

    // Partida: o shell está mesmo em inbox.
    expect(viewNoShell()).toBe('inbox');

    teclar('2', { ctrlKey: true });

    // A view observável do shell mudou de verdade...
    expect(viewNoShell()).toBe('dashboard');
    // ...e a URL canônica acompanhou (?view=dashboard, não a raiz).
    expect(viewNaUrl()).toBe('dashboard');
  });

  it('Ctrl+2 já em ?view=dashboard mantém o shell em dashboard', async () => {
    window.history.replaceState(null, '', '/?view=dashboard');
    await montarShell('/?view=dashboard');
    expect(viewNoShell()).toBe('dashboard');

    teclar('2', { ctrlKey: true });

    expect(viewNoShell()).toBe('dashboard');
    expect(viewNaUrl()).toBe('dashboard');
  });

  it('o "2" sem Ctrl não troca a view do shell (o modificador continua obrigatório)', async () => {
    window.history.replaceState(null, '', '/?view=inbox');
    await montarShell('/?view=inbox');

    teclar('2');

    expect(viewNoShell()).toBe('inbox');
    expect(viewNaUrl()).toBe('inbox');
  });
});

describe('boas-vindas do onboarding', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    onboarding.complete = false;
    onboarding.loading = false;
  });

  afterEach(() => {
    cleanup();
    onboarding.complete = true;
    window.history.replaceState(null, '', '/');
  });

  it('abre para usuário pendente e permanece fechada após dispensar', async () => {
    window.history.replaceState(null, '', '/?view=inbox');
    await montarShell('/?view=inbox');

    expect(await screen.findByRole('dialog', { name: 'Boas-vindas' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar boas-vindas' }));
    expect(screen.queryByRole('dialog', { name: 'Boas-vindas' })).toBeNull();
    expect(onboarding.completeOnboarding).toHaveBeenCalledTimes(1);
  });
});

/**
 * PE-31 — a página deixa de mandar `unreadNotifications={0}` cravado: o número
 * que o shell recebe é o que o hook de totais entrega (Chat e Teams). O shell
 * aqui é dublê (o alvo é a PASSAGEM); o desenho dos selos é provado nas barras.
 */
describe('PE-31 — a página repassa o total real de não lidas ao shell', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    naoLidas.count = 7;
    naoLidas.teams = 4;
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
    naoLidas.count = 0;
    naoLidas.teams = 0;
  });

  it('entrega o contador do Chat e o do Teams do hook, não um 0 cravado', async () => {
    window.history.replaceState(null, '', '/?view=inbox');
    await montarShell('/?view=inbox');

    const shell = screen.getByTestId('app-shell');
    expect(shell.getAttribute('data-nao-lidas')).toBe('7');
    expect(shell.getAttribute('data-teams-nao-lidas')).toBe('4');
  });
});
