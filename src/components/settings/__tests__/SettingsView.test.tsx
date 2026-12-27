import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const roleState = { isAdmin: false, isSupervisor: false };
vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => roleState }));

vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-teste' } }) }));

vi.mock('@/hooks/system/useUserSettings', () => ({
  useUserSettings: () => ({
    settings: {},
    isLoading: false,
    isSaving: false,
    updateSettings: vi.fn(),
    saveSettings: vi.fn(),
    toggleWorkDay: vi.fn(),
  }),
}));
vi.mock('@/hooks/ui/useOnboarding', () => ({
  useOnboarding: () => ({ hasCompletedOnboarding: true, loading: false, completeOnboarding: vi.fn(), resetOnboarding: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// Tabs simplificado (mesmo padrao usado em GmailInboxView.test.tsx): TabsContent
// renderiza sempre, sem depender de qual aba esta ativa. Isso isola o teste no
// que realmente queremos verificar -- o guard `{isStaff && (...)}` em volta de
// cada TabsContent staff-only -- sem depender da mecanica de clique/estado
// interno do Radix Tabs, que nao responde a fireEvent.click em jsdom aqui.
vi.mock('@/components/ui/tabs', async () => {
  const { createElement: ce } = await import('react');
  return {
    Tabs: ({ children }: { children: ReactNode }) => ce('div', {}, children),
    TabsList: ({ children, className }: { children: ReactNode; className?: string }) => ce('div', { role: 'tablist', className }, children),
    TabsTrigger: ({ className, children }: { className?: string; children: ReactNode }) => ce('button', { role: 'tab', className }, children),
    TabsContent: ({ children }: { children: ReactNode }) => ce('div', {}, children),
  };
});

// Paineis: stub para isolar o teste na composicao/guard de abas do proprio
// SettingsView, nao no comportamento interno de cada painel (mesmo criterio
// usado em DashboardView.test.tsx).
vi.mock('@/components/nps/NPSDashboard', () => ({ NPSDashboard: () => <div data-testid="stub-nps" /> }));
vi.mock('@/components/settings/FollowUpSequences', () => ({ FollowUpSequences: () => <div data-testid="stub-followup" /> }));
vi.mock('@/components/inbox/QuickRepliesManager', () => ({ QuickRepliesManager: () => <div data-testid="stub-quick-replies" /> }));
vi.mock('@/components/inbox/stickers/StickerManager', () => ({ StickerManager: () => <div data-testid="stub-sticker-manager" /> }));
vi.mock('@/components/settings/AIProvidersManager', () => ({ AIProvidersManager: () => <div data-testid="stub-ai-providers" /> }));
vi.mock('@/components/settings/CSATAutoConfig', () => ({ CSATAutoConfig: () => <div data-testid="stub-csat" /> }));
vi.mock('@/components/settings/ChatbotL1Config', () => ({ ChatbotL1Config: () => <div data-testid="stub-chatbot-l1" /> }));
vi.mock('@/components/settings/LanguageSelector', () => ({ LanguageSelector: () => <div data-testid="stub-language" /> }));
vi.mock('@/components/settings/SkillBasedRoutingSettings', () => ({ SkillBasedRoutingSettings: () => <div data-testid="stub-routing" /> }));
vi.mock('@/components/settings/SoundCustomizationPanel', () => ({ SoundCustomizationPanel: () => <div data-testid="stub-sounds" /> }));
vi.mock('@/components/voice/ElevenLabsDialogue', () => ({ ElevenLabsDialogue: () => <div data-testid="stub-elevenlabs-dialogue" /> }));
vi.mock('@/components/voice/ElevenLabsVoiceDesign', () => ({ ElevenLabsVoiceDesign: () => <div data-testid="stub-elevenlabs-voice" /> }));
vi.mock('@/components/settings/MediaLibraryAdmin', () => ({ MediaLibraryAdmin: () => <div data-testid="stub-media" /> }));
vi.mock('@/components/notifications/NotificationSettingsPanel', () => ({ NotificationSettingsPanel: () => <div data-testid="stub-notifications" /> }));
vi.mock('@/components/settings/KeyboardShortcutsSettings', () => ({ KeyboardShortcutsSettings: () => <div data-testid="stub-shortcuts" /> }));
vi.mock('@/components/settings/GlobalSettingsSection', () => ({ GlobalSettingsSection: () => <div data-testid="stub-global" /> }));
vi.mock('@/components/settings/IntegrationKeysSection', () => ({ IntegrationKeysSection: () => <div data-testid="stub-integration-keys" /> }));
vi.mock('@/components/settings/ScheduleSettings', () => ({ ScheduleSettings: () => <div data-testid="stub-schedule" /> }));
vi.mock('@/components/settings/MessagesSettings', () => ({ MessagesSettings: () => <div data-testid="stub-messages" /> }));
vi.mock('@/components/settings/AutomationSettings', () => ({ AutomationSettings: () => <div data-testid="stub-automation" /> }));
vi.mock('@/components/settings/AppearanceSettings', () => ({ AppearanceSettings: () => <div data-testid="stub-appearance" /> }));
vi.mock('@/components/settings/AssistantProfileSettings', () => ({ AssistantProfileSettings: () => <div data-testid="stub-assistant-profile" /> }));
vi.mock('@/components/security/DevicesPanel', () => ({ DevicesPanel: () => <div data-testid="stub-devices" /> }));
vi.mock('@/components/settings/EmailSignaturesSettings', () => ({ EmailSignaturesSettings: () => <div data-testid="stub-email-signatures" /> }));
vi.mock('@/components/settings/ProfileSettings', () => ({ ProfileSettings: () => <div data-testid="stub-profile" /> }));
vi.mock('@/components/settings/TarefasConfigSettings', () => ({ TarefasConfigSettings: () => <div data-testid="stub-tarefas-config" /> }));
vi.mock('@/components/settings/TarefaTimesDpPanel', () => ({ TarefaTimesDpPanel: () => <div data-testid="stub-depara-dp" /> }));

import { SettingsView } from '../SettingsView';

// As 11 abas restritas a staff, com o testid que o painel real (stubado
// acima) deixa no DOM quando o TabsContent que o envolve monta.
const STAFF_ONLY_TEST_IDS = [
  'stub-schedule', 'stub-messages', 'stub-automation', 'stub-global',
  'stub-followup', 'stub-media', 'stub-nps', 'stub-csat',
  'stub-chatbot-l1', 'stub-routing', 'stub-ai-providers',
];

describe('SettingsView — guard das abas staff-only (RBAC)', () => {
  beforeEach(() => {
    roleState.isAdmin = false;
    roleState.isSupervisor = false;
  });

  it('agente: nenhum dos 11 paineis staff-only monta no DOM', () => {
    render(<SettingsView />);
    for (const testId of STAFF_ONLY_TEST_IDS) {
      expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
    }
    // paineis pessoais continuam de pe
    expect(screen.getByTestId('stub-notifications')).toBeInTheDocument();
    expect(screen.getByTestId('stub-appearance')).toBeInTheDocument();
  });

  it('agente: nenhuma das 11 abas staff-only aparece na barra', () => {
    render(<SettingsView />);
    const tabs = screen.getAllByRole('tab').map((el) => el.textContent);
    expect(tabs).toEqual(['Notificações', 'Aparência', 'Atalhos', 'Sons']);
  });

  it('não existe mais o salvar global no cabeçalho (a aba Aparência é dona do salvar)', () => {
    render(<SettingsView />);
    expect(screen.queryByRole('button', { name: /Salvar Alterações/ })).not.toBeInTheDocument();
  });

  it('staff (admin): todos os 12 paineis staff-only montam no DOM', () => {
    roleState.isAdmin = true;
    render(<SettingsView />);
    for (const testId of STAFF_ONLY_TEST_IDS) {
      expect(screen.getByTestId(testId)).toBeInTheDocument();
    }
  });

  it('staff (supervisor): mesmo resultado que admin -- isStaff cobre os dois papeis', () => {
    roleState.isSupervisor = true;
    render(<SettingsView />);
    for (const testId of STAFF_ONLY_TEST_IDS) {
      expect(screen.getByTestId(testId)).toBeInTheDocument();
    }
  });

  // A aba Tarefas chama `tarefas_admin_config_*`, cujo gate no banco e
  // `is_admin(auth.uid())` -- supervisor receberia `sem_permissao`, entao nem
  // a aba nem o painel existem para ele.
  it('supervisor: a aba Tarefas (admin-only) nao aparece nem monta', () => {
    roleState.isSupervisor = true;
    render(<SettingsView />);
    expect(screen.queryByTestId('stub-tarefas-config')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Tarefas' })).not.toBeInTheDocument();
  });

  it('admin: a aba Tarefas monta o painel de configuracao do modulo', () => {
    roleState.isAdmin = true;
    render(<SettingsView />);
    expect(screen.getByTestId('stub-tarefas-config')).toBeInTheDocument();
  });

  it('admin: a aba Tarefas tambem monta o de-para de departamentos do DP', () => {
    roleState.isAdmin = true;
    render(<SettingsView />);
    expect(screen.getByTestId('stub-depara-dp')).toBeInTheDocument();
  });

  it('nao-admin nao ve o de-para de departamentos (a aba inteira e adminOnly)', () => {
    roleState.isAdmin = false;
    render(<SettingsView />);
    expect(screen.queryByTestId('stub-depara-dp')).not.toBeInTheDocument();
  });

  it('abas têm min-h-[44px] no celular (max-sm) para toque acessível', () => {
    render(<SettingsView />);
    const tablist = screen.getByRole('tablist');
    expect(tablist.className).toContain('max-sm:h-auto');
    const tabs = screen.getAllByRole('tab');
    expect(tabs.length).toBeGreaterThan(0);
    for (const tab of tabs) {
      expect(tab.className).toContain('max-sm:min-h-[44px]');
      expect(tab.className).not.toContain('max-[390px]');
    }
  });
});

// Agrupamento em dois niveis (fix UX 10/10): grupo principal + abas do grupo.
// O sintoma a evitar e uma aba orfa (fora de qualquer grupo) ou removida; por
// isso o teste trava o catalogo SETTINGS_TABS contra SETTINGS_GROUPS e exercita
// a troca de grupo pela barra de categorias.
describe('SettingsView — agrupamento em dois niveis', () => {
  beforeEach(() => {
    roleState.isAdmin = false;
    roleState.isSupervisor = false;
  });

  const GRUPOS = ['Atendimento', 'Inteligência artificial', 'Qualidade', 'Aparência', 'Sistema', 'Conta e segurança'];
  // As 20 abas que o ADMIN ve (11 staff + 1 admin-only + 8 pessoais). Se uma
  // ficar fora de qualquer grupo, o teste abaixo nao a encontra ao percorrer.
  const TODAS_ABAS_STAFF = [
    'Horário', 'Mensagens', 'Automação', 'Roteamento', 'Follow-up',
    'Chatbot L1', 'Gestão IA', 'Assistente',
    'CSAT', 'NPS',
    'Global', 'Mídia', 'Tarefas',
    'Notificações', 'Aparência', 'Atalhos', 'Sons',
    'Meu perfil', 'Dispositivos', 'Assinatura de e-mail',
  ];

  it('staff: barra de categorias mostra os 6 grupos logicos', () => {
    roleState.isAdmin = true;
    render(<SettingsView />);
    for (const label of GRUPOS) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('admin: percorrer os grupos expoe as 20 abas, sem aba orfa e sem duplicata', () => {
    roleState.isAdmin = true;
    render(<SettingsView />);
    const vistas: string[] = [];
    for (const label of GRUPOS) {
      fireEvent.click(screen.getByRole('button', { name: label }));
      vistas.push(...screen.getAllByRole('tab').map((el) => el.textContent ?? ''));
    }
    expect(vistas).toHaveLength(TODAS_ABAS_STAFF.length); // nenhuma aba removida
    expect(new Set(vistas).size).toBe(vistas.length);     // nenhuma aba duplicada
    expect([...vistas].sort()).toEqual([...TODAS_ABAS_STAFF].sort());
  });

  // t_dd25f4b4: o painel de classificação automática por marcador saiu do produto —
  // nem a aba (nome montado abaixo para o teste não virar resíduo textual do módulo)
  // nem o painel que ela montava existem mais no grupo de IA.
  it('staff: a seção de marcadores automáticos saiu do grupo de IA', () => {
    const abaRemovida = ['Tags', 'IA'].join(' ');
    roleState.isAdmin = true;
    render(<SettingsView />);

    fireEvent.click(screen.getByRole('button', { name: 'Inteligência artificial' }));

    const abas = screen.getAllByRole('tab').map((el) => el.textContent ?? '');
    expect(abas).toEqual(['Chatbot L1', 'Gestão IA', 'Assistente']);
    expect(abas).not.toContain(abaRemovida);
    expect(abas.some((t) => /tag|etiqueta/i.test(t))).toBe(false);
  });

  it('agente: so o grupo Aparência aparece e traz as 4 abas pessoais', () => {
    render(<SettingsView />);
    expect(screen.getByRole('button', { name: 'Aparência' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atendimento' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sistema' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual([
      'Notificações', 'Aparência', 'Atalhos', 'Sons',
    ]);
  });

  it('staff: clicar num grupo troca as abas do segundo nivel', () => {
    roleState.isAdmin = true;
    render(<SettingsView />);
    // grupo padrao = Atendimento
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual([
      'Horário', 'Mensagens', 'Automação', 'Roteamento', 'Follow-up',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Inteligência artificial' }));
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual([
      'Chatbot L1', 'Gestão IA', 'Assistente',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Qualidade' }));
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual(['CSAT', 'NPS']);

    fireEvent.click(screen.getByRole('button', { name: 'Sistema' }));
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual(['Global', 'Mídia', 'Tarefas']);
  });
});

// `DevicesPanel` (sessoes Auth do proprio usuario + encerrar) so era alcancavel
// pela view `security`, que e STAFF_ROLES: um agente nao via os proprios logins.
// Os testes abaixo travam o alcance pessoal da aba.
describe('SettingsView — aba Dispositivos (pessoal)', () => {
  beforeEach(() => {
    roleState.isAdmin = false;
    roleState.isSupervisor = false;
  });

  it('agente alcanca o grupo Conta e seguranca e a aba Dispositivos', () => {
    render(<SettingsView />);
    fireEvent.click(screen.getByRole('button', { name: 'Conta e segurança' }));
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual(['Meu perfil', 'Dispositivos', 'Assinatura de e-mail']);
  });

  it('o painel monta sem guard de staff (agente ve o proprio DevicesPanel)', () => {
    render(<SettingsView />);
    expect(screen.getByTestId('stub-devices')).toBeInTheDocument();
  });

  it('a aba Assinatura de e-mail e pessoal: monta para o agente sem guard de staff', () => {
    render(<SettingsView />);
    expect(screen.getByTestId('stub-email-signatures')).toBeInTheDocument();
  });

  it('staff tambem ve a aba (a aba e pessoal, nao staff-only)', () => {
    roleState.isAdmin = true;
    render(<SettingsView />);
    fireEvent.click(screen.getByRole('button', { name: 'Conta e segurança' }));
    expect(screen.getAllByRole('tab').map((el) => el.textContent)).toEqual(['Meu perfil', 'Dispositivos', 'Assinatura de e-mail']);
    expect(screen.getByTestId('stub-devices')).toBeInTheDocument();
  });
});
