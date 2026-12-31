import { toast } from 'sonner';
import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense } from 'react';
import { format } from 'date-fns';
import {
  Zap, Plus, FileText, ShieldBan, BarChart3,
  LayoutDashboard, HelpCircle, Search, Activity, Radio,
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useTalkX, TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { useGlobalKeyboard } from '@/components/keyboard/GlobalKeyboardProvider';
import { useTeamProfiles } from '@/hooks/crm/useTeamProfiles';
import { useTalkXSegments } from '@/hooks/integrations/useTalkXSegments';
import { useTalkXTemplates } from '@/hooks/integrations/useTalkXTemplates';
import { useTalkXServiceStatus } from '@/hooks/integrations/useTalkXServiceStatus';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { ModuleHeader, ModuleBreadcrumb, IconTile, TalkXEmptyState, TalkXQueryBoundary, TalkXSkeletonRows, TalkXWhatsAppDisconnectedState } from './talkxShared';
import { ActiveCampaignIndicator } from './kit/ActiveCampaignIndicator';
import { PrimaryButton } from '@/components/dashboard/overview/DashboardCard';
import { parseTalkXHelpRoute, pushTalkXHelpRoute, type TalkXHelpRoute } from './help/talkxHelpRoute';
import { TalkXOverview } from './TalkXOverview';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';
import {
  goTab,
  parseTalkXRoute,
  pushTalkXWizardRoute,
  replaceTalkXTabRoute,
  replaceTalkXWizardRoute,
  parseTalkXScreenRoute,
  screenForStatus,
  replaceTalkXRoute,
  type TalkXScreen,
  type TalkXTab,
  type TalkXWizardRoute,
} from './talkxRoute';
import type { WizardStep } from './useCampaignEditor';
import { lazyWithRetry } from '@/lib/lazyWithRetry';

// X194 — carregamento sob demanda: cada tela do módulo vira um chunk próprio e só é
// buscada quando a aba/visão que a usa abre. Antes, TalkXView importava as onze telas
// de uma vez, então a biblioteca de gráficos (recharts, usada por Analytics, Monitor
// ao vivo e Campanha em andamento) entrava no carregamento inicial do módulo.
// lazyWithRetry é o mesmo carregador da entrada do módulo (src/pages/lazyViews.ts):
// repete a busca do chunk 3x com espera antes de desistir.
const TalkXHelpCenter = lazyWithRetry(() => import('./help/TalkXHelpCenter').then((m) => ({ default: m.TalkXHelpCenter })));
const TalkXHelpActions = lazyWithRetry(() => import('./help/TalkXHelpActions').then((m) => ({ default: m.TalkXHelpActions })));
const TalkXCampaignWizard = lazyWithRetry(() => import('./TalkXCampaignWizard').then((m) => ({ default: m.TalkXCampaignWizard })));
const TalkXLiveMonitor = lazyWithRetry(() => import('./TalkXLiveMonitor').then((m) => ({ default: m.TalkXLiveMonitor })));
import { TalkXMonitorHeader } from './tracking/TalkXMonitorHeader';
const TalkXSegments = lazyWithRetry(() => import('./TalkXSegments').then((m) => ({ default: m.TalkXSegments })));
const TalkXTemplates = lazyWithRetry(() => import('./TalkXTemplates').then((m) => ({ default: m.TalkXTemplates })));
const TalkXSuppression = lazyWithRetry(() => import('./TalkXSuppression').then((m) => ({ default: m.TalkXSuppression })));
const TalkXAnalytics = lazyWithRetry(() => import('./TalkXAnalytics').then((m) => ({ default: m.TalkXAnalytics })));
const TalkXSettings = lazyWithRetry(() => import('./TalkXSettings').then((m) => ({ default: m.TalkXSettings })));
const TalkXCampaignScheduled = lazyWithRetry(() => import('./TalkXCampaignScheduled').then((m) => ({ default: m.TalkXCampaignScheduled })));
const TalkXCampaignRunning = lazyWithRetry(() => import('./TalkXCampaignRunning').then((m) => ({ default: m.TalkXCampaignRunning })));
const TalkXCampaignPaused = lazyWithRetry(() => import('./TalkXCampaignPaused').then((m) => ({ default: m.TalkXCampaignPaused })));
const TalkXCampaignReport = lazyWithRetry(() => import('./report/TalkXCampaignReport').then((m) => ({ default: m.TalkXCampaignReport })));

/** X194 — enquanto o chunk da tela chega, o módulo mostra a estrutura (esqueleto). */
function TalkXScreenFallback() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <TalkXSkeletonRows rows={4} />
    </div>
  );
}

export type TalkXTopView = 'tabs' | 'wizard' | 'monitor' | 'scheduled' | 'running' | 'paused' | 'report';

// X053: a trilha do cabeçalho sai da rota (?tab=/sub=). Os rótulos são os mesmos
// que as abas e o menu de Analytics mostram — a trilha não inventa nome novo.
const TAB_LABELS: Record<string, string> = {
  overview: 'Visão geral',
  segments: 'Segmentos',
  templates: 'Biblioteca',
  suppression: 'Lista de supressão',
  monitor: 'Monitor',
  analytics: 'Comparativo',
};

function moduleTrail(tab: string, sub?: string): string[] {
  const label = tab === 'analytics' && sub === 'configuracoes'
    ? 'Configurações'
    : TAB_LABELS[tab] ?? 'Campanhas';
  return ['Talk X', 'Campanhas', label];
}

export default function TalkXView() {
  const { campaigns, isLoading, isError, error: campaignsError, isLive, startCampaign, pauseCampaign, cancelCampaign, deleteCampaign, duplicateCampaign: duplicateCampaignMutation, refetchCampaigns } = useTalkX();
  const { data: teamProfiles = [] } = useTeamProfiles();
  const { segments } = useTalkXSegments();
  const { templates } = useTalkXTemplates();
  // X048 — a Visão geral aplica o estado "Conexão WhatsApp desconectada" acima
  // da tabela quando NÃO existe conexão ativa (o botão leva para a tela que
  // resolve). `null` = ainda checando/consulta falhou: sem resposta confiável o
  // estado não aparece (nunca um falso "desconectado" na tela).
  const { whatsapp: whatsappService } = useTalkXServiceStatus();
  const whatsappDisconnected = whatsappService.connected === false;
  // TL-152: a mesma precedência do syncFromBrowserHistory (?campaign= com
  // screen explícito vence o wizard) — load e popstate abrem a mesma tela
  // para o mesmo endereço.
  const [topView, setTopView] = useState<TalkXTopView>(() => {
    const screenRoute = parseTalkXScreenRoute(window.location.search).route;
    if (screenRoute?.screen) return screenRoute.screen;
    const wizard = parseTalkXRoute(window.location.search).wizard.route;
    if (wizard) return 'wizard';
    return 'tabs';
  });
  const [activeTab, setActiveTab] = useState<TalkXTab>(() => parseTalkXRoute(window.location.search).tab);
  const [activeSub, setActiveSub] = useState<string | undefined>(() => parseTalkXRoute(window.location.search).sub);
  const [editingCampaign, setEditingCampaign] = useState<TalkXCampaign | null>(null);
  const [monitorId, setMonitorId] = useState<string | null>(null);
  const [scheduledCampaignId, setScheduledCampaignId] = useState<string | null>(null);
  const [runningCampaignId, setRunningCampaignId] = useState<string | null>(null);
  const [pausedCampaignId, setPausedCampaignId] = useState<string | null>(null);
  const [reportCampaignId, setReportCampaignId] = useState<string | null>(null);
  const [wizardInitial, setWizardInitial] = useState<{ segmentIds?: string[]; templateId?: string } | undefined>();
  const [wizardRoute, setWizardRoute] = useState<TalkXWizardRoute | null>(() => parseTalkXRoute(window.location.search).wizard.route);
  // TL-152: a rota de tela resolve os ids quando as campanhas chegam
  // (primeira pintura); uma vez só, para não puxar a View de volta a
  // cada recarregamento das campanhas.
  const didInitialScreenSync = useRef(false);
  // X189: a Ajuda deixou de ser modal e virou tela com endereço próprio
  // (?screen=help&topic=&article=); o "?" do cabeçalho abre esta rota.
  const [helpRoute, setHelpRoute] = useState<TalkXHelpRoute | null>(() => parseTalkXHelpRoute(window.location.search).route);
  // R2-MOD-039: o item "Novo template" do menu Templates navega para a aba de templates
  // pedindo o editor VAZIO (antes chamava openNew, que é o wizard de campanha). O pedido
  // é limpo quando a aba o atende, para não reabrir o editor sozinho depois.
  const [templateStartNew, setTemplateStartNew] = useState(false);
  // A campaign just created locally may not have reached the campaigns query
  // yet. It is safe to keep the current editor alive, but a reload must still
  // resolve the ID from the canonical query before opening it.
  const [localDraftRouteId, setLocalDraftRouteId] = useState<string | null>(null);
  // X145/TL-154 — estado do filtro e da releitura da tela Monitor (o cabeçalho
  // tracking/TalkXMonitorHeader.tsx é só apresentação; os valores vivem aqui).
  const [monitorDay, setMonitorDay] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [monitorSegment, setMonitorSegment] = useState('all');
  const [monitorStatus, setMonitorStatus] = useState('all');
  const [monitorRefreshToken, setMonitorRefreshToken] = useState(0);

  const writeWizardRoute = useCallback((route: TalkXWizardRoute | null, replace = false) => {
    if (replace) replaceTalkXWizardRoute(route);
    else pushTalkXWizardRoute(route);
    setWizardRoute(route);
  }, []);

  const syncFromBrowserHistory = useCallback(() => {
    const parsedWizard = parseTalkXRoute(window.location.search).wizard;
    const parsedScreen = parseTalkXScreenRoute(window.location.search);
    // X145 — a aba Monitor é dona do endereço: `?tab=monitor` (ou o link antigo
    // `?screen=monitor`) abre a aba com a campanha do `?campaign=`. Sem isto o
    // endereço antigo cairia na tela por situação (em andamento → "running").
    const parsedTab = parseTalkXRoute(window.location.search);
    if (parsedTab.tab === 'monitor') {
      setLocalDraftRouteId(null);
      setEditingCampaign(null); setWizardInitial(undefined);
      setScheduledCampaignId(null); setRunningCampaignId(null); setPausedCampaignId(null); setReportCampaignId(null);
      setMonitorId(parsedTab.campaign ?? null);
      setTopView('tabs');
      return;
    }

    if (parsedWizard.needsNormalization) replaceTalkXWizardRoute(parsedWizard.route);
    // TL-152: ?screen= inválido (fora de SCREENS em talkxRoute.ts) é normalizado
    // aqui também — o parâmetro é removido sem abrir outra tela no lugar.
    if (parsedScreen.needsNormalization) replaceTalkXRoute(null);

    // The browser history event, rather than a render effect, is the source of
    // truth for back/forward. Resetting here also guarantees a draft from the
    // previous route cannot survive navigation to another campaign.
    // Exceção: voltar/avançar entre passos do rascunho que o autosave desta sessão criou
    // (onDraftIdentity) — a entrada anterior já tem ?wizard=<id>; zerar aqui remontaria o
    // wizard (lista com o rascunho) ou expulsaria o usuário (lista ainda sem ele).
    // Só enquanto a campanha segue editável: se a lista já a traz fora de draft/scheduled
    // (disparo começou, lançada em outra aba), o voltar cai no aviso e na lista, como antes.
    const listedLocalDraft = campaigns.find((candidate) => candidate.id === localDraftRouteId);
    const keepLocalDraft = localDraftRouteId !== null && parsedWizard.route?.campaignId === localDraftRouteId
      && (!listedLocalDraft || listedLocalDraft.status === 'draft' || listedLocalDraft.status === 'scheduled');
    if (!keepLocalDraft) setLocalDraftRouteId(null);
    setWizardRoute(parsedWizard.route);
    setWizardInitial(undefined);

    // TL-152: screen routing takes priority over wizard routing when
    // ?campaign= is present in the URL. Sem screen, a situação decide
    // (screenForStatus); campanha inexistente cai na lista, como hoje.
    if (parsedScreen.route) {
      const campaignId = parsedScreen.route.campaignId;
      const campaign = campaigns.find((candidate) => candidate.id === campaignId) ?? null;
      const screen = parsedScreen.route.screen ?? (campaign ? screenForStatus(campaign.status) : undefined);
      if (screen === 'wizard') {
        setEditingCampaign(campaign && (campaign.status === 'draft' || campaign.status === 'scheduled') ? campaign : null);
        setTopView('wizard');
        return;
      }
      // O relatório precisa da campanha carregada; inexistente/sem acesso cai na lista.
      if (screen === 'report' && !campaign) {
        replaceTalkXRoute(null);
      } else if (screen) {
        setEditingCampaign(null);
        setMonitorId(null);
        setScheduledCampaignId(null);
        setRunningCampaignId(null);
        setPausedCampaignId(null);
        setReportCampaignId(null);
        switch (screen) {
          case 'scheduled': setScheduledCampaignId(campaignId); break;
          case 'running': setRunningCampaignId(campaignId); break;
          case 'paused': setPausedCampaignId(campaignId); break;
          case 'report': setReportCampaignId(campaignId); break;
          default: setMonitorId(campaignId); break;
        }
        setTopView(screen === 'scheduled' || screen === 'running' || screen === 'paused' || screen === 'report' ? screen : 'monitor');
        return;
      }
    }

    if (!parsedWizard.route) {
      setEditingCampaign(null);
      setTopView('tabs');
      return;
    }
    if (parsedWizard.route.campaignId === 'new') {
      setEditingCampaign(null);
      setTopView('wizard');
      return;
    }

    const campaign = campaigns.find((candidate) => candidate.id === parsedWizard.route?.campaignId);
    if (!keepLocalDraft) setEditingCampaign(campaign && (campaign.status === 'draft' || campaign.status === 'scheduled') ? campaign : null);
    setTopView('wizard');
  }, [campaigns, localDraftRouteId]);

  useEffect(() => {
    const initialWizard = parseTalkXRoute(window.location.search).wizard;
    if (initialWizard.needsNormalization) replaceTalkXWizardRoute(initialWizard.route);
    // X052: o mesmo rigor vale para o endereço já aberto — aba duplicada ou
    // desconhecida cai na Visão geral e o endereço é reescrito (replace, sem
    // entrada nova no histórico) em vez de mostrar área vazia.
    const initialTab = parseTalkXRoute(window.location.search);
    if (initialTab.needsNormalization) replaceTalkXTabRoute({ tab: initialTab.tab, sub: initialTab.sub });
    // TL-152: normaliza ?screen= desconhecido (remove o parâmetro sem
    // entrar no histórico, para não criar entradas inúteis).
    const initialScreen = parseTalkXScreenRoute(window.location.search);
    if (initialScreen.needsNormalization) replaceTalkXRoute(null);
    // TL-152: o init só define o topView — os ids da tela roteada resolvem
    // aqui, quando as campanhas chegam (primeira pintura, uma vez só).
    // O relatório só abre com a campanha na lista: com a lista em erro, o
    // ?screen=report fica no endereço e resolve quando o recarregamento der certo.
    const awaitingReportList = isError && initialScreen.route?.screen === 'report';
    if (!didInitialScreenSync.current && !isLoading && !awaitingReportList) {
      didInitialScreenSync.current = true;
      syncFromBrowserHistory();
    }
    window.addEventListener('popstate', syncFromBrowserHistory);
    return () => window.removeEventListener('popstate', syncFromBrowserHistory);
  }, [isError, isLoading, syncFromBrowserHistory]);

  // Aba ativa vem da URL; popstate (inclusive o disparado por goTab) restaura tab/sub.
  useEffect(() => {
    const syncTab = () => {
      const parsed = parseTalkXRoute(window.location.search);
      if (parsed.needsNormalization) replaceTalkXTabRoute({ tab: parsed.tab, sub: parsed.sub });
      setActiveTab(parsed.tab);
      setActiveSub(parsed.sub);
      setHelpRoute(parseTalkXHelpRoute(window.location.search).route);
      // R2-MOD-039: o pedido de "novo template" não sobrevive à saída da aba de templates;
      // voltar pela Biblioteca mostra a lista, não o editor que ficou aberto.
      if (parsed.tab !== 'templates') setTemplateStartNew(false);
    };
    window.addEventListener('popstate', syncTab);
    return () => window.removeEventListener('popstate', syncTab);
  }, []);

  const routedCampaign = wizardRoute?.campaignId && wizardRoute.campaignId !== 'new'
    ? campaigns.find((candidate) => candidate.id === wizardRoute.campaignId) ?? null
    : null;
  const routedCampaignIsEditable = routedCampaign?.status === 'draft' || routedCampaign?.status === 'scheduled';
  // O rascunho que o autosave desta sessão acabou de criar (onDraftIdentity) não substitui a
  // campanha do wizard: trocar a key de 'new' para o id remontaria o wizard e voltaria o
  // formulário ao snapshot salvo, perdendo o que o usuário marcou depois do autosave.
  const wizardCampaign = editingCampaign?.id
    ? editingCampaign
    : routedCampaignIsEditable && routedCampaign?.id !== localDraftRouteId ? routedCampaign : editingCampaign;

  useEffect(() => {
    if (!wizardRoute || wizardRoute.campaignId === 'new' || isLoading) return;
    if (localDraftRouteId === wizardRoute.campaignId && topView === 'wizard') return;
    if (routedCampaignIsEditable) return;

    toast.error(routedCampaign ? 'Somente rascunhos ou campanhas agendadas podem ser editados.' : 'Campanha não encontrada ou sem acesso.');
    replaceTalkXWizardRoute(null);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [isLoading, localDraftRouteId, routedCampaign, routedCampaignIsEditable, topView, wizardRoute]);

  const openNew = useCallback((initial?: { segmentIds?: string[]; templateId?: string }) => {
    setLocalDraftRouteId(null);
    setEditingCampaign(null); setWizardInitial(initial); setTopView('wizard');
    writeWizardRoute({ campaignId: 'new', step: 1 });
    replaceTalkXRoute(null);
  }, [writeWizardRoute]);
  const openEdit = useCallback((c: TalkXCampaign, targetStep?: WizardStep) => {
    setLocalDraftRouteId(null);
    setEditingCampaign(c); setWizardInitial(undefined); setTopView('wizard');
    // V23: reabre no passo em que o rascunho foi deixado (antes sempre voltava ao 1).
    const savedStep = Number(targetStep ?? c.draft_step);
    const step: WizardStep = savedStep >= 1 && savedStep <= 4 && Number.isInteger(savedStep)
      ? (savedStep as WizardStep)
      : 1;
    writeWizardRoute({ campaignId: c.id, step });
    replaceTalkXRoute(null);
  }, [writeWizardRoute]);
  // TL-152: cada tela de acompanhamento tem endereço próprio (?campaign= e
  // ?screen=). Abrir a tela grava a rota (push: voltar retorna à lista) e
  // limpa a rota do wizard — um endereço nunca aponta para duas telas.
  // Transições reativas (mudança de status, pós-lançamento) usam replace.
  const writeScreenRoute = useCallback((campaignId: string, screen: TalkXScreen, replace = false) => {
    const url = new URL(window.location.href);
    url.searchParams.set('campaign', campaignId);
    url.searchParams.set('screen', screen);
    // X145: o Monitor é aba do módulo. A rota dele passa a ser `?tab=monitor` com a
    // campanha em `?campaign=`, para o link abrir e o recarregar segurar a tela.
    if (screen === 'monitor') url.searchParams.set('tab', 'monitor');
    else url.searchParams.delete('tab');
    url.searchParams.delete('wizard');
    url.searchParams.delete('step');
    const href = `${url.pathname}${url.search}${url.hash}`;
    if (replace) window.history.replaceState(null, '', href);
    else window.history.pushState(null, '', href);
    setWizardRoute(null);
    setActiveTab(screen === 'monitor' ? 'monitor' : 'overview');
    if (screen === 'monitor') setActiveSub(undefined);
  }, []);

  const openMonitor = useCallback((c: TalkXCampaign) => { setMonitorId(c.id); setTopView('monitor'); writeScreenRoute(c.id, 'monitor'); }, [writeScreenRoute]);
  // X145/TL-154: trocar a campanha no seletor do Monitor reescreve a rota (mesmo
  // requisito do routing por status: ?campaign=&tab=monitor aponta para UMA campanha).
  const selectMonitorCampaign = useCallback((id: string) => { setMonitorId(id); writeScreenRoute(id, 'monitor'); }, [writeScreenRoute]);
  const openScheduled = useCallback((c: TalkXCampaign) => { setScheduledCampaignId(c.id); setTopView('scheduled'); writeScreenRoute(c.id, 'scheduled'); }, [writeScreenRoute]);
  const openRunning = useCallback((c: TalkXCampaign) => { setRunningCampaignId(c.id); setTopView('running'); writeScreenRoute(c.id, 'running'); }, [writeScreenRoute]);
  const openPaused = useCallback((c: TalkXCampaign) => { setPausedCampaignId(c.id); setTopView('paused'); writeScreenRoute(c.id, 'paused'); }, [writeScreenRoute]);
  const openReport = useCallback((c: TalkXCampaign) => { setReportCampaignId(c.id); setTopView('report'); writeScreenRoute(c.id, 'report'); }, [writeScreenRoute]);
  const backToList = useCallback(() => {
    setLocalDraftRouteId(null);
    setTopView('tabs'); setEditingCampaign(null); setMonitorId(null); setScheduledCampaignId(null); setRunningCampaignId(null); setPausedCampaignId(null); setReportCampaignId(null); setWizardInitial(undefined);
    writeWizardRoute(null, true);
    replaceTalkXRoute(null);
  }, [writeWizardRoute]);

  // X145: o seletor de campanha do Monitor abre a aba (antes abria a tela cheia).
  // Um clique no seletor é um pedido explícito: mesmo uma campanha em andamento
  // continua no Monitor, em vez de saltar para a tela de acompanhamento dela.
  const openMonitorTab = useCallback((id: string) => {
    setLocalDraftRouteId(null); setEditingCampaign(null); setScheduledCampaignId(null); setRunningCampaignId(null); setPausedCampaignId(null); setReportCampaignId(null);
    setMonitorId(id); setTopView('tabs'); goTab('monitor');
    writeScreenRoute(id, 'monitor');
  }, [writeScreenRoute]);

  // X189: a Ajuda é uma tela do módulo com rota própria; o endereço vive na URL
  // para o botão voltar do navegador andar um passo por vez (lista → artigo).
  const changeHelpRoute = useCallback((next: TalkXHelpRoute) => {
    pushTalkXHelpRoute(next);
    setHelpRoute(next);
  }, []);
  const closeHelp = useCallback(() => {
    pushTalkXHelpRoute(null);
    setHelpRoute(null);
  }, []);

  // X191: "Corrigir" no checklist sai da Ajuda direto para o passo do assistente.
  const openCampaignFromHelp = useCallback((c: TalkXCampaign, step: WizardStep) => {
    setHelpRoute(null);
    openEdit(c, step);
  }, [openEdit]);
  const openSettingsFromHelp = useCallback(() => {
    pushTalkXHelpRoute(null);
    replaceTalkXTabRoute({ tab: 'analytics', sub: 'configuracoes' });
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);

  const { openCommandPalette } = useGlobalKeyboard();

  // X192: quem sai da Ajuda (Esc, Voltar ao módulo ou voltar do navegador)
  // volta para o gatilho, não para o começo da tela — o foco não se perde.
  const helpTriggerRef = useRef<HTMLButtonElement | null>(null);
  const wasHelpOpen = useRef(false);
  useEffect(() => {
    if (wasHelpOpen.current && !helpRoute) helpTriggerRef.current?.focus();
    wasHelpOpen.current = Boolean(helpRoute);
  }, [helpRoute]);

  const creators = useMemo(() => {
    const m: Record<string, string> = {};
    for (const rawProfile of teamProfiles) {
      const profile = rawProfile as { id?: unknown; name?: unknown };
      if (typeof profile.id === 'string' && typeof profile.name === 'string' && profile.name.trim()) {
        m[profile.id] = profile.name.trim();
      }
    }
    return m;
  }, [teamProfiles]);

  // X145/TL-154 — o que a tela Monitor mostra: a campanha aberta (do `monitorId` da
  // rota ?campaign=&screen=monitor), as candidatas do seletor (só sending/paused) e
  // a segmentação da campanha (o vínculo conhecido pela tela é `segment_id`;
  // sem ele o filtro de segmentação não é oferecido).
  const monitorCampaign = useMemo(() => campaigns.find((candidate) => candidate.id === monitorId) ?? null, [campaigns, monitorId]);
  const monitorActiveCampaigns = useMemo(
    () => campaigns.filter((c) => c.status === 'sending' || c.status === 'paused'),
    [campaigns],
  );
  const monitorSegments = useMemo(() => {
    const segmentId = monitorCampaign?.segment_id;
    if (!segmentId) return [];
    return [{ value: segmentId, label: segments.find((s) => s.id === segmentId)?.name ?? 'Segmento da campanha' }];
  }, [monitorCampaign?.segment_id, segments]);

  // X026: duplicar agora cria o rascunho no banco (RPC duplicate_talkx_campaign) e
  // abre o editor sobre a linha devolvida — não é mais um objeto só de cliente.
  const duplicateCampaign = useCallback(async (c: TalkXCampaign) => {
    setLocalDraftRouteId(null);
    setWizardInitial(undefined);
    try {
      const created = await duplicateCampaignMutation.mutateAsync(c.id);
      setEditingCampaign(created);
      setLocalDraftRouteId(created.id);
      setTopView('wizard');
      writeWizardRoute({ campaignId: created.id, step: 1 });
      replaceTalkXRoute(null);
    } catch {
      // A mutation já mostra o toast de erro.
    }
  }, [duplicateCampaignMutation, writeWizardRoute]);

  const onWizardStepChange = useCallback((step: WizardStep, replace = false, returnTo?: WizardStep) => {
    if (!wizardRoute) return;
    // O destino de volta é explícito: qualquer navegação que não venha do
    // "Editar" da revisão limpa o `return` da rota.
    writeWizardRoute({ campaignId: wizardRoute.campaignId, step, returnTo }, replace);
  }, [wizardRoute, writeWizardRoute]);

  const onDraftIdentity = useCallback((campaignId: string) => {
    setLocalDraftRouteId(campaignId);
    if (wizardRoute?.campaignId === 'new') {
      writeWizardRoute({ campaignId, step: wizardRoute.step }, true);
    }
  }, [wizardRoute, writeWizardRoute]);

  // E72: routing por status
  const onView = useCallback((c: TalkXCampaign) => {
    if (c.status === 'scheduled') { openScheduled(c); return; }
    if (c.status === 'paused') { openPaused(c); return; }
    if (c.status === 'sending') { openRunning(c); return; }
    if (c.status === 'completed') { openReport(c); return; }
    openMonitor(c);
  }, [openMonitor, openPaused, openScheduled, openRunning, openReport]);

  // X156/T13: a ação de linha decide o destino por status antes de chegar aqui; campanha
  // pausada vai para a tela própria (TalkXCampaignPaused), em andamento para a genérica.
  const onViewRunning = useCallback((c: TalkXCampaign) => {
    if (c.status === 'paused') { openPaused(c); return; }
    openRunning(c);
  }, [openPaused, openRunning]);

  // X145 — a tela Monitor (cabeçalho + acompanhamento ao vivo) vivia num retorno
  // antecipado; agora é a aba `monitor`, e o mesmo conteúdo serve ao endereço
  // `?tab=monitor` e ao link antigo `?screen=monitor`.
  const monitorContent = (
    <Suspense fallback={<TalkXScreenFallback />}>
      <SectionErrorBoundary sectionName="Monitor ao vivo">
        <TalkXQueryBoundary
          query={{ isLoading, isError, error: campaignsError }}
          entity="as campanhas"
          onRetry={() => { void refetchCampaigns(); }}
          skeleton={<TalkXSkeletonRows rows={4} />}
          isEmpty={!monitorCampaign}
          empty={(
            <TalkXEmptyState
              title="Nenhuma campanha em andamento"
              description="Assim que uma campanha começar a enviar, o acompanhamento em tempo real aparece aqui."
              actionLabel="Nova campanha"
              onAction={() => openNew()}
            />
          )}
        >
          {monitorCampaign && (
            <div className="space-y-4 min-w-0">
              <TalkXMonitorHeader
                campaign={monitorCampaign}
                activeCampaigns={monitorActiveCampaigns}
                onSelectCampaign={openMonitorTab}
                segments={monitorSegments}
                segment={monitorSegment}
                onSegmentChange={setMonitorSegment}
                status={monitorStatus}
                onStatusChange={setMonitorStatus}
                day={monitorDay}
                onDayChange={setMonitorDay}
                onRefresh={() => setMonitorRefreshToken((token) => token + 1)}
              />
              <TalkXLiveMonitor
                campaignId={monitorCampaign.id}
                statusFilter={monitorStatus}
                onStatusFilterChange={setMonitorStatus}
                segmentId={monitorSegment}
                day={monitorDay}
                refreshToken={monitorRefreshToken}
              />
            </div>
          )}
        </TalkXQueryBoundary>
      </SectionErrorBoundary>
    </Suspense>
  );

  if (topView === 'scheduled' && scheduledCampaignId) {
    return (
      <Suspense fallback={<TalkXScreenFallback />}>
        <TalkXCampaignScheduled
          campaignId={scheduledCampaignId!}
          onBack={backToList}
          onEdit={(c) => { setScheduledCampaignId(null); openEdit(c); }}
          onStatusChange={(campaign) => {
            setScheduledCampaignId(null);
            if (campaign.status === 'sending') {
              setMonitorId(campaign.id);
              setTopView('monitor');
              writeScreenRoute(campaign.id, 'monitor', true);
              return;
            }
            backToList();
          }}
        />
      </Suspense>
    );
  }


  if (topView === 'paused' && pausedCampaignId) {
    const pausedCampaign = campaigns.find((candidate) => candidate.id === pausedCampaignId);
    return (
      <Suspense fallback={<TalkXScreenFallback />}>
        <TalkXCampaignPaused
          campaignId={pausedCampaignId}
          pausedByName={pausedCampaign?.paused_by ? creators[pausedCampaign.paused_by] ?? null : null}
          onBack={backToList}
          onStatusChange={(campaign) => {
            setPausedCampaignId(null);
            if (campaign.status === 'sending') {
              // Retomada: segue para o acompanhamento da campanha em andamento.
              setRunningCampaignId(campaign.id);
              setTopView('running');
              writeScreenRoute(campaign.id, 'running', true);
              return;
            }
            backToList();
          }}
        />
      </Suspense>
    );
  }

  const reportCampaign = topView === 'report' && reportCampaignId
    ? campaigns.find((candidate) => candidate.id === reportCampaignId)
    : undefined;
  if (reportCampaign) {
    return (
      <div className="min-h-full w-full min-w-0 bg-background">
        <Suspense fallback={<TalkXScreenFallback />}>
          <SectionErrorBoundary sectionName="Relatório da campanha">
            <TalkXCampaignReport
              campaign={reportCampaign}
              creators={creators}
              onBack={backToList}
              onViewMonitor={(id) => { setReportCampaignId(null); setMonitorId(id); setTopView('monitor'); writeScreenRoute(id, 'monitor'); }}
            />
          </SectionErrorBoundary>
        </Suspense>
      </div>
    );
  }

  if (topView === 'running') {
    return (
      <Suspense fallback={<TalkXScreenFallback />}>
        <TalkXCampaignRunning
          initialCampaignId={runningCampaignId}
          onBack={backToList}
          onViewMonitor={(id) => { setRunningCampaignId(null); setMonitorId(id); setTopView('monitor'); writeScreenRoute(id, 'monitor', true); }}
        />
      </Suspense>
    );
  }

  if (topView === 'wizard') {
    const awaitingRoutedCampaign = wizardRoute?.campaignId && wizardRoute.campaignId !== 'new'
      && localDraftRouteId !== wizardRoute.campaignId
      && isLoading;
    if (awaitingRoutedCampaign) {
      // X047 — enquanto a campanha roteada resolve, esqueleto com aria-busy
      // (antes: um texto solto, que parecia carga infinita ou tela vazia).
      return (
        <div
          className="min-h-full w-full min-w-0 bg-background"
          role="status" aria-live="polite" aria-busy="true" data-talkx-query="loading"
        >
          <span className="sr-only">Carregando conteúdo…</span>
          <TalkXSkeletonRows rows={4} />
        </div>
      );
    }
    return (
      <div className="min-h-full w-full min-w-0 bg-background">
        <Suspense fallback={<TalkXScreenFallback />}>
          <TalkXCampaignWizard
            key={`talkx-wizard:${wizardCampaign?.id || 'new'}`}
            campaign={wizardCampaign}
            onClose={backToList}
            onLaunched={(id, status) => {
              // Lançada, deixa de ser rascunho local: voltar no navegador para ?wizard=<id>
              // não pode reabrir o wizard (a guarda avisa e devolve à lista).
              setLocalDraftRouteId(null);
              setEditingCampaign(null);
              writeWizardRoute(null, true);
              if (status === 'scheduled') {
                setScheduledCampaignId(id);
                setTopView('scheduled');
                writeScreenRoute(id, 'scheduled', true);
                return;
              }
              setMonitorId(id);
              setTopView('monitor');
              writeScreenRoute(id, 'monitor', true);
            }}
            initial={{ ...wizardInitial, step: wizardRoute?.step }}
            routeStep={wizardRoute?.step}
            routeReturnTo={wizardRoute?.returnTo}
            onRouteStepChange={onWizardStepChange}
            onDraftIdentity={onDraftIdentity}
          />
        </Suspense>
      </div>
    );
  }

  if (topView === 'monitor' && monitorId) {
    // X145/TL-154: carregando -> erro -> vazio -> conteúdo (monitorContent). Sem o
    // boundary, uma leitura de campanhas que falhou aparecia como "nenhuma campanha
    // em andamento". O endereço é `?campaign=&tab=monitor`.
    return (
      <div className="min-h-full w-full min-w-0 bg-background">
        {/* X053: trilha clicável — o item "Campanhas" (índice 1) navega de volta à lista. */}
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <ModuleBreadcrumb items={['Talk X', 'Campanhas', monitorCampaign?.name ?? 'Monitor']} onItemClick={(i) => { if (i === 1) backToList(); }} />
        </div>
        {monitorContent}
      </div>
    );
  }

  if (helpRoute) {
    return (
      <div className="min-h-full w-full min-w-0 bg-background">
        <Suspense fallback={null}>
          <TalkXHelpCenter
            route={helpRoute}
            onRouteChange={changeHelpRoute}
            onClose={closeHelp}
            actions={
              <Suspense fallback={null}>
                <TalkXHelpActions
                  campaigns={campaigns}
                  onOpenArticle={(article) => changeHelpRoute({ article })}
                  onOpenCampaign={openCampaignFromHelp}
                  onOpenSettings={openSettingsFromHelp}
                />
              </Suspense>
            }
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="min-h-full w-full min-w-0 bg-background space-y-5">
      <ModuleHeader
        icon={Zap}
        breadcrumb={moduleTrail(activeTab, activeSub)}
        title="Campanhas"
        subtitle="Conecte. Engaje. Converta. Comunicação em escala, com resultado real."
        right={
          <div className="flex items-center gap-3">
            <ActiveCampaignIndicator
              campaigns={campaigns}
              live={isLive}
              onOpen={(id) => {
                const campaign = campaigns.find((candidate) => candidate.id === id);
                if (campaign) onView(campaign);
              }}
            />
            <button
              type="button" onClick={openCommandPalette}
              className="talkx-glow-ring inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-border/60 bg-input/40 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors text-xs font-medium"
              aria-label="Buscar (⌘K)"
            >
              <Search className="w-4 h-4" />Buscar
            </button>
            <button
              type="button" ref={helpTriggerRef} onClick={() => changeHelpRoute({})}
              className="talkx-glow-ring inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-border/60 bg-input/40 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors text-xs font-medium"
            >
              <HelpCircle className="w-4 h-4" />Ajuda
            </button>
            <PrimaryButton icon={Plus} onClick={() => openNew()} className="shadow-[var(--shadow-glow-primary)]">Nova campanha</PrimaryButton>
          </div>
        }
      />
      <Tabs value={activeTab} onValueChange={(tab) => goTab(tab)} className="min-w-0">
        <div className="overflow-x-auto">
          <TabsList className="inline-flex gap-1.5 h-auto bg-transparent pb-0 px-0 w-full justify-start flex-wrap">
            <TabsTrigger value="overview"
              className="talkx-glow-ring h-10 px-4 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5
                data-[state=active]:bg-primary/12 data-[state=active]:border-primary/40 data-[state=active]:text-foreground
                data-[state=inactive]:bg-input/40 data-[state=inactive]:border-border/60 data-[state=inactive]:text-muted-foreground
                hover:data-[state=inactive]:text-foreground hover:data-[state=inactive]:border-border"
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />Visão geral
            </TabsTrigger>
            <TabsTrigger value="suppression"
              className="talkx-glow-ring h-10 px-4 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5
                data-[state=active]:bg-primary/12 data-[state=active]:border-primary/40 data-[state=active]:text-foreground
                data-[state=inactive]:bg-input/40 data-[state=inactive]:border-border/60 data-[state=inactive]:text-muted-foreground
                hover:data-[state=inactive]:text-foreground hover:data-[state=inactive]:border-border"
            >
              <ShieldBan className="w-4 h-4 shrink-0" />Lista de supressão
            </TabsTrigger>
            <TabsTrigger value="monitor"
              className="talkx-glow-ring h-10 px-4 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5
                data-[state=active]:bg-primary/12 data-[state=active]:border-primary/40 data-[state=active]:text-foreground
                data-[state=inactive]:bg-input/40 data-[state=inactive]:border-border/60 data-[state=inactive]:text-muted-foreground
                hover:data-[state=inactive]:text-foreground hover:data-[state=inactive]:border-border"
            >
              <Radio className="w-4 h-4 shrink-0" />Monitor
            </TabsTrigger>
          </TabsList>
            <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button type="button" className="talkx-glow-ring h-10 px-4 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5 bg-input/40 border-border/60 text-muted-foreground hover:text-foreground hover:border-border">
                              <BarChart3 className="w-4 h-4 shrink-0" />Analytics <span className="text-2xs text-muted-foreground">▾</span>
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onSelect={() => goTab('overview')}>Campanhas</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => goTab('segments')}>Segmentos</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => goTab('analytics')}>Comparativo</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => goTab('analytics', 'configuracoes')}>Configurações</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
            <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button type="button" className="talkx-glow-ring h-10 px-4 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5 bg-input/40 border-border/60 text-muted-foreground hover:text-foreground hover:border-border">
                              <FileText className="w-4 h-4 shrink-0" />Templates <span className="text-2xs text-muted-foreground">▾</span>
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onSelect={() => goTab('templates')}>Biblioteca</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => { setTemplateStartNew(true); goTab('templates'); }}>Novo template</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
        </div>

        <TabsContent value="overview" className="mt-4">
          {whatsappDisconnected && (
            <div className="mb-4" data-talkx-whatsapp-state="disconnected">
              <TalkXWhatsAppDisconnectedState onConnect={() => navigateToView('connections')} />
            </div>
          )}
          <TalkXOverview
            campaigns={campaigns} segments={segments} creators={creators} isLoading={isLoading}
            // X078 — a Visão geral recorta a lista no servidor (`useTalkXCampaignList`);
            // `campaigns` segue servindo KPIs, rail e rascunhos.
            paginateOnServer
            isError={isError} error={campaignsError} onRetry={() => refetchCampaigns()}
            onNew={() => openNew()} onEdit={(c) => openEdit(c)} onView={onView} onViewScheduled={openScheduled} onViewRunning={onViewRunning} onDuplicate={duplicateCampaign}
            onStart={(id) => { void startCampaign(id); }}
            // O `throw` depois do toast e' o que deixa a acao em massa saber QUAL
            // campanha falhou: sem ele a selecao era limpa inteira, inclusive a que
            // continuou enviando. A acao de linha nao passa por aqui (vai pelo
            // controlador de ciclo de vida), entao nada mais muda de comportamento.
            onPause={async (id) => { try { await pauseCampaign(id); toast.info('Campanha pausada'); } catch (e) { toast.error('Erro ao pausar'); throw e; } }}
            onCancel={async (id) => { try { await cancelCampaign(id); toast.info('Campanha cancelada'); } catch (e) { toast.error('Erro ao cancelar'); throw e; } }}
            onDelete={(id) => deleteCampaign.mutateAsync(id)}
            onGoTab={(tab) => { if (tab === 'templates') goTab('templates'); else if (tab === 'segments') goTab('segments'); else if (tab === 'contacts') navigateToView('contacts'); }}
          />
        </TabsContent>
        <TabsContent value="segments" className="mt-4">
          <Suspense fallback={<TalkXScreenFallback />}>
            <TalkXSegments onUseCampaign={(segmentIds) => openNew({ segmentIds })} />
          </Suspense>
        </TabsContent>
        <TabsContent value="templates" className="mt-4">
          <Suspense fallback={<TalkXScreenFallback />}>
            <TalkXTemplates
              onUseTemplate={(templateId) => openNew({ templateId })}
              startNew={templateStartNew}
              onStartNewHandled={() => setTemplateStartNew(false)}
              onOpenMonitor={(id) => { const c = campaigns.find((x) => x.id === id); if (c) openMonitor(c); }}
            />
          </Suspense>
        </TabsContent>
        <TabsContent value="suppression" className="mt-4">
          <Suspense fallback={<TalkXScreenFallback />}>
            <TalkXSuppression />
          </Suspense>
        </TabsContent>
        <TabsContent value="monitor" className="mt-4">
          {monitorContent}
        </TabsContent>
        <TabsContent value="analytics" className="mt-4">
          <Suspense fallback={<TalkXScreenFallback />}>
            {activeSub === 'configuracoes'
              ? <TalkXSettings />
              : (
                <SectionErrorBoundary sectionName="Analytics de campanhas">
                  <TalkXAnalytics campaigns={campaigns} isLoading={isLoading} isError={isError} />
                </SectionErrorBoundary>
              )}
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  );
}
