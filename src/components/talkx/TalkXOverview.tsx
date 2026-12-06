import React, { useMemo, useState } from 'react';
import {
  Users, Play, CheckCircle2, Target, Send, Eye, Pencil, Zap, Plus,
  FileText, Bookmark, BarChart3, ChevronDown, ChevronRight, Upload, Pause, Ban, Trash2,
} from 'lucide-react';
import { ProgressBar, VerTodasButton } from '@/components/dashboard/overview/DashboardCard';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import type { TalkXSegment } from '@/hooks/integrations/useTalkXSegments';
import {
  CAMPAIGN_STATUS, FilterBarV2, TalkXPagination, TalkXTable, StatusPill, RailCard, RailAction, IconTile,
  EntityCell, ChannelCell, ProgressCell, ResultsCell, DateByCell,
  TalkXEmptyState, TalkXFilteredEmptyState, TalkXSkeletonRows, KpiCard, KpiCardSkeleton, HeroCard, RecentList, TipCard,
  InsightCard, TalkXQueryBoundary, TalkXBulkBar, TalkXConfirmDialog,
  fmtInt, pct, fmtAgo, OBJECTIVES, TALKX_CHANNELS, TIPS,
} from './talkxShared';
import type { TalkXColumn, TalkXSort, RowAction } from './talkxShared';
import type { TalkXPeriodRange } from './kit/periods';
import { useTalkXInsights } from '@/hooks/integrations/useTalkXInsights';
import { useTalkXOverviewStats } from '@/hooks/integrations/useTalkXOverviewStats';
import { useCampaignRowActions } from './useCampaignRowActions';
import { useTalkXLifecycle, TalkXLifecycleDialog } from './useTalkXLifecycle';
import {
  TALKX_CAMPAIGN_DEFAULT_PAGE_SIZE, TALKX_CAMPAIGN_PAGE_SIZES,
  useTalkXCampaignList, type TalkXCampaignSortField,
} from '@/hooks/integrations/useTalkXCampaignList';

const STORAGE_KEY = 'talkx.overview.filters';
const LAYOUT_KEY = 'talkx.overview.layout';
function loadFilters() {
  try { const s = sessionStorage.getItem(STORAGE_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}
/** X081 — a alternância lista/grade é preferência do usuário: fica no localStorage. */
function loadLayout(): 'list' | 'grid' {
  try { return localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list'; } catch { return 'list'; }
}
/**
 * Data de referência da campanha para o recorte de período — a mesma que a lista
 * mostra em "Agendada em" (agendada → iniciada → criada), para que o filtro de
 * período não esconda linha cuja data está dentro do intervalo escolhido.
 */
function campaignDate(c: TalkXCampaign): string {
  return c.scheduled_at ?? c.started_at ?? c.created_at;
}

interface Props {
  campaigns: TalkXCampaign[];
  segments: TalkXSegment[];
  creators: Record<string, string>;
  isLoading: boolean;
  isError?: boolean;
  error?: Error | null;
  /**
   * Refaz a consulta de campanhas sem mexer em filtros nem rota. Serve o
   * "Tentar novamente" do erro (X047) e o ⟳ da barra de filtros (X081): o ⟳ gira
   * enquanto a promessa devolvida aqui não resolve.
   */
  onRetry?: () => void | Promise<unknown>;
  onNew: () => void;
  onEdit: (c: TalkXCampaign) => void;
  onView: (c: TalkXCampaign) => void;
  onViewScheduled?: (c: TalkXCampaign) => void;
  onViewRunning?: (c: TalkXCampaign) => void;
  onDuplicate: (c: TalkXCampaign) => void;
  /**
   * X051 — iniciar/pausar/retomar/cancelar NÃO passam mais por aqui: a tela
   * resolve o ciclo de vida pelo controlador único (`useTalkXLifecycle`). As
   * props seguem opcionais só para mocks/chamadores antigos.
   */
  onStart?: (id: string) => void;
  onPause?: (id: string, reason: string) => void;
  onCancel?: (id: string) => void;
  /** Devolve promessa quando o chamador sabe o resultado: o lote usa isso para manter selecionado o que falhou. */
  onDelete: (id: string) => void | Promise<unknown>;
  onGoTab: (tab: string) => void;
  /**
   * X078 — com `true` a lista é recortada no SERVIDOR (`useTalkXCampaignList`):
   * busca, status, segmento, criador, período, ordem e página vão na consulta, e
   * `campaigns` deixa de ser a fonte da lista. Sem a flag (mocks e chamadores
   * antigos) a tela segue com o recorte em memória.
   */
  paginateOnServer?: boolean;
}

/** X078 — chave de ordenação da tela -> coluna ordenada pelo servidor. */
const SERVER_SORT: Partial<Record<string, TalkXCampaignSortField>> = {
  name: 'name',
  status: 'status',
  results: 'sent_count',
  date: 'scheduled_at',
};

/** Sentinela dos seletores da tela para "sem filtro" (a mesma da barra). */
const ANY = 'all';

const OBJ_COLOR: Record<string, 'blue' | 'green' | 'red' | 'violet' | 'amber'> = { vendas: 'green', engajamento: 'blue', reativacao: 'amber', relacionamento: 'violet', pesquisa: 'blue', institucional: 'red' };

export function TalkXOverview({ campaigns, segments, creators, isLoading, isError, error, onRetry, onNew, onEdit, onView, onViewScheduled, onViewRunning, onDuplicate, onPause, onCancel, onDelete, onGoTab, paginateOnServer = false }: Props) {
  const saved = useMemo(() => loadFilters(), []);
  const { data: insights } = useTalkXInsights();
  // X051 — UM controlador para iniciar/pausar/retomar/cancelar: a Visão geral
  // usa a matriz de ações atual, mas delega ciclo de vida ao hook único.
  const lifecycle = useTalkXLifecycle();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>(() => saved?.status ?? 'all');
  const [objective, setObjective] = useState<string>(() => saved?.objective ?? 'all');
  const [channel, setChannel] = useState<string>(() => saved?.channel ?? 'all');
  const [segment, setSegment] = useState<string>(() => saved?.segment ?? 'all');
  const [creator, setCreator] = useState<string>(() => saved?.creator ?? 'all');
  const [period, setPeriod] = useState<string | null>(null);
  const [periodRange, setPeriodRange] = useState<TalkXPeriodRange | null>(null);
  const [page, setPage] = useState(1);
  // X078 — no servidor o tamanho da página precisa ser um dos oferecidos pela consulta.
  const [pageSize, setPageSize] = useState<number>(
    paginateOnServer ? TALKX_CAMPAIGN_DEFAULT_PAGE_SIZE : 8,
  );
  const [layout, setLayout] = useState<'list' | 'grid'>(loadLayout);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Ordenação por coluna (cliente). `null` = ordem de chegada da consulta (created_at desc).
  const [sort, setSort] = useState<TalkXSort | null>(null);
  // N35 — os blocos que o mock não tem ficam abaixo da tabela e recolhidos por padrão.
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  // X082 — dica do dia: índice muda por dia + offset manual (seta ›).
  // dayBase é calculado uma vez na montagem (lazy initializer) para evitar impureza.
  const [dayBase] = useState(() => Math.floor(Date.now() / 86400000));
  const [tipOffset, setTipOffset] = useState(0);
  const tipIndex = (dayBase + tipOffset) % TIPS.length;

  // X080 — as ações de linha (matriz por status + confirmação das ações que
  // mudam o estado da campanha) ficam em um lugar só e servem a tabela, a grade
  // e as "Últimas campanhas".
  const rowActions = useCampaignRowActions({
    onView,
    onViewScheduled,
    onViewRunning,
    onEdit,
    // Compatibilidade interna do hook de ações: a Visão geral nunca chama estas
    // props para ciclo de vida quando `onLifecycle` está presente.
    onStart: () => undefined,
    onPause: () => undefined,
    onCancel: () => undefined,
    onDelete,
    onDuplicate,
    onLifecycle: (kind, campaign) => lifecycle.request({ kind, target: campaign }),
  });

  React.useEffect(() => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ status, objective, channel, segment, creator })); } catch { /* ignore */ }
  }, [status, objective, channel, segment, creator]);

  // X081 — a alternância lista/grade é preferência: sobrevive ao recarregar a tela.
  React.useEffect(() => {
    try { localStorage.setItem(LAYOUT_KEY, layout); } catch { /* ignore */ }
  }, [layout]);

  const segmentName = (id?: string | null) => segments.find((s) => s.id === id)?.name;

  const filterValues = useMemo(() => ({ status, objective, channel, segment, creator }), [status, objective, channel, segment, creator]);
  const handleFilter = (key: string, val: string) => {
    if (key === 'status') { setStatus(val); setPage(1); }
    else if (key === 'objective') { setObjective(val); setPage(1); }
    else if (key === 'channel') { setChannel(val); setPage(1); }
    else if (key === 'segment') { setSegment(val); setPage(1); }
    else if (key === 'creator') { setCreator(val); setPage(1); }
  };
  /**
   * X081 — o chip de período só aparece porque a Visão geral consome o recorte
   * (R2-MOD-059): o intervalo recebido aqui corta a lista e os KPIs.
   */
  const handlePeriod = (p: string | null, range?: TalkXPeriodRange | null) => {
    setPeriod(p);
    setPeriodRange(range ?? null);
    setPage(1);
  };
  /**
   * ⟳ da barra — refaz a consulta de campanhas (a mesma que alimenta lista e KPIs)
   * e gira enquanto ela busca. O `finally` solta o giro também quando a consulta
   * falha (o erro é mostrado pelo boundary, o giro não pode ficar preso).
   */
  const handleRefresh = React.useCallback(async () => {
    if (!onRetry || refreshing) return;
    setRefreshing(true);
    try { await onRetry(); } catch { /* o boundary mostra o erro da consulta */ } finally { setRefreshing(false); }
  }, [onRetry, refreshing]);
  const periodAtivo = period !== null && period !== 'all';
  const hasActive = status !== 'all' || objective !== 'all' || channel !== 'all' || segment !== 'all' || creator !== 'all' || periodAtivo || search.trim() !== '';
  const clear = () => { setSearch(''); setStatus('all'); setObjective('all'); setChannel('all'); setSegment('all'); setCreator('all'); setPeriod(null); setPeriodRange(null); setPage(1); };

  const filterDefs = useMemo(() => [
    { key: 'status',    label: 'Todos os status',    allLabel: 'Todos os status',    options: Object.entries(CAMPAIGN_STATUS).map(([v, m]) => ({ value: v, label: m.label })) },
    { key: 'objective', label: 'Todos os objetivos', allLabel: 'Todos os objetivos', options: OBJECTIVES.map((o) => ({ value: o.value, label: o.label })) },
    // A15 — o motor só envia por WhatsApp: as opções são as de TALKX_CHANNELS.
    { key: 'channel',   label: 'Todos os canais',    allLabel: 'Todos os canais',    options: TALKX_CHANNELS.map((c) => ({ value: c.value, label: c.label })) },
    { key: 'segment',   label: 'Todos os segmentos', allLabel: 'Todos os segmentos', options: [{ value: 'manual', label: 'Seleção manual' }, ...segments.map((s) => ({ value: s.id, label: s.name }))] },
    { key: 'creator',   label: 'Todos os criadores', allLabel: 'Todos os criadores', options: Object.entries(creators).map(([id, n]) => ({ value: id, label: n })) },
  ], [segments, creators]);

  // X081 — o recorte de data vale para a lista E para os KPIs (os KPIs saem da
  // mesma coleção recortada, não da lista inteira).
  const noPeriodo = useMemo(() => {
    if (!periodRange) return campaigns;
    const from = periodRange.from.getTime();
    const to = periodRange.to.getTime();
    return campaigns.filter((c) => {
      const t = new Date(campaignDate(c)).getTime();
      return t >= from && t <= to;
    });
  }, [campaigns, periodRange]);

  const filteredMemoria = useMemo(() => {
    let r = noPeriodo;
    if (status !== 'all') r = r.filter((c) => c.status === status);
    if (objective !== 'all') r = r.filter((c) => (c.objective ?? 'engajamento') === objective);
    // A15/T01-032 — só existe o canal WhatsApp: escolher o canal real não
    // descarta nada; um valor fora de TALKX_CHANNELS (sessão antiga) não casa.
    if (channel !== 'all' && !TALKX_CHANNELS.some((ch) => ch.value === channel)) r = [];
    if (segment !== 'all') r = r.filter((c) => (segment === 'manual' ? !c.segment_id : c.segment_id === segment));
    if (creator !== 'all') r = r.filter((c) => c.created_by === creator);
    if (search.trim()) {
      const q = search.toLowerCase();
      r = r.filter((c) => c.name.toLowerCase().includes(q) || c.message_template.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q));
    }
    return r;
  }, [noPeriodo, status, objective, channel, segment, creator, search]);

  // X078 — o recorte da lista no banco. O motor só envia por WhatsApp (A15):
  // escolher o canal real não recorta nada e um valor fora de TALKX_CHANNELS
  // (sessão antiga) não casa — os dois casos viram o mesmo "sem linhas".
  const canalForaDoMotor = channel !== ANY && !TALKX_CHANNELS.some((ch) => ch.value === channel);
  const serverList = useTalkXCampaignList({
    search,
    status,
    segmentId: segment,
    createdBy: creator,
    from: periodRange ? periodRange.from.toISOString() : null,
    to: periodRange ? periodRange.to.toISOString() : null,
    sortBy: sort ? SERVER_SORT[sort.key] : undefined,
    sortAscending: sort ? sort.dir === 'asc' : undefined,
    // O objetivo não é coluna: quando escolhido, a página do servidor é filtrada
    // aqui — os demais filtros vão todos na consulta.
    refinar: (rows) => (objective === ANY ? rows : rows.filter((c) => (c.objective ?? 'engajamento') === objective)),
    page,
    onPageSizeChange: (next) => { setPageSize(next); setPage(1); },
    onPageChange: setPage,
  });
  const usarServidor = paginateOnServer;
  const filtered = useMemo(
    () => (usarServidor
      ? (canalForaDoMotor ? [] : serverList.rows)
      : (canalForaDoMotor ? [] : filteredMemoria)),
    [usarServidor, canalForaDoMotor, serverList.rows, filteredMemoria],
  );
  const totalDaLista = usarServidor ? (canalForaDoMotor ? 0 : serverList.totalCount) : filteredMemoria.length;
  const paginaDaLista = usarServidor ? serverList.page : page;
  const opcoesDePagina: number[] = usarServidor ? [...TALKX_CAMPAIGN_PAGE_SIZES] : [8, 20, 50];

  const sorted = useMemo(() => {
    if (usarServidor || !sort) return filtered;
    const valor = (c: TalkXCampaign): string | number => {
      switch (sort.key) {
        case 'name': return c.name.toLocaleLowerCase('pt-BR');
        case 'segment': return (segments.find((sg) => sg.id === c.segment_id)?.name ?? (c.audience_source === 'crm360' ? 'CRM 360°' : 'Seleção manual')).toLocaleLowerCase('pt-BR');
        case 'status': return CAMPAIGN_STATUS[c.status]?.label ?? c.status;
        case 'progress': return pct(c.sent_count + c.failed_count, c.total_recipients);
        case 'results': return c.sent_count;
        case 'date': return new Date(c.scheduled_at ?? c.started_at ?? c.created_at).getTime();
        default: return 0;
      }
    };
    const dir = sort.dir === 'asc' ? 1 : -1;
    // `sort` do Array é estável: empates mantêm a ordem de chegada.
    return [...filtered].sort((a, b) => {
      const va = valor(a); const vb = valor(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), 'pt-BR') * dir;
    });
  }, [filtered, sort, segments, usarServidor]);

  // No servidor a página já vem recortada; na memória o recorte é local.
  const pageItems = usarServidor ? sorted : sorted.slice((page - 1) * pageSize, page * pageSize);
  // Mudou o recorte (filtro, período, busca, página, ordenação) → a seleção é zerada.
  const recorteAtual = [status, objective, channel, segment, creator, period ?? '', search.trim(), page, pageSize, sort?.key ?? '', sort?.dir ?? ''].join('|');

  /**
   * A seleção morre quando o recorte muda. Esta limpeza vivia só no efeito do
   * `TalkXTable` (`kit/table.tsx:119-125`), que deixa de existir quando a busca
   * não acha nada ou quando a grade está ativa — e aí a barra continuava montada,
   * resolvendo os alvos na coleção COMPLETA: dava para excluir rascunho que o
   * filtro tinha escondido. Aqui ela fica com quem é dono da seleção, então vale
   * em tabela, grade e estado vazio. `layout` não entra na chave: trocar
   * lista/grade preserva a seleção, como desenhado.
   */
  const prevRecorte = React.useRef(recorteAtual);
  React.useEffect(() => {
    if (prevRecorte.current === recorteAtual) return;
    prevRecorte.current = recorteAtual;
    setSelected((atual) => (atual.size > 0 ? new Set() : atual));
  }, [recorteAtual]);

  // X081 — ações em massa: conta as elegíveis no conjunto selecionado.
  // A matriz é a MESMA de `campaignRowActions` e a de `delete_talkx_campaign`
  // (`supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql`,
  // que aceita só draft e scheduled). Oferecer `cancelled` habilitava um botão
  // que a RPC recusa com `talkx_campaign_not_deletable`, e deixava de fora a
  // agendada que o menu da linha já exclui.
  // X078 — no servidor a coleção completa não está no navegador (é justamente o
  // que a listagem paginada evita trafegar): os alvos saem das linhas carregadas.
  const selectedList = useMemo(
    () => (usarServidor ? filtered.filter((c) => selected.has(c.id)) : campaigns.filter((c) => selected.has(c.id))),
    [usarServidor, filtered, campaigns, selected],
  );
  const pauseEligible  = selectedList.filter((c) => c.status === 'sending');
  const cancelEligible = selectedList.filter((c) => c.status === 'sending' || c.status === 'paused' || c.status === 'scheduled');
  const deleteEligible = selectedList.filter((c) => c.status === 'draft' || c.status === 'scheduled');
  const bulkLabel = (count: number, label: string) => count > 0 ? `${label} (${count} de ${selected.size})` : label;

  /**
   * Ação em massa: UMA confirmação para o conjunto, e depois a operação em TODAS
   * as elegíveis. Chamar `rowActions.run` em laço não funcionava — cada chamada
   * substitui a mesma intenção do controlador de ciclo de vida
   * (`useTalkXLifecycle.request` → `setIntent(next)`, sem fila), então a
   * confirmação executava só a última. E `onDelete` em laço disparava a exclusão
   * sem confirmação nenhuma.
   */
  const [bulkIntent, setBulkIntent] = useState<{ kind: 'pause' | 'cancel' | 'delete'; targets: TalkXCampaign[] } | null>(null);
  const [bulkPending, setBulkPending] = useState(false);

  const BULK_COPY = {
    pause: { icon: Pause, iconColor: 'amber' as const, tone: 'primary' as const, title: 'Pausar campanhas', verb: 'Pausar', consequence: 'O envio para quem ainda não recebeu fica parado até você retomar.' },
    cancel: { icon: Ban, iconColor: 'red' as const, tone: 'danger' as const, title: 'Cancelar campanhas', verb: 'Cancelar', consequence: 'Cancelar não tem volta: quem ainda não recebeu não recebe mais.' },
    delete: { icon: Trash2, iconColor: 'red' as const, tone: 'danger' as const, title: 'Excluir campanhas', verb: 'Excluir', consequence: 'A exclusão não tem volta.' },
  };

  const runBulk = async () => {
    if (!bulkIntent) return;
    setBulkPending(true);
    // Quem falha fica selecionado, para a pessoa tentar de novo sem recomeçar a
    // seleção. Hoje os handlers da TalkXView engolem o erro de pausar/cancelar e
    // a exclusão usa `mutate` (não devolve a promessa), então nada chega aqui
    // como rejeição — a conta sai certa no momento em que eles propagarem.
    const falharam = new Set<string>();
    try {
      for (const c of bulkIntent.targets) {
        try {
          if (bulkIntent.kind === 'pause') await onPause?.(c.id, '');
          else if (bulkIntent.kind === 'cancel') await onCancel?.(c.id);
          else await onDelete(c.id);
        } catch {
          falharam.add(c.id);
        }
      }
      setSelected(falharam);
    } finally {
      setBulkPending(false);
      setBulkIntent(null);
    }
  };

  // X077 — os cinco números do topo saem da RPC `talkx_overview_stats` para o período da
  // barra (padrão: 30 dias); nenhum KPI é calculado aqui. Campo ausente = "Sem dados ainda".
  const { data: stats } = useTalkXOverviewStats(period, periodRange);
  const cur = stats?.current;
  const prev = stats?.previous ?? null;
  const rate = cur?.deliveryRatePct ?? null;
  const rateLabel = rate === null ? null : `${rate.toLocaleString('pt-BR')}%`;
  // Comparativo da taxa só com base: o período anterior precisa de pelo menos 50 enviados.
  const prevRate = prev && (prev.sent ?? 0) >= 50 ? prev.deliveryRatePct : null;

  // X081 — o recorte de data vale para a lista, para os KPIs e para o rail
  // ("Últimas campanhas"): um filtro que só vale em uma parte da tela mostra
  // campanha fora do período escolhido.
  const latest = useMemo(() => [...noPeriodo].sort((a, b) => (b.started_at ?? b.updated_at).localeCompare(a.started_at ?? a.updated_at)).slice(0, 4), [noPeriodo]);

  const drafts = useMemo(() => campaigns.filter((c) => c.status === 'draft'), [campaigns]);

  // X078 — o "Tentar novamente" é o da consulta que de fato alimenta a lista.
  const refetchLista = serverList.refetch;
  const retryLista = React.useCallback(() => {
    if (usarServidor) void refetchLista();
    else void onRetry?.();
  }, [usarServidor, refetchLista, onRetry]);

  // Colunas do mock da tela 01 (X079), sobre o `TalkXTable` do kit e as células do kit.
  const columns: TalkXColumn<TalkXCampaign>[] = [
    {
      key: 'name', header: 'Campanha', sortKey: 'name',
      render: (c) => (
        <button type="button" onClick={() => onView(c)} className="text-left min-w-0">
          <EntityCell
            name={c.name} description={c.description || c.message_template}
            mediaUrl={c.media_url} mediaType={c.media_type}
            icon={objectiveIcon(c.objective)} color={OBJ_COLOR[c.objective ?? 'engajamento'] ?? 'blue'}
          />
        </button>
      ),
    },
    {
      key: 'segment', header: 'Segmento / Público', sortKey: 'segment',
      render: (c) => (
        <>
          <span className="inline-block text-2xs font-medium px-2 py-0.5 rounded-md bg-muted/50 border border-border/60 text-foreground truncate max-w-[180px]">{segmentName(c.segment_id) ?? (c.audience_source === 'crm360' ? 'CRM 360°' : 'Seleção manual')}</span>
          <span className="block text-2xs text-foreground-secondary mt-1">{fmtInt(c.total_recipients)} contatos</span>
        </>
      ),
    },
    { key: 'channel', header: 'Canal', render: () => <ChannelCell /> },
    {
      key: 'status', header: 'Status', sortKey: 'status',
      render: (c) => (
        <div className="flex items-center gap-1.5">
          {c.status === 'sending' && <span className="talkx-dot-pulse" aria-hidden />}
          <StatusPill status={c.status} map={CAMPAIGN_STATUS} />
        </div>
      ),
    },
    {
      key: 'progress', header: 'Progresso', sortKey: 'progress', width: 150,
      render: (c) => <ProgressCell status={c.status} value={pct(c.sent_count + c.failed_count, c.total_recipients)} />,
    },
    {
      key: 'results', header: 'Resultados', sortKey: 'results',
      render: (c) => <ResultsCell sent={c.sent_count} delivered={c.delivered_count ?? 0} failed={c.failed_count} />,
    },
    {
      key: 'date', header: 'Agendada em', sortKey: 'date',
      render: (c) => <DateByCell date={c.scheduled_at ?? c.started_at ?? null} by={creators[c.created_by ?? ''] ?? null} />,
    },
  ];

  // Menu ⋮ da linha: a matriz por status e a confirmação saem do hook único (X080).
  const rowActionsFor = (c: TalkXCampaign): RowAction[] =>
    rowActions.actionsFor(c).map((action) => ({
      label: action.label, icon: action.icon, danger: action.destructive,
      onSelect: () => rowActions.run(action.id, c),
    }));

  // X047 — a Visão geral passa pelo boundary de consulta: carregando -> erro ->
  // vazio -> conteúdo. Com a consulta em erro a tela mostra o erro com retry
  // (nunca o vazio), e o retry só refaz a consulta — filtros e rota ficam como estão.
  return (
    <TalkXQueryBoundary
      query={{ isLoading, isError, error }}
      entity="as campanhas"
      onRetry={onRetry}
      skeleton={
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4 min-w-0">
          <div className="min-w-0 space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4">
              {Array.from({ length: 5 }).map((_, i) => <KpiCardSkeleton key={i} />)}
            </div>
            <div className="rounded-2xl bg-card border border-border/70 p-4"><TalkXSkeletonRows rows={5} /></div>
          </div>
        </div>
      }
      isEmpty={campaigns.length === 0}
      empty={<div className="p-4"><TalkXEmptyState preset="emptyCampaigns" onAction={onNew} /></div>}
    >
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4 min-w-0">
      <div className="min-w-0 space-y-4">
        {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4">
            <KpiCard icon={Users}         color="blue"   index={0} label="Total de campanhas"   value={cur?.campaignsSent} comparison={{ previous: prev?.campaignsSent, kind: 'relative' }} />
            <KpiCard icon={Play}          color="blue"   index={1} label="Em andamento"          value={stats?.active} />
            <KpiCard icon={CheckCircle2}  color="green"  index={2} label="Concluídas"            value={cur?.completed} comparison={{ previous: prev?.completed, kind: 'relative' }} />
            <KpiCard icon={Target}        color="green"  index={3} label="Taxa de sucesso"       value={rate} suffix="%" comparison={{ previous: prevRate, kind: 'points' }} />
            <KpiCard icon={Send}          color="violet" index={4} label="Contatos alcançados"   value={cur?.contactsReached} comparison={{ previous: prev?.contactsReached, kind: 'relative' }} bars={stats?.dailySent} />
          </div>

        {/* Filtros */}
        <FilterBarV2
          search={search} onSearch={(v) => { setSearch(v); setPage(1); }} placeholder="Buscar campanhas…"
          filters={filterDefs} values={filterValues} onFilter={handleFilter}
          hasActive={hasActive} onClear={clear}
          period={period} onPeriodChange={handlePeriod}
          onRefresh={onRetry ? handleRefresh : undefined} refreshing={refreshing}
          view={layout} onView={setLayout}
        />

        {/* X081 — barra de seleção em massa */}
        {selected.size > 0 && (
          <TalkXBulkBar
            count={selected.size}
            onClear={() => setSelected(new Set())}
            actions={<>
              <button type="button" disabled={pauseEligible.length === 0}
                onClick={() => setBulkIntent({ kind: 'pause', targets: pauseEligible })}
                className="text-xs font-semibold text-foreground-secondary hover:text-foreground disabled:opacity-40 transition-colors">
                {bulkLabel(pauseEligible.length, 'Pausar')}
              </button>
              <button type="button" disabled={cancelEligible.length === 0}
                onClick={() => setBulkIntent({ kind: 'cancel', targets: cancelEligible })}
                className="text-xs font-semibold text-foreground-secondary hover:text-foreground disabled:opacity-40 transition-colors">
                {bulkLabel(cancelEligible.length, 'Cancelar')}
              </button>
              <button type="button" disabled={deleteEligible.length === 0}
                onClick={() => setBulkIntent({ kind: 'delete', targets: deleteEligible })}
                className="text-xs font-semibold text-destructive hover:text-destructive/80 disabled:opacity-40 transition-colors">
                {bulkLabel(deleteEligible.length, 'Excluir')}
              </button>
            </>}
          />
        )}

        {/* Tabela */}
        <section className="rounded-2xl bg-card border border-border/70 overflow-hidden">
          {usarServidor && serverList.isLoading ? (
            // Primeira carga do recorte do servidor: esqueleto, nunca "nenhuma campanha".
            <div className="p-4"><TalkXSkeletonRows rows={Math.min(pageSize, 8)} /></div>
          ) : usarServidor && serverList.isError ? (
            // Consulta falhou: o erro tem precedência sobre o vazio (regra do kit) e
            // sobre o esqueleto — a lista já não está vindo.
            <div className="p-4">
              <TalkXQueryBoundary
                query={{ isError: true, error: serverList.error as Error | null }}
                entity="as campanhas"
                onRetry={retryLista}
                skeleton={null}
                isEmpty={false}
                empty={null}
              >
                {null}
              </TalkXQueryBoundary>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-4"><TalkXFilteredEmptyState onClearFilters={clear} /></div>
          ) : layout === 'grid' ? (
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3">
              {pageItems.map((c) => <CampaignGridCard key={c.id} c={c} segmentName={segmentName(c.segment_id)} onView={() => onView(c)} onEdit={() => onEdit(c)} />)}
            </div>
          ) : (
            <TalkXTable<TalkXCampaign>
              columns={columns}
              rows={pageItems}
              getId={(c) => c.id}
              selectable
              selected={selected}
              onSelectionChange={setSelected}
              selectionResetKey={recorteAtual}
              sort={sort}
              onSortChange={(next) => {
                // Coluna que o servidor não ordena (segmento, progresso) volta à
                // ordem da consulta em vez de ordenar só a página visível.
                setSort(usarServidor && next && !SERVER_SORT[next.key] ? null : next);
                setPage(1);
              }}
              rowLabel={(c) => c.name}
              rowBusy={(c) => rowActions.pendingId === c.id}
              rowActions={rowActionsFor}
              className="min-w-0"
            />
          )}
          {filtered.length > 0 && <div className="px-4 pb-4 pt-2 border-t border-border/50"><TalkXPagination page={paginaDaLista} pageSize={pageSize} total={totalDaLista} pageSizes={opcoesDePagina} onPage={usarServidor ? serverList.goToPage : setPage} onPageSize={(n) => { setPageSize(n); setPage(1); }} noun="campanhas" /></div>}
        </section>

        {/* E68: Rascunhos pendentes — abaixo da tabela e recolhido por padrão (N35 / TL-115). */}
        {drafts.length > 0 && (
          <section className="rounded-2xl bg-card border border-dash-amber/30 overflow-hidden">
            <button
              type="button"
              aria-expanded={draftsOpen}
              aria-controls="talkx-overview-drafts"
              onClick={() => setDraftsOpen((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-muted/10 transition-colors"
            >
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-dash-amber" aria-hidden />
                <span className="text-[13px] font-semibold text-foreground">Rascunhos pendentes</span>
                <span className="text-2xs text-muted-foreground">({drafts.length})</span>
              </span>
              {draftsOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground" aria-hidden /> : <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden />}
            </button>
            {draftsOpen && (
              <div id="talkx-overview-drafts" className="divide-y divide-border/50 border-t border-border/50">
                {drafts.slice(0, 5).map((c) => (
                  <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-muted/10 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-lg bg-dash-amber/20 border border-dash-amber/30 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-dash-amber" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-foreground truncate">{c.name || 'Sem nome'}</p>
                        <p className="text-2xs text-muted-foreground">{fmtAgo(c.updated_at)}</p>
                      </div>
                    </div>
                    {/* TL-175A: âmbar de PREENCHIMENTO como TEXTO sobre a própria tinta media
                        1,67:1 no tema claro (axe color-contrast, sério). O par de texto do
                        sistema — o mesmo que o PriorityChip usa no "alta" — fecha 5,09:1 no
                        claro e 8,21:1 no escuro sobre `bg-dash-amber/10`. */}
                    <button type="button" onClick={() => onEdit(c)} className="h-8 px-3 rounded-lg text-xs font-medium border border-dash-amber/40 bg-dash-amber/10 text-[hsl(var(--warning-text))] hover:bg-dash-amber/20 shrink-0 flex items-center gap-1.5">
                      <Pencil className="w-3.5 h-3.5" />Retomar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* E94: Insights heurísticos — também abaixo da tabela e recolhido por padrão. */}
        {insights && insights.length > 0 && (
          <section className="space-y-3">
            <button
              type="button"
              aria-expanded={insightsOpen}
              aria-controls="talkx-overview-insights"
              onClick={() => setInsightsOpen((v) => !v)}
              className="flex items-center gap-2 px-1 text-left"
            >
              {insightsOpen ? <ChevronDown className="w-4 h-4 text-muted-foreground" aria-hidden /> : <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden />}
              <span className="text-sm font-semibold text-foreground">Insights</span>
              <span className="text-xs text-muted-foreground">({insights.length})</span>
            </button>
            {insightsOpen && (
              <div id="talkx-overview-insights" className="space-y-2">
                {insights.map((insight) => (
                  <InsightCard
                    key={insight.id}
                    type={insight.type}
                    title={insight.title}
                    description={insight.description}
                    priority={insight.priority}
                    applyLabel={insight.applyLabel}
                    onApply={insight.apply}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Rail */}
      <div className="space-y-4 min-w-0">
        <HeroCard
          icon={Zap} title="Talk X"
          subtitle="Campanhas que geram conversas e resultados."
          metrics={[
            { label: 'Mensagens enviadas', value: cur?.sent == null ? '—' : fmtInt(cur.sent) },
            { label: 'Taxa de sucesso', value: rateLabel ?? '—' },
            { label: 'Segmentos salvos', value: fmtInt(segments.length) },
          ]}
        />
        <RailCard icon={Zap} title="Ações rápidas">
          <div className="space-y-1.5">
            <RailAction icon={Plus}     color="blue"   title="Nova campanha"      subtitle="Criar do zero"              onClick={onNew} />
            <RailAction icon={FileText} color="violet" title="Usar template"      subtitle="Escolher da biblioteca"     onClick={() => onGoTab('templates')} />
            <RailAction icon={Bookmark} color="green"  title="Criar segmento"     subtitle="Definir público-alvo"       onClick={() => onGoTab('segments')} />
            <RailAction icon={Upload}   color="amber"  title="Importar contatos"  subtitle="Adicionar novos contatos"   onClick={() => onGoTab('contacts')} />
          </div>
        </RailCard>
        <RailCard icon={BarChart3} title="Últimas campanhas" right={<VerTodasButton onClick={clear} />}>
          {latest.length === 0 ? <p className="text-xs text-muted-foreground">Nenhuma campanha ainda.</p> : (
            <RecentList items={latest.map((c) => {
              const m = CAMPAIGN_STATUS[c.status] ?? CAMPAIGN_STATUS.draft;
              return { id: c.id, name: c.name, statusLabel: m.label, statusTone: m.tone, pct: c.total_recipients > 0 && c.status !== 'draft' ? pct(c.sent_count+c.failed_count, c.total_recipients) : undefined, onOpen: () => onView(c) };
            })} />
          )}
        </RailCard>
        <TipCard tip={TIPS[tipIndex]} onNext={() => setTipOffset((o) => (o + 1) % TIPS.length)} />
      </div>

      {/* X080 — duplicar/excluir seguem nas confirmações de linha; X051 — ciclo de vida usa um diálogo único. */}
      {rowActions.dialogs}
      <TalkXLifecycleDialog controller={lifecycle} />
      {bulkIntent && (
        <TalkXConfirmDialog
          open
          onClose={() => setBulkIntent(null)}
          onConfirm={runBulk}
          loading={bulkPending}
          icon={BULK_COPY[bulkIntent.kind].icon}
          iconColor={BULK_COPY[bulkIntent.kind].iconColor}
          tone={BULK_COPY[bulkIntent.kind].tone}
          title={BULK_COPY[bulkIntent.kind].title}
          description={`${BULK_COPY[bulkIntent.kind].verb} ${bulkIntent.targets.length} ${bulkIntent.targets.length === 1 ? 'campanha' : 'campanhas'} de uma vez?`}
          consequence={BULK_COPY[bulkIntent.kind].consequence}
          confirmLabel={`${BULK_COPY[bulkIntent.kind].verb} ${bulkIntent.targets.length}`}
          details={bulkIntent.targets.slice(0, 8).map((c) => ({ label: c.name, value: CAMPAIGN_STATUS[c.status]?.label ?? c.status }))}
        />
      )}
    </div>
    </TalkXQueryBoundary>
  );
}

function objectiveIcon(obj?: string) {
  switch (obj) {
    case 'vendas': return Target;
    case 'reativacao': return Send;
    case 'relacionamento': return Users;
    case 'pesquisa': return BarChart3;
    case 'institucional': return FileText;
    default: return Zap;
  }
}

function CampaignGridCard({ c, segmentName, onView, onEdit }: { c: TalkXCampaign; segmentName?: string; onView: () => void; onEdit: () => void }) {
  const done = c.sent_count + c.failed_count;
  const progress = pct(done, c.total_recipients);
  return (
    <div className="rounded-2xl border border-border/70 bg-input/20 p-4 hover:border-primary/40 transition-colors">
      <div className="flex items-start gap-3">
        <IconTile icon={objectiveIcon(c.objective)} color={OBJ_COLOR[c.objective ?? 'engajamento'] ?? 'blue'} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground truncate">{c.name}</p>
          <p className="text-2xs text-foreground-secondary line-clamp-2">{c.description || c.message_template}</p>
        </div>
        <StatusPill status={c.status} map={CAMPAIGN_STATUS} />
      </div>
      <div className="mt-3 flex items-center justify-between text-2xs text-foreground-secondary">
        <span>{segmentName ?? 'Seleção manual'} · {fmtInt(c.total_recipients)} contatos</span>
        <span>{done > 0 ? `${fmtInt(c.sent_count)} enviados` : '—'}</span>
      </div>
      {done > 0 && <div className="mt-2"><ProgressBar value={progress} tone={c.status === 'completed' ? 'success' : 'info'} height={6} label={`Progresso do disparo de ${c.name}`} /></div>}
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={onView} className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" />{c.status === 'completed' ? 'Relatório' : 'Monitorar'}</button>
        {(c.status === 'draft' || c.status === 'scheduled') && <button type="button" onClick={onEdit} className="h-8 px-3 rounded-lg border border-border/70 bg-input/40 text-xs font-medium flex items-center gap-1.5"><Pencil className="w-3.5 h-3.5" />Editar</button>}
        <span className="ml-auto text-3xs text-muted-foreground">{fmtAgo(c.updated_at)}</span>
      </div>
    </div>
  );
}
