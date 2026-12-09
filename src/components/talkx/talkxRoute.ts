// X052 — endereço do módulo Talk X: um único dono dos parâmetros da query.
// `tab`/`sub` (aba e sub-visão), `campaign`/`segment`/`template` (item aberto) e,
// reexportados de talkxWizardRoute.ts, `wizard`/`step` (editor de campanha).
//
// Mesmo rigor do parser do wizard: parâmetro duplicado é endereço AMBÍGUO e é
// rejeitado em vez de coagido — o valor repetido nunca é escolhido "por acaso"
// (antes, `?tab=analytics&tab=suppression` abria analytics em silêncio). Quem lê
// recebe `needsNormalization` e substitui o endereço sem criar entrada de histórico.
//
// Quem grava: `goTab` (aba/sub) e `pushTalkXOpenRoute`/`replaceTalkXOpenRoute`
// (item aberto — é o que a busca do módulo grava em X054).

import { parseTalkXWizardRoute, type ParsedTalkXWizardRoute } from './talkxWizardRoute';

export {
  formatTalkXWizardRoute,
  pushTalkXWizardRoute,
  replaceTalkXWizardRoute,
  type TalkXWizardRoute,
} from './talkxWizardRoute';
export { parseTalkXWizardRoute };

export const TALKX_TABS = ['overview', 'segments', 'templates', 'suppression', 'monitor', 'analytics'] as const;
export type TalkXTab = (typeof TALKX_TABS)[number];

// `tab=campaigns` é alias de `overview`: a listagem de campanhas mora na Visão geral
// (mock 01, que é a tela real; o mock 17 é prancha de referência).
const TAB_ALIASES: Record<string, TalkXTab> = { campaigns: 'overview' };

export type TalkXTabRoute = { tab: TalkXTab; sub?: string };

export type ParsedTalkXRoute = TalkXTabRoute & {
  /** Item aberto pela URL. Só um por endereço: `pushTalkXOpenRoute` limpa os outros. */
  campaign?: string;
  segment?: string;
  template?: string;
  /** Item aberto rejeitado (vazio/duplicado): o endereço precisa ser reescrito sem ele. */
  malformedOpen: TalkXOpenKind[];
  /** O wizard mantém um dono só (talkxWizardRoute.ts); o sinal de normalização
   * dele vive dentro de `wizard`, separado do sinal deste parser. */
  wizard: ParsedTalkXWizardRoute;
  /** Normalização de `tab`, `sub`, `campaign`, `segment` ou `template`. */
  needsNormalization: boolean;
};

const OPEN_TARGETS = ['campaign', 'segment', 'template'] as const;
export type TalkXOpenKind = (typeof OPEN_TARGETS)[number];
export type TalkXOpenTarget = { kind: TalkXOpenKind; id: string } | null;

/** Ausente = `undefined`; duplicado (ou vazio, no caso de id) = rejeitado. */
function readSingle(params: URLSearchParams, name: string): string | null | undefined {
  const values = params.getAll(name);
  if (values.length === 0) return undefined;
  return values.length === 1 ? values[0] : null;
}

function isKnownTab(value: string): value is TalkXTab {
  return (TALKX_TABS as readonly string[]).includes(value);
}

/** Resolve uma aba digitada/gravada: alias e nome conhecido passam, o resto cai na Visão geral. */
function resolveTab(value: string): TalkXTab | null {
  const alias = TAB_ALIASES[value];
  if (alias) return alias;
  return isKnownTab(value) ? value : null;
}

function readOpenTarget(params: URLSearchParams, name: TalkXOpenKind): { id?: string; malformed: boolean } {
  const raw = readSingle(params, name);
  if (raw === undefined) return { malformed: false };
  // Vazio não abre nada e duplicado não escolhe item: nos dois casos o endereço é reescrito.
  if (raw === null || raw.trim() === '') return { malformed: true };
  return { id: raw, malformed: false };
}

export function parseTalkXRoute(search: string): ParsedTalkXRoute {
  const params = new URLSearchParams(search);
  const rawTab = readSingle(params, 'tab');
  const rawSub = readSingle(params, 'sub');

  let needsNormalization = false;
  let tab: TalkXTab = 'overview';

  if (rawTab !== undefined) {
    const resolved = rawTab === null ? null : resolveTab(rawTab);
    if (resolved) tab = resolved;
    else needsNormalization = true; // duplicado ou desconhecido: não escolhe aba por conta própria
  }

  // X145 — `?screen=monitor` é o endereço antigo do Monitor (tela cheia, sem abas).
  // O link gravado continua abrindo o Monitor, agora pela aba; sem isso o endereço
  // cairia na Visão geral. Só vale quando a URL não traz `tab` (com `tab=` explícito
  // a aba digitada manda).
  const screenRoute = parseTalkXScreenRoute(search);
  if (rawTab === undefined && screenRoute.route?.screen === 'monitor') tab = 'monitor';

  let sub: string | undefined;
  if (rawSub !== undefined) {
    if (rawSub === null || rawSub.trim() === '') needsNormalization = true;
    else sub = rawSub;
  }

  const campaign = readOpenTarget(params, 'campaign');
  const segment = readOpenTarget(params, 'segment');
  const template = readOpenTarget(params, 'template');
  const malformed = { campaign: campaign.malformed, segment: segment.malformed, template: template.malformed };
  const malformedOpen = OPEN_TARGETS.filter((kind) => malformed[kind]);
  if (malformedOpen.length) needsNormalization = true;

  return {
    tab,
    sub,
    campaign: campaign.id,
    segment: segment.id,
    template: template.id,
    malformedOpen,
    wizard: parseTalkXWizardRoute(search),
    needsNormalization,
  };
}

export function formatTalkXTabRoute(current: URL, route: TalkXTabRoute): string {
  const url = new URL(current.href);
  url.searchParams.set('tab', route.tab);
  if (route.sub) url.searchParams.set('sub', route.sub);
  else url.searchParams.delete('sub');
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Navega para a aba. Aceita o alias e nomes desconhecidos: grava sempre a aba canônica. */
export function goTab(tab: string, sub?: string): void {
  const route: TalkXTabRoute = {
    tab: resolveTab(tab) ?? 'overview',
    sub: sub && sub.trim() ? sub : undefined,
  };
  window.history.pushState(null, '', formatTalkXTabRoute(new URL(window.location.href), route));
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function replaceTalkXTabRoute(route: TalkXTabRoute): void {
  window.history.replaceState(null, '', formatTalkXTabRoute(new URL(window.location.href), route));
}

/**
 * X052/TL-109 — normaliza só o item aberto rejeitado (vazio/duplicado): remove do
 * endereço exatamente os parâmetros malformados e preserva os válidos (inclusive
 * `campaign`, que é do roteamento de tela). `replace` de propósito: corrigir um
 * endereço ambíguo não pode criar entrada nova no histórico.
 */
export function replaceTalkXOpenRouteCleanup(malformed: readonly TalkXOpenKind[]): void {
  const url = new URL(window.location.href);
  for (const kind of malformed) url.searchParams.delete(kind);
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

export function formatTalkXOpenRoute(current: URL, target: TalkXOpenTarget): string {
  const url = new URL(current.href);
  for (const kind of OPEN_TARGETS) url.searchParams.delete(kind);
  if (target) url.searchParams.set(target.kind, target.id);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function pushTalkXOpenRoute(target: TalkXOpenTarget): void {
  window.history.pushState(null, '', formatTalkXOpenRoute(new URL(window.location.href), target));
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function replaceTalkXOpenRoute(target: TalkXOpenTarget): void {
  window.history.replaceState(null, '', formatTalkXOpenRoute(new URL(window.location.href), target));
}

// --- Screen routing (TL-152): campaign monitor screen via ?screen= ---

export type TalkXScreen = 'monitor' | 'scheduled' | 'running' | 'paused' | 'report';
export type TalkXScreenTarget = TalkXScreen | 'wizard';

export type TalkXRoute = {
  campaignId: string;
  screen?: TalkXScreen;
};

export type ParsedTalkXScreenRoute = {
  route: TalkXRoute | null;
  needsNormalization: boolean;
};

const SCREENS = new Set<string>(['monitor', 'scheduled', 'running', 'paused', 'report']);
const CAMPAIGN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

/**
 * A situação da campanha decide a tela de acompanhamento.
 * `paused` tem tela própria (TalkXCampaignPaused, X156/T13); `completed` abre o
 * relatório (TalkXCampaignReport, tela 14 — X143/X163). `cancelled` segue no
 * monitor em leitura: o relatório ainda não mostra os "não enviados" (X163).
 */
export function screenForStatus(status: string | null | undefined): TalkXScreenTarget {
  switch (status) {
    case 'draft':
      return 'wizard';
    case 'scheduled':
      return 'scheduled';
    case 'sending':
      return 'running';
    case 'paused':
      return 'paused';
    case 'completed':
      return 'report';
    case 'cancelled':
      return 'monitor';
    default:
      return 'monitor';
  }
}

/**
 * Lê só a parte da campanha aberta do query string.
 * `undefined` na tela significa "a situação decide";
 * `null` (duplicado) ou valor malformado nunca abrem campanha.
 */
export function parseTalkXScreenRoute(search: string): ParsedTalkXScreenRoute {
  const params = new URLSearchParams(search);
  const rawCampaign = readSingle(params, 'campaign');
  const rawScreen = readSingle(params, 'screen');

  if (rawCampaign === undefined) {
    return { route: null, needsNormalization: rawScreen !== undefined && rawScreen !== 'help' };
  }

  if (rawCampaign === null || !CAMPAIGN_ID.test(rawCampaign)) {
    return { route: null, needsNormalization: true };
  }

  if (rawScreen === null) {
    return { route: null, needsNormalization: true };
  }

  if (rawScreen !== undefined && !SCREENS.has(rawScreen)) {
    return { route: null, needsNormalization: true };
  }

  return {
    route: rawScreen === undefined
      ? { campaignId: rawCampaign }
      : { campaignId: rawCampaign, screen: rawScreen as TalkXScreen },
    needsNormalization: false,
  };
}

export function formatTalkXRoute(current: URL, route: TalkXRoute | null): string {
  const url = new URL(current.href);
  if (route) {
    url.searchParams.set('campaign', route.campaignId);
    if (route.screen) url.searchParams.set('screen', route.screen);
    else url.searchParams.delete('screen');
  } else {
    url.searchParams.delete('campaign');
    url.searchParams.delete('screen');
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function replaceTalkXRoute(route: TalkXRoute | null): void {
  window.history.replaceState(null, '', formatTalkXRoute(new URL(window.location.href), route));
}

// --- Abas da Tela 13 (X157) -----------------------------------------------
// A campanha pausada tem telas próprias dentro da mesma página; a aba vive em
// `&ptab=` para o operador poder mandar o link de "Agendamentos" ou "Histórico"
// a outra pessoa. Mesmo rigor do resto do módulo: duplicado ou desconhecido não
// escolhe aba por conta própria — cai na Visão Geral e o endereço é reescrito.

export const TALKX_PAUSED_TABS = [
  'visao-geral',
  'segmentos',
  'destinatarios',
  'mensagens',
  'agendamentos',
  'analises',
  'historico',
  'configuracoes',
] as const;
export type TalkXPausedTab = (typeof TALKX_PAUSED_TABS)[number];

/** Rótulo de cada aba, na ordem do kit (faixa de abas da Tela 13). */
export const TALKX_PAUSED_TAB_LABELS: Record<TalkXPausedTab, string> = {
  'visao-geral': 'Visão Geral',
  segmentos: 'Segmentos',
  destinatarios: 'Destinatários',
  mensagens: 'Mensagens',
  agendamentos: 'Agendamentos',
  analises: 'Análises',
  historico: 'Histórico',
  configuracoes: 'Configurações',
};

export type ParsedTalkXPausedTabRoute = {
  tab: TalkXPausedTab;
  /** `ptab` duplicado/desconhecido: reescrever o endereço sem criar entrada de histórico. */
  needsNormalization: boolean;
};

function isPausedTab(value: string): value is TalkXPausedTab {
  return (TALKX_PAUSED_TABS as readonly string[]).includes(value);
}

export function parseTalkXPausedTabRoute(search: string): ParsedTalkXPausedTabRoute {
  const raw = readSingle(new URLSearchParams(search), 'ptab');
  if (raw === undefined) return { tab: 'visao-geral', needsNormalization: false };
  if (raw === null || !isPausedTab(raw)) return { tab: 'visao-geral', needsNormalization: true };
  return { tab: raw, needsNormalization: false };
}

export function formatTalkXPausedTabRoute(current: URL, tab: TalkXPausedTab): string {
  const url = new URL(current.href);
  // A aba canônica é a Visão Geral: `&ptab=visao-geral` polui o endereço sem mudar nada.
  if (tab === 'visao-geral') url.searchParams.delete('ptab');
  else url.searchParams.set('ptab', tab);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function goPausedTab(tab: TalkXPausedTab): void {
  window.history.pushState(null, '', formatTalkXPausedTabRoute(new URL(window.location.href), tab));
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function replaceTalkXPausedTabRoute(tab: TalkXPausedTab): void {
  window.history.replaceState(null, '', formatTalkXPausedTabRoute(new URL(window.location.href), tab));
}
