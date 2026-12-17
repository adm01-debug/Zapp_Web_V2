import { useMemo, useState } from 'react';
import { NPSDashboard } from '@/components/nps/NPSDashboard';
import { FollowUpSequences } from '@/components/settings/FollowUpSequences';
import { QuickRepliesManager } from '@/components/inbox/QuickRepliesManager';
import { StickerManager } from '@/components/inbox/stickers/StickerManager';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Clock, MessageSquare, Bell, Palette, RefreshCw,
  Keyboard, Volume2, ArrowRight, Package, Globe, TrendingUp, Settings,
  MessageSquareHeart, Bot, Brain, Users, UserRound, ShieldCheck, Mail, ListChecks,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AIProvidersManager } from '@/components/settings/AIProvidersManager';
import { AssistantProfileSettings } from '@/components/settings/AssistantProfileSettings';
import { CSATAutoConfig } from '@/components/settings/CSATAutoConfig';
import { ChatbotL1Config } from '@/components/settings/ChatbotL1Config';
import { LanguageSelector } from '@/components/settings/LanguageSelector';
import { SkillBasedRoutingSettings } from '@/components/settings/SkillBasedRoutingSettings';
import { SoundCustomizationPanel } from '@/components/settings/SoundCustomizationPanel';
import { ElevenLabsDialogue } from '@/components/voice/ElevenLabsDialogue';
import { ElevenLabsVoiceDesign } from '@/components/voice/ElevenLabsVoiceDesign';
import { MediaLibraryAdmin } from '@/components/settings/MediaLibraryAdmin';
import { NotificationSettingsPanel } from '@/components/notifications/NotificationSettingsPanel';
import { KeyboardShortcutsSettings } from '@/components/settings/KeyboardShortcutsSettings';
import { GlobalSettingsSection } from '@/components/settings/GlobalSettingsSection';
import { IntegrationKeysSection } from '@/components/settings/IntegrationKeysSection';
import { ScheduleSettings } from '@/components/settings/ScheduleSettings';
import { MessagesSettings } from '@/components/settings/MessagesSettings';
import { ConnectionAlertPreferences } from '@/components/settings/ConnectionAlertPreferences';
import { AutomationSettings } from '@/components/settings/AutomationSettings';
import { AppearanceSettings } from '@/components/settings/AppearanceSettings';
import { DevicesPanel } from '@/components/security/DevicesPanel';
import { EmailSignaturesSettings } from '@/components/settings/EmailSignaturesSettings';
import { ProfileSettings } from '@/components/settings/ProfileSettings';
import { TarefasConfigSettings } from '@/components/settings/TarefasConfigSettings';
import { PageTemplate } from '@/components/layout/PageTemplate';
import { useUserSettings } from '@/hooks/system/useUserSettings';
import { useOnboarding } from '@/hooks/ui/useOnboarding';
import { useUserRole } from '@/hooks/system/useUserRole';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// Catalogo das abas de configuracao: a barra de grupos (TAB_GROUPS) e o teste
// de cobertura leem daqui, entao uma aba nova so precisa existir aqui + num
// grupo -- e o teste acusa qualquer aba orfa (fora de qualquer grupo).
// `adminOnly` existe porque nem todo gate do banco aceita supervisor: as RPCs
// de `tarefas_admin_config_*` exigem `is_admin(auth.uid())`, entao a aba que as
// consome nao aparece para supervisor -- mostrar e so oferecer `sem_permissao`.
const TABS_META: Record<string, { label: string; icon: LucideIcon; staffOnly: boolean; adminOnly?: boolean }> = {
  schedule: { label: 'Horário', icon: Clock, staffOnly: true },
  messages: { label: 'Mensagens', icon: MessageSquare, staffOnly: true },
  automation: { label: 'Automação', icon: RefreshCw, staffOnly: true },
  routing: { label: 'Roteamento', icon: Users, staffOnly: true },
  followup: { label: 'Follow-up', icon: ArrowRight, staffOnly: true },
  'chatbot-l1': { label: 'Chatbot L1', icon: Bot, staffOnly: true },
  'ai-providers': { label: 'Gestão IA', icon: Brain, staffOnly: true },
  'assistant-profile': { label: 'Assistente', icon: UserRound, staffOnly: false },
  csat: { label: 'CSAT', icon: MessageSquareHeart, staffOnly: true },
  nps: { label: 'NPS', icon: TrendingUp, staffOnly: true },
  notifications: { label: 'Notificações', icon: Bell, staffOnly: false },
  appearance: { label: 'Aparência', icon: Palette, staffOnly: false },
  shortcuts: { label: 'Atalhos', icon: Keyboard, staffOnly: false },
  sounds: { label: 'Sons', icon: Volume2, staffOnly: false },
  global: { label: 'Global', icon: Globe, staffOnly: true },
  media: { label: 'Mídia', icon: Package, staffOnly: true },
  // Configuracao do modulo Tarefas (quem configura regra/robo/aviso e os SLAs).
  tarefas: { label: 'Tarefas', icon: ListChecks, staffOnly: true, adminOnly: true },
  // `DevicesPanel` (sessoes Auth + dispositivos do proprio usuario) so existia
  // dentro da view `security`, que e STAFF_ROLES: quem e agente nao alcancava a
  // propria lista de logins nem o botao de encerrar. Aqui a aba e pessoal.
  devices: { label: 'Dispositivos', icon: ShieldCheck, staffOnly: false },
  // Dados do proprio usuario (nome, telefone, aniversario, assinatura) pela RPC
  // `update_own_profile`: antes so um admin conseguia corrigir, pela tela de
  // Administracao. Pessoal, entao todo papel autenticado.
  profile: { label: 'Meu perfil', icon: UserRound, staffOnly: false },
  // Assinatura e dado pessoal (RLS por dono em email_signatures): todo papel autenticado.
  'email-signatures': { label: 'Assinatura de e-mail', icon: Mail, staffOnly: false },
};

// Grupos logicos montados olhando o CONTEUDO de cada painel (nao o nome):
// Atendimento = operacao do atendimento (horario, mensagens, automacao,
// roteamento, follow-up); Inteligencia artificial = recursos de IA; Qualidade =
// pesquisa de satisfacao (CSAT automatico) e painel NPS; Aparência = preferencias
// pessoais do usuario; Sistema = configuracoes globais/integracoes e biblioteca
// de midia. A ordem das abas dentro do grupo preserva a ordem original da barra.
const TAB_GROUPS: { id: string; label: string; icon: LucideIcon; tabs: string[] }[] = [
  { id: 'atendimento', label: 'Atendimento', icon: MessageSquare, tabs: ['schedule', 'messages', 'automation', 'routing', 'followup'] },
  { id: 'ia', label: 'Inteligência artificial', icon: Bot, tabs: ['chatbot-l1', 'ai-providers', 'assistant-profile'] },
  { id: 'qualidade', label: 'Qualidade', icon: MessageSquareHeart, tabs: ['csat', 'nps'] },
  { id: 'aparencia', label: 'Aparência', icon: Palette, tabs: ['notifications', 'appearance', 'shortcuts', 'sounds'] },
  { id: 'sistema', label: 'Sistema', icon: Settings, tabs: ['global', 'media', 'tarefas'] },
  { id: 'conta', label: 'Conta e segurança', icon: ShieldCheck, tabs: ['profile', 'devices', 'email-signatures'] },
];

export function SettingsView() {
  const { settings, isLoading, isSaving, updateSettings, saveAppearanceSettings } = useUserSettings();
  const { resetOnboarding } = useOnboarding();
  const { isAdmin, isSupervisor } = useUserRole();
  // Agent so vem as 4 abas pessoais — o resto configura a
  // operacao inteira (horario, roteamento, IA, integracoes...), nao o usuario.
  const isStaff = isAdmin || isSupervisor;

  const visibleTabs = useMemo(
    () =>
      Object.keys(TABS_META).filter((value) => {
        if (TABS_META[value].adminOnly) return isAdmin;
        return isStaff || !TABS_META[value].staffOnly;
      }),
    [isStaff, isAdmin],
  );
  const visibleGroups = useMemo(
    () => TAB_GROUPS.filter((group) => group.tabs.some((value) => visibleTabs.includes(value))),
    [visibleTabs],
  );

  const [selectedTab, setSelectedTab] = useState<string>(isStaff ? 'schedule' : 'notifications');

  // Derivado (nao estado): se a aba selecionada nao existir para o papel atual
  // (staff carrega depois), cai na primeira visivel -- sem setState em efeito.
  const activeTab = visibleTabs.includes(selectedTab) ? selectedTab : visibleTabs[0];
  const activeGroup = visibleGroups.find((group) => group.tabs.includes(activeTab)) ?? visibleGroups[0];

  const handleResetOnboarding = () => {
    resetOnboarding();
    toast.success('Tour de onboarding reiniciado! Volte ao Dashboard para iniciar o tour.');
  };

  return (
    <PageTemplate
      constrained
      title="Configurações"
      subtitle="Configure o comportamento da plataforma"
      icon={<Settings className="w-5 h-5" />}
    >
      {isLoading ? (
        <SkeletonRegion className="space-y-4" label="Carregando configurações">
          {/* Skeleton tabs bar */}
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-md flex-shrink-0" />
            ))}
          </div>
          {/* Skeleton form fields matching settings layout */}
          <div className="rounded-xl border border-border bg-card p-6 space-y-5">
            <Skeleton className="h-5 w-48" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-10 w-full rounded-md" />
                </div>
              ))}
            </div>
            <div className="pt-2 flex gap-3">
              <Skeleton className="h-9 w-28 rounded-md" />
              <Skeleton className="h-9 w-20 rounded-md" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 space-y-5">
            <Skeleton className="h-5 w-36" />
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-6 w-11 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </SkeletonRegion>
      ) : (
      <Tabs value={activeTab} onValueChange={setSelectedTab} className="space-y-4">
        {/* Nivel 1 — grupos logicos. Substitui a barra horizontal unica de 16
            abas (com scroll, fade e seta pulsante) por poucas categorias que
            quebram linha em telas pequenas, sem scroll horizontal. */}
        <nav
          aria-label="Categorias de configurações"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-border/40 bg-muted/40 p-1"
        >
          {visibleGroups.map((group) => {
            const Icon = group.icon;
            const isActive = activeGroup?.id === group.id;
            const firstVisibleTab = group.tabs.find((value) => visibleTabs.includes(value));
            if (!firstVisibleTab) return null;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setSelectedTab(firstVisibleTab)}
                aria-current={isActive ? 'true' : undefined}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors max-sm:min-h-[44px]',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-foreground/70 hover:bg-background/60 hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" />
                {group.label}
              </button>
            );
          })}
        </nav>

        {/* Nivel 2 — abas do grupo ativo. Poucas por grupo, entao quebram linha
            em vez de exigir scroll horizontal. */}
        {activeGroup && (
          <TabsList className="bg-muted/30 flex flex-wrap h-auto max-sm:h-auto w-full justify-start gap-1 p-1">
            {activeGroup.tabs
              .filter((value) => visibleTabs.includes(value))
              .map((value) => {
                const tab = TABS_META[value];
                const Icon = tab.icon;
                return (
                  <TabsTrigger key={value} value={value} className="gap-2 whitespace-nowrap max-sm:min-h-[44px]">
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </TabsTrigger>
                );
              })}
          </TabsList>
        )}

        {isStaff && (
          <TabsContent value="schedule">
            <ScheduleSettings />
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="messages">
            <div className="space-y-6">
              <MessagesSettings />
              <QuickRepliesManager compact={false} />
            </div>
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="automation">
            <AutomationSettings />
          </TabsContent>
        )}

        <TabsContent value="notifications">
          <div className="space-y-6">
            <NotificationSettingsPanel />
            {/* Resgate PD-38/39: as quatro preferencias de aviso da saude da
                conexao de WhatsApp (push, e-mail, instavel, desconectada) tinham
                componente e hook com teste na main, mas nenhuma tela as montava --
                o EvolutionDisconnectBanner lia a preferencia que ninguem gravava. */}
            <ConnectionAlertPreferences />
          </div>
        </TabsContent>

        <TabsContent value="appearance">
          <AppearanceSettings settings={settings} updateSettings={updateSettings} onResetOnboarding={handleResetOnboarding} isSaving={isSaving} onSave={saveAppearanceSettings} />
        </TabsContent>

        <TabsContent value="shortcuts">
          <KeyboardShortcutsSettings />
        </TabsContent>

        <TabsContent value="sounds">
          <div className="space-y-6">
            <SoundCustomizationPanel />
            <ElevenLabsDialogue />
            <ElevenLabsVoiceDesign />
          </div>
        </TabsContent>

        {isStaff && (
          <TabsContent value="global">
            <div className="space-y-6">
              <GlobalSettingsSection />
              <IntegrationKeysSection />
            </div>
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="followup">
            <FollowUpSequences />
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="media">
            <div className="space-y-6">
              <MediaLibraryAdmin />
              <StickerManager mode="manager" />
            </div>
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="tarefas">
            <TarefasConfigSettings />
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="nps">
            <NPSDashboard />
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="csat">
            <CSATAutoConfig />
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="chatbot-l1">
            <ChatbotL1Config />
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="routing">
            <SkillBasedRoutingSettings />
          </TabsContent>
        )}

        {isStaff && (
          <TabsContent value="ai-providers">
            <AIProvidersManager />
          </TabsContent>
        )}

        <TabsContent value="assistant-profile">
          <AssistantProfileSettings />
        </TabsContent>

        <TabsContent value="profile">
          <ProfileSettings />
        </TabsContent>

        <TabsContent value="devices">
          <DevicesPanel />
        </TabsContent>

        <TabsContent value="email-signatures">
          <EmailSignaturesSettings />
        </TabsContent>
      </Tabs>
      )}
    </PageTemplate>
  );
}
