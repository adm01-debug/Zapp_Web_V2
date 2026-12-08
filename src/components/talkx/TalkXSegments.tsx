import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Bookmark, Star, StarOff, Pencil, Trash2, Zap, BarChart3, X, MoreVertical, Users, Shield, Check, Database, Search,
  Archive, AlertTriangle, PowerOff, Tag, RefreshCw, LayoutList, LayoutGrid, RotateCcw, FileClock,
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import { PrimaryButton, GhostButton, Pill, ProgressBar, InitialsAvatar } from '@/components/dashboard/overview/DashboardCard';
import { DashboardKpiCard, type KpiDelta } from '@/components/dashboard/overview/DashboardKpiCard';
import { cn } from '@/lib/utils';
import { useTalkXSegments, emptyRules, RULE_FIELDS, RULE_OPS, useAudienceEstimate, countAudience, DEFAULT_SEGMENT_LIBRARY_FILTERS, SEGMENT_LIBRARY_PAGE_SIZE_DEFAULT, SEGMENT_LIBRARY_OWNER_NONE, parseSegmentLibraryFilters, readSegmentLibraryPageSize, readSegmentLibraryPageSizeFromUrl, saveSegmentLibraryPageSize, syncSegmentLibraryUrl, clearSegmentLibraryUrl, type SegmentRule, type SegmentLibraryFilters, type TalkXSegment, type TalkXSegmentLibraryStats, type TalkXSegmentLibraryMonth, type TalkXSegmentBulkAction, type TalkXSegmentBulkResult } from '@/hooks/integrations/useTalkXSegments';
import { RailCard, MetaRow, TalkXEmptyState, TalkXSkeletonRows, FilterBarV2, TalkXPagination, Th, Td, KpiCardSkeleton, TalkXConfirmDialog, TalkXBulkBar, fmtInt, fmtDateTime, fmtAgo } from './talkxShared';
import { TalkXCrmUnavailableState, TalkXQueryBoundary } from './kit/states';
import { ServiceStatusSheet } from './kit/ServiceStatusSheet';
import { useTalkXServiceStatus } from '@/hooks/integrations/useTalkXServiceStatus';
import { TalkXSegmentBuilder } from './segments/TalkXSegmentBuilder';
import { SegmentTagsBlock } from './segments/SegmentTagsBlock';
import { SegmentVersionsBlock } from './segments/SegmentVersionsBlock';
import { SegmentCountTrendBlock } from './segments/SegmentCountTrendBlock';
import { useSegmentCountTrend } from '@/hooks/integrations/useTalkXSegmentCountHistory';
import type { TalkXSegmentVersion } from '@/hooks/integrations/useTalkXSegmentVersions';
import { SegmentAudienceTabs } from './segments/SegmentAudienceTabs';
import { openContactChat } from '@/lib/openContactChat';
import { SegmentSideList } from './segments/SegmentSideList';
import type { SegmentBuilderContent } from './segments/segmentBuilderReducer';
import { validateSegmentRules } from './segments/segmentValidation';
import { parseTalkXSegmentsRoute, pushTalkXSegmentsRoute, replaceTalkXSegmentsRoute, type TalkXSegmentsRoute } from './segments/talkxSegmentsRoute';
import { toast } from 'sonner';

interface Props {
  onUseCampaign: (segmentIds: string[]) => void;
}

/** Rascunho aberto no construtor (X099): o id é o do segmento em edição, ou null no novo. */
interface EditingSeed extends SegmentBuilderContent { id: string | null }

export function TalkXSegments({ onUseCampaign }: Props) {
  const {
    segments, isLoading, isError, error, refetch, createSegment, updateSegment, deleteSegment,
    // X101 — ciclo de vida: rascunho, publicação versionada, descarte e arquivo.
    saveSegmentDraft, publishSegment, discardSegmentDraft, archiveSegment, restoreSegment,
    libraryStats = null, libraryStatsLoading = false, libraryStatsError = null, refetchLibraryStats = () => {},
    // X114 — seleção/ações em massa. Defaults só para os mocks de tela que
    // injetam um hook mínimo: o hook real sempre devolve os seis.
    userId = null,
    selectedIds = [], toggleSelect = () => {}, selectAll = () => {}, clearSelection = () => {}, runBulkAction = async () => [], isBulkRunning = false,
    refreshEstimates = { mutate: (_: TalkXSegment[]) => {} },
  } = useTalkXSegments();
  // X048 — sinal do CRM 360 para os segmentos de origem CRM 360°. Só `false`
  // (o CRM não respondeu) mostra o aviso; checando ou sem sinal (`null`) não acusa.
  const serviceStatus = useTalkXServiceStatus({ crm: true });
  const crmUnavailable = serviceStatus.crm?.available === false;
  const [serviceStatusOpen, setServiceStatusOpen] = useState(false);
  const [bulkResult, setBulkResult] = useState<TalkXSegmentBulkResult[] | null>(null);
  const [bulkTag, setBulkTag] = useState('');
  // X115 — o recorte da biblioteca (busca, origem, status, proprietário e página) vive
  // no endereço: o link compartilhado abre a tela já recortada. O tamanho da página
  // é preferência do operador (localStorage, por usuário) e também pode vir no link.
  const [filters, setFilters] = useState<SegmentLibraryFilters>(
    () => parseSegmentLibraryFilters(window.location.search),
  );
  const [pageSize, setPageSize] = useState<number>(
    () => readSegmentLibraryPageSizeFromUrl(window.location.search) ?? readSegmentLibraryPageSize(userId),
  );
  // Link com `segporpagina` manda mais que a preferência guardada.
  const pageSizeFromUrl = useRef(readSegmentLibraryPageSizeFromUrl(window.location.search));
  const { search, origin: filterOrigin, status: filterStatus, owner: filterOwner } = filters;
  const [selected, setSelected] = useState<TalkXSegment | null>(null);
  const [deleting, setDeleting] = useState<TalkXSegment | null>(null);
  const [editing, setEditing] = useState<EditingSeed | null>(null);
  const [saving, setSaving] = useState(false);
  // X112 — alternância lista/grade da biblioteca de segmentos.
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  // Volta o foco para onde o usuário clicou ao fechar o painel. Vale para a linha
  // da tabela E para o cartão da grade (só um dos dois está em tela por vez), por
  // isso HTMLElement: com HTMLTableRowElement o cartão não podia registrar o ref e
  // o Esc na grade largava o foco no <body>.
  const selectedRowRef = useRef<HTMLElement | null>(null);
  // Ref de callback (e não o objeto direto) porque o mesmo alvo é um <tr> na lista
  // e uma <div> na grade — só um está em tela por vez.
  const bindSelectedRow = useCallback((el: HTMLElement | null) => { selectedRowRef.current = el; }, []);
  // TL-134: gaveta "Meus segmentos" (<xl) e guarda de edição suja do construtor
  // (o construtor registra a guarda via onGuardChange a cada render).
  const [sideListOpen, setSideListOpen] = useState(false);
  const builderGuardRef = useRef<((proceed: () => void) => void) | null>(null);
  // X111 — o construtor da tela 03 vive no endereço (?view=talkx&tab=segments&segment=<id>&mode=edit|new):
  // o link direto abre o segmento, o F5 mantém a tela e voltar/avançar do navegador fecham e reabrem.
  // `route` é o que o endereço pede; `editing` é a cópia que o usuário está editando na tela.
  const [route, setRoute] = useState<TalkXSegmentsRoute | null>(
    () => parseTalkXSegmentsRoute(window.location.search).route,
  );

  const routedSegment = useMemo(
    () => (route?.segmentId ? segments.find((s) => s.id === route.segmentId) ?? null : null),
    [route, segments],
  );

  // O que o endereço pede para o construtor. Enquanto o segmento do endereço não
  // chegou da consulta não há cópia para abrir (a tela mostra o esqueleto abaixo).
  const routedSeed = useMemo<EditingSeed | null>(() => {
    if (!route) return null;
    if (route.mode === 'new') return { id: null, name: '', description: '', rules: emptyRules() };
    return routedSegment
      ? { id: routedSegment.id, name: routedSegment.name, description: routedSegment.description ?? '', rules: routedSegment.rules }
      : null;
  }, [route, routedSegment]);

  // A cópia local ganha do endereço: é ela que tem o que o usuário acabou de digitar.
  const activeEditing = editing ?? routedSeed;

  const selectedSegment = useMemo(() => {
    const cached = segments.find((s) => s.id === selected?.id);
    if (!cached || !selected) return selected ?? null;
    const cachedTs = cached.updated_at ?? '';
    const selectedTs = selected.updated_at ?? '';
    return cachedTs >= selectedTs ? cached : selected;
  }, [segments, selected]);
  const closePanel = useCallback(() => {
    const row = selectedRowRef.current;
    setSelected(null);
    row?.focus();
  }, []);
  useEffect(() => {
    if (!selected || activeEditing) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) closePanel();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [selected, activeEditing, closePanel]);

  const syncFromBrowserHistory = useCallback(() => {
    const routed = parseTalkXSegmentsRoute(window.location.search);
    if (routed.needsNormalization) replaceTalkXSegmentsRoute(routed.route);
    // O histórico é a fonte de verdade do que está aberto; a cópia da tela anterior
    // não sobrevive à navegação.
    setEditing(null);
    setRoute(routed.route);
    // O recorte da biblioteca acompanha o endereço do histórico.
    setFilters(parseSegmentLibraryFilters(window.location.search));
  }, []);

  useEffect(() => {
    const initial = parseTalkXSegmentsRoute(window.location.search);
    if (initial.needsNormalization) replaceTalkXSegmentsRoute(initial.route);
    window.addEventListener('popstate', syncFromBrowserHistory);
    return () => window.removeEventListener('popstate', syncFromBrowserHistory);
  }, [syncFromBrowserHistory]);

  // Id que a lista não devolve (apagado, de outra conta ou digitado à mão): a tela
  // cai na biblioteca e o endereço perde o parâmetro, sem criar entrada no histórico.
  useEffect(() => {
    if (!route?.segmentId || isLoading || routedSegment) return;
    replaceTalkXSegmentsRoute(null);
    window.dispatchEvent(new PopStateEvent('popstate'));
    if (!isError) toast.error('Segmento não encontrado ou sem acesso.');
  }, [isError, isLoading, route, routedSegment]);

  // Opções de proprietário derivadas dos próprios segmentos que a consulta (com RLS)
  // devolveu: o filtro nunca oferece nem recorta nada além do que o usuário já lê.
  const ownerOptions = useMemo(() => {
    const owners = new Map<string, string>();
    segments.forEach((s) => { if (s.created_by && s.creator?.name) owners.set(s.created_by, s.creator.name); });
    return Array.from(owners.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [segments]);

  const filtered = useMemo(() => {
    let r = segments;
    if (filterOrigin !== 'all') r = r.filter((s) => s.origin === filterOrigin);
    if (filterStatus !== 'all') r = r.filter((s) => s.status === filterStatus);
    if (filterOwner === SEGMENT_LIBRARY_OWNER_NONE) r = r.filter((s) => !s.created_by);
    else if (filterOwner !== 'all') r = r.filter((s) => s.created_by === filterOwner);
    if (search.trim()) { const q = search.toLowerCase(); r = r.filter((s) => s.name.toLowerCase().includes(q) || (s.description ?? '').toLowerCase().includes(q)); }
    return r;
  }, [segments, filterOrigin, filterStatus, filterOwner, search]);

  // Página fora do intervalo (link antigo, filtro que encolheu a lista) cai na última existente.
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(filters.page, pageCount);
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  // O perfil pode chegar depois da primeira renderização: relê a preferência do usuário certo.
  useEffect(() => {
    if (pageSizeFromUrl.current === null) setPageSize(readSegmentLibraryPageSize(userId));
  }, [userId]);

  // Espelha o recorte no endereço sem criar entrada de histórico (filtrar não é navegar).
  // Enquanto a lista carrega `filtered` está vazio: não regrava a página pedida pelo link.
  useEffect(() => {
    syncSegmentLibraryUrl({ ...filters, page: isLoading ? filters.page : page }, pageSize);
  }, [filters, page, pageSize, isLoading]);
  // Ao sair da tela os parâmetros `seg*` saem do endereço (não vazam para outras abas).
  useEffect(() => clearSegmentLibraryUrl, []);

  // Mudar o recorte volta para a 1ª página; só `setPage` mexe na página.
  const setFilterValue = (campo: 'search' | 'origin' | 'status' | 'owner', value: string) => {
    setFilters((prev) => ({ ...prev, [campo]: value, page: 1 }));
  };
  const setSearch = (v: string) => setFilterValue('search', v);
  const setPage = (p: number) => setFilters((prev) => ({ ...prev, page: p }));
  // "Limpar filtros" também devolve o tamanho de página ao padrão e grava a escolha:
  // sem persistir, a preferência antiga voltaria na próxima visita.
  const clearFilters = () => {
    setFilters(DEFAULT_SEGMENT_LIBRARY_FILTERS);
    saveSegmentLibraryPageSize(userId, SEGMENT_LIBRARY_PAGE_SIZE_DEFAULT);
    setPageSize(SEGMENT_LIBRARY_PAGE_SIZE_DEFAULT);
  };
  const choosePageSize = (size: number) => {
    saveSegmentLibraryPageSize(userId, size);
    setPageSize(size);
    setPage(1);
  };

  /* X114 — seleção e ações em massa da biblioteca. O resultado vem POR SEGMENTO
     do hook (RPC guardada): a tela nunca resume o lote como um veredito único. */
  // Seleção fantasma: segmento apagado (em outra aba ou após bulk delete) some de `segments`
  // mas permanece em `selectedIds`, criando checkbox marcado sem item visível.
  // seenInListRef evita falso-positivo na carga inicial (antes do primeiro fetch, segments = []).
  const seenInListRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const listIds = new Set(segments.map((s) => s.id));
    segments.forEach((s) => seenInListRef.current.add(s.id));
    // O painel de detalhe lê `selected`, que é uma cópia da linha: se o segmento
    // saiu da lista (apagado aqui, em outra aba ou por ação em massa) o painel
    // continuava aberto mostrando dados que já não existem, com os botões Editar /
    // Usar em campanha apontando para um id morto.
    if (selected && seenInListRef.current.has(selected.id) && !listIds.has(selected.id)) setSelected(null);
    const ghosts = selectedIds.filter((id) => seenInListRef.current.has(id) && !listIds.has(id));
    if (ghosts.length === 0) return;
    const stillAlive = selectedIds.filter((id) => listIds.has(id));
    clearSelection();
    if (stillAlive.length > 0) selectAll(stillAlive);
  }, [segments]); // eslint-disable-line react-hooks/exhaustive-deps

  const pageIds = paged.map((s) => s.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const nameOfSegment = (id: string) => segments.find((s) => s.id === id)?.name ?? id;

  // "Selecionar todos" é o que está VISÍVEL (filtro + página), e mexe só nele:
  // o que já estava escolhido em outra página continua escolhido.
  const toggleAllOnPage = () => {
    if (allPageSelected) pageIds.forEach((id) => toggleSelect(id));
    else pageIds.filter((id) => !selectedIds.includes(id)).forEach((id) => toggleSelect(id));
  };

  const runBulk = async (action: TalkXSegmentBulkAction, tag?: string) => {
    if (isBulkRunning || selectedIds.length === 0) return;
    try {
      const results = await runBulkAction({ action, ids: selectedIds, tag });
      setBulkResult(results);
      // Só o que NÃO foi aplicado segue selecionado: item barrado pela guarda
      // fica à mão para conferir e refazer, sem reselecionar o lote inteiro.
      const falhos = results.filter((r) => !r.succeeded).map((r) => r.segment_id);
      clearSelection();
      if (falhos.length > 0) selectAll(falhos);
    } catch (e) {
      toast.error(`Não foi possível aplicar a ação: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  /** Nomes da biblioteca sem o próprio segmento em edição: base do aviso de nome repetido. */
  const existingNames = useMemo(
    () => segments.filter((s) => s.id !== activeEditing?.id).map((s) => s.name),
    [segments, activeEditing?.id],
  );

  const openBuilder = (target: EditingSeed, nextRoute: TalkXSegmentsRoute) => {
    setEditing(target);
    setRoute(nextRoute);
    pushTalkXSegmentsRoute(nextRoute);
  };
  const openNew = () => {
    setSelected(null);
    openBuilder({ id: null, name: '', description: '', rules: emptyRules() }, { segmentId: null, mode: 'new' });
  };
  const openEdit = (s: TalkXSegment) => {
    setSelected(s);
    openBuilder({ id: s.id, name: s.name, description: s.description ?? '', rules: s.rules }, { segmentId: s.id, mode: 'edit' });
  };
  // Fechar o construtor (cancelar ou publicar) devolve a tela e o endereço à biblioteca.
  const closeBuilder = useCallback(() => {
    builderGuardRef.current = null;
    setEditing(null);
    setRoute(null);
    replaceTalkXSegmentsRoute(null);
  }, []);

  // Esc enquanto o construtor está aberto e limpo (sem alterações não salvas) fecha o construtor.
  useEffect(() => {
    if (!activeEditing) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        const guard = builderGuardRef.current;
        if (guard) { guard(closeBuilder); } else { closeBuilder(); }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [activeEditing, closeBuilder]);

  /** Confere o rascunho antes de qualquer escrita; devolve `false` quando recusado. */
  const draftValido = (draft: SegmentBuilderContent) => {
    if (!draft.name.trim()) return false;
    // Uma condição em branco não pode ir para o banco: recusa com o número exato
    // do que falta em vez de deixar o botão sem efeito e sem aviso.
    const rulesError = validateSegmentRules(draft.rules);
    if (rulesError) {
      toast.error(rulesError);
      return false;
    }
    return true;
  };

  /**
   * X101 — salvar rascunho: grava `draft_rules` sem mexer nas regras publicadas.
   * Segmento novo nasce com status `draft` e não entra em campanha até ser publicado.
   */
  const saveDraft = async (draft: SegmentBuilderContent) => {
    if (saving) return;
    if (!draftValido(draft)) return;
    setSaving(true);
    try {
      const current = activeEditing?.id ? segments.find((s) => s.id === activeEditing.id) : null;
      const payload = await saveSegmentDraft.mutateAsync({
        id: current?.id ?? null,
        expectedRevision: current?.revision ?? null,
        draft: {
          name: draft.name,
          description: draft.description || null,
          rules: draft.rules,
        },
      });
      // O segmento novo só existe agora no banco: guardar o id no rascunho aberto
      // evita que o próximo "Salvar rascunho" crie uma segunda linha.
      if (!current) setEditing((prev) => (prev ? { ...prev, id: payload.id } : prev));
      const linha = segments.find((s) => s.id === payload.id);
      // `updated_at` novo: o rail escolhe entre a cópia em tela e a da lista pelo
      // carimbo, e o servidor acabou de gravar — sem isto o detalhe reabriria velho.
      if (linha) setSelected({
        ...linha,
        updated_at: new Date().toISOString(),
        revision: payload.revision,
        status: payload.status as TalkXSegment['status'],
        draft_saved_at: payload.draft_saved_at,
      });
      closeBuilder();
    } catch (e) {
      toast.error(`Erro ao salvar rascunho: ${e instanceof Error ? e.message : String(e)}`);
    } finally { setSaving(false); }
  };

  /**
   * X101 — publicar: a regra sai do rascunho para o ar numa transação, com revisão
   * nova, contagem de público pelo motor e uma versão no histórico. Sem mudança de
   * regra (só nome/descrição do cartão) não há o que publicar: atualiza o rótulo
   * direto, sem inventar revisão.
   */
  const save = async (draft: SegmentBuilderContent) => {
    if (saving) return;
    if (!draftValido(draft)) return;
    setSaving(true);
    try {
      const current = activeEditing?.id ? segments.find((s) => s.id === activeEditing.id) : null;
      const regraMudou = !current || JSON.stringify(current.rules ?? {}) !== JSON.stringify(draft.rules);
      if (current && !regraMudou) {
        // O rail de detalhe lê `selected`: guardar a linha devolvida pelo banco
        // evita mostrar — e reabrir no construtor — a cópia que estava em tela
        // antes de salvar.
        const saved = await updateSegment.mutateAsync({ id: current.id, name: draft.name, description: draft.description || null });
        setSelected(saved);
        closeBuilder();
        return;
      }
      const rascunho = await saveSegmentDraft.mutateAsync({
        id: current?.id ?? null,
        expectedRevision: current?.revision ?? null,
        draft: { name: draft.name, description: draft.description || null, rules: draft.rules },
      });
      await publishSegment.mutateAsync({
        id: rascunho.id,
        expectedRevision: rascunho.revision,
        note: current ? `Publicado pela biblioteca em ${new Date().toLocaleString('pt-BR')}` : 'Primeira publicação',
      });
      const linha = segments.find((s) => s.id === rascunho.id);
      if (linha) setSelected({
        ...linha,
        updated_at: new Date().toISOString(),
        revision: rascunho.revision + 1,
        name: draft.name,
        description: draft.description || null,
        rules: draft.rules,
        draft_saved_at: null,
      });
      closeBuilder();
    } catch (e) {
      // Erro real do banco (RLS, rede, guarda) precisa chegar ao usuário.
      toast.error(`Erro ao publicar segmento: ${e instanceof Error ? e.message : String(e)}`);
    } finally { setSaving(false); }
  };

  const toggleFav = async (s: TalkXSegment) => { await updateSegment.mutateAsync({ id: s.id, is_favorite: !s.is_favorite }); };

  // X101 — arquivar/restaurar/descartar rascunho: sempre pela RPC. A guarda de uso
  // roda no servidor e o erro volta traduzido com o nome da campanha que bloqueia.
  const fecharSeSelecionado = (id: string) => {
    if (selected?.id === id) setSelected(null);
  };
  const arquivarSegmento = (s: TalkXSegment) => {
    archiveSegment.mutate(s.id, { onSuccess: () => fecharSeSelecionado(s.id) });
  };
  const restaurarSegmento = (s: TalkXSegment) => {
    restoreSegment.mutate(s.id, { onSuccess: () => fecharSeSelecionado(s.id) });
  };
  const descartarRascunho = (s: TalkXSegment) => {
    discardSegmentDraft.mutate(s.id, { onSuccess: () => fecharSeSelecionado(s.id) });
  };

  /**
   * X110 — carregar uma revisão antiga como rascunho. Não publica: a regra antiga
   * só entra no ar quando o operador mandar publicar, e a revisão esperada é a de
   * hoje — quem publicou no meio faz isto voltar `stale_segment` em vez de sobrescrever.
   */
  const [restaurandoVersao, setRestaurandoVersao] = useState(false);
  const carregarVersao = async (alvo: TalkXSegment, version: TalkXSegmentVersion) => {
    if (restaurandoVersao) return;
    setRestaurandoVersao(true);
    try {
      await saveSegmentDraft.mutateAsync({
        id: alvo.id,
        expectedRevision: alvo.revision ?? null,
        draft: {
          name: alvo.name,
          description: alvo.description ?? null,
          rules: version.rules,
        },
      });
      toast.success(`Versão ${version.version_no} carregada como rascunho. Publique para aplicar.`);
    } catch (e) {
      toast.error(`Erro ao carregar a versão: ${e instanceof Error ? e.message : String(e)}`);
    } finally { setRestaurandoVersao(false); }
  };

  // TL-134: a lista lateral troca de segmento/novo passando pela guarda de edição
  // suja do construtor (diálogo quando há edição não salva; direto quando limpo).
  const guardedOpenNew = () => {
    setSideListOpen(false);
    if (activeEditing && builderGuardRef.current) builderGuardRef.current(() => openNew());
    else openNew();
  };
  const guardedOpenEdit = (t: TalkXSegment) => {
    setSideListOpen(false);
    if (activeEditing && builderGuardRef.current) builderGuardRef.current(() => openEdit(t));
    else openEdit(t);
  };
  // Estrela da lista: devolve a promessa para a lista desfazer se falhar (V55).
  const setFavorite = (t: TalkXSegment, next: boolean) =>
    updateSegment.mutateAsync({ id: t.id, is_favorite: next });
  const sideListProps = {
    segments,
    isLoading,
    isError,
    error,
    onRetry: () => { void refetch(); },
    activeId: activeEditing?.id ?? null,
    onSelect: guardedOpenEdit,
    onNew: guardedOpenNew,
    onEdit: guardedOpenEdit,
    onUseCampaign: (id: string) => onUseCampaign([id]),
    onToggleFavorite: setFavorite,
    onToggleStatus: (t: TalkXSegment, next: 'active' | 'inactive') => {
      updateSegment.mutate({ id: t.id, status: next });
    },
    onDelete: (t: TalkXSegment) => setDeleting(t),
  };
  // Excluir o segmento aberto no construtor fecha o construtor (volta à biblioteca).
  const confirmDeleteDialog = (
    <TalkXConfirmDialog
      open={!!deleting}
      onClose={() => setDeleting(null)}
      onConfirm={() => {
        if (!deleting) return;
        const wasEditing = activeEditing?.id != null && activeEditing.id === deleting.id;
        deleteSegment.mutate(deleting.id);
        setDeleting(null);
        if (selected?.id === deleting.id) setSelected(null);
        if (wasEditing) closeBuilder();
      }}
      icon={Trash2}
      iconColor="red"
      tone="danger"
      title="Excluir segmento"
      description="O segmento sai da biblioteca e deixa de aparecer nas campanhas que o usam como público. Essa ação não pode ser desfeita."
      entityName={deleting?.name}
      confirmLabel="Excluir segmento"
    />
  );

  if (activeEditing) {
    return (
      <div className="w-full min-w-0 space-y-4">
        {/* X111 — trilha da tela 03, no mesmo desenho do wizard: o construtor é uma tela interna do módulo. */}
        <nav aria-label="Trilha de navegação" className="flex items-center gap-1.5 text-2xs text-muted-foreground px-0.5">
          <span>Talk X</span>
          <span className="text-border">›</span>
          <span>Campanhas</span>
          <span className="text-border">›</span>
          <span className="text-foreground font-medium">Segmentos</span>
        </nav>
        {/* Tela 03 — cabeçalho (título, subtítulo, botão de atualização) */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-foreground">Segmentos</h1>
            <p className="text-sm text-foreground-secondary">Crie, gerencie e utilize segmentos inteligentes para suas campanhas no Talk X.</p>
          </div>
          <button
            type="button"
            onClick={() => { void refetch(); refreshEstimates.mutate(segments); }}
            className="h-9 px-3 rounded-lg border border-border/70 bg-input/40 inline-flex items-center gap-1.5 text-xs font-medium text-foreground-secondary hover:bg-muted/50 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Atualizar
          </button>
        </div>
        {/* Abas superiores da tela 03 (X111) */}
        <nav aria-label="Abas superiores de segmentos" className="flex gap-1 border-b border-border/50 pb-2">
          <button type="button" aria-current="page" className="h-8 px-3 rounded-lg text-xs font-semibold bg-primary/10 text-primary">Segmentos</button>
          <button type="button" disabled className="h-8 px-3 rounded-lg text-xs text-muted-foreground opacity-50 cursor-not-allowed">Regras Avançadas</button>
          <button type="button" disabled className="h-8 px-3 rounded-lg text-xs text-muted-foreground opacity-50 cursor-not-allowed">Audiências</button>
          <button type="button" disabled className="h-8 px-3 rounded-lg text-xs text-muted-foreground opacity-50 cursor-not-allowed">Modelos</button>
          <button type="button" disabled className="h-8 px-3 rounded-lg text-xs text-muted-foreground opacity-50 cursor-not-allowed">Insights com IA</button>
        </nav>
        {/* TL-134 (X099): SEM `key` de propósito — a troca de segmento repõe o
            rascunho pela ação `reset` do reducer, num `useEffect [initial]`. */}
        <TalkXSegmentBuilder
          initial={activeEditing}
          isNew={!activeEditing.id}
          saving={saving}
          existingNames={existingNames}
          onSave={(draft) => void save(draft)}
          onSaveDraft={(draft) => void saveDraft(draft)}
          onCancel={closeBuilder}
          onGuardChange={(g) => { builderGuardRef.current = g; }}
          audienceTabs={activeEditing.id ? (
            <SegmentAudienceTabs
              segment={segments.find((s) => s.id === activeEditing.id) ?? selectedSegment ?? {
                id: activeEditing.id, name: activeEditing.name, description: null, origin: 'zapp', status: 'active',
                is_favorite: false, rules: activeEditing.rules, estimated_count: 0, last_used_at: null, created_by: null,
                created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
              }}
              others={segments.filter((s) => s.id !== activeEditing.id)}
              onOpenContact={(contact) => openContactChat(contact.id)}
              activeTab={route?.subtab === 'overlap' ? 'overlap' : 'preview'}
              onTabChange={(next) => {
                const nextRoute = { ...(route ?? { segmentId: activeEditing.id, mode: 'edit' as const }), subtab: next === 'overlap' ? 'overlap' as const : null };
                setRoute(nextRoute);
                replaceTalkXSegmentsRoute(nextRoute);
              }}
            />
          ) : null}
          sideList={<SegmentSideList {...sideListProps} />}
          sideListButton={(
            <button
              type="button"
              onClick={() => setSideListOpen(true)}
              className="xl:hidden h-9 px-3 rounded-lg border border-border/70 bg-input/40 inline-flex items-center gap-1.5 text-xs font-medium text-foreground-secondary hover:bg-muted/50 shrink-0"
            >
              <Bookmark className="w-3.5 h-3.5" />Meus segmentos
            </button>
          )}
        />
        <SegmentSideList {...sideListProps} drawer open={sideListOpen} onOpenChange={setSideListOpen} />
        {confirmDeleteDialog}
      </div>
    );
  }

  if (route?.segmentId) {
    // O endereço pede um segmento que a consulta ainda não devolveu: esqueleto no
    // lugar da biblioteca, para o F5 do link direto não piscar a lista primeiro.
    return (
      <div className="min-h-full w-full min-w-0" role="status" aria-live="polite" aria-busy={isLoading} data-talkx-query="loading">
        <span className="sr-only">Carregando conteúdo…</span>
        <TalkXSkeletonRows rows={4} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-4 min-w-0">
      <div className="min-w-0 space-y-4">
        {/* X103/TL-135b — KPIs da biblioteca vem da RPC talkx_segment_library_stats
            (uso real no mês e conversão com base mínima); nada é somado aqui. */}
        <TalkXQueryBoundary
          query={{ isLoading: libraryStatsLoading, isError: !!libraryStatsError, error: libraryStatsError }}
          entity="as estatísticas da biblioteca"
          onRetry={() => refetchLibraryStats()}
          skeleton={<LibraryKpiSkeleton />}
          isEmpty={false}
          empty={null}
        >
          {libraryStats ? <LibraryKpis stats={libraryStats} /> : <LibraryKpiSkeleton />}
        </TalkXQueryBoundary>

        {/* X048 — aviso, não bloqueio: a lista vem das tabelas locais e continua
            utilizável; só os segmentos CRM 360° podem estar desatualizados. */}
        {crmUnavailable && (
          <div data-testid="talkx-segments-crm-unavailable">
            <TalkXCrmUnavailableState
              description="Segmentos de origem CRM 360° podem estar desatualizados até o CRM voltar."
              onViewStatus={() => setServiceStatusOpen(true)}
            />
            <ServiceStatusSheet open={serviceStatusOpen} onOpenChange={setServiceStatusOpen} status={serviceStatus} />
          </div>
        )}

        <FilterBarV2
          search={search} onSearch={setSearch} placeholder="Buscar segmentos…"
          filters={[
            { key: 'origin', label: 'Origem', allLabel: 'Todas as origens', options: [{ value: 'zapp', label: 'ZAPP' }, { value: 'crm360', label: 'CRM 360°' }, { value: 'custom', label: 'Personalizado' }] },
            { key: 'status', label: 'Status', allLabel: 'Todos os status', options: [{ value: 'active', label: 'Ativo' }, { value: 'inactive', label: 'Inativo' }, { value: 'draft', label: 'Rascunho' }] },
            // "Sem proprietário" cobre o segmento sem `created_by`: ele não entra na lista de
            // criadores e, sem a opção, não teria como ser recortado. O item "Todos" é o
            // sentinela `all` da barra ("sem recorte").
            { key: 'owner', label: 'Proprietário', allLabel: 'Todos', options: [...ownerOptions.map(([id, name]) => ({ value: id, label: name })), { value: SEGMENT_LIBRARY_OWNER_NONE, label: 'Sem proprietário' }] },
          ]}
          values={{ origin: filterOrigin, status: filterStatus, owner: filterOwner }}
          onFilter={(k, v) => {
            if (k === 'origin' || k === 'status' || k === 'owner') setFilterValue(k, v);
          }}
          hasActive={filterOrigin !== 'all' || filterStatus !== 'all' || filterOwner !== 'all' || search.trim() !== ''}
          onClear={clearFilters}
          rightSlot={(
            <>
              <div className="flex items-center gap-0.5 rounded-lg border border-border/70 bg-input/40 p-0.5">
                <button type="button" data-testid="segments-view-list" aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')} aria-label="Visualização em lista" className={cn('h-7 w-7 rounded-md inline-flex items-center justify-center', viewMode === 'list' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/50')}><LayoutList className="w-3.5 h-3.5" /></button>
                <button type="button" data-testid="segments-view-grid" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} aria-label="Visualização em grade" className={cn('h-7 w-7 rounded-md inline-flex items-center justify-center', viewMode === 'grid' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted/50')}><LayoutGrid className="w-3.5 h-3.5" /></button>
              </div>
              <PrimaryButton icon={Plus} onClick={openNew}>Novo segmento</PrimaryButton>
            </>
          )}
        />

        <TalkXBulkBar
          count={selectedIds.length}
          onClear={clearSelection}
          actions={
            <>
              <GhostButton size="sm" icon={Check} onClick={() => void runBulk('activate')}>Ativar</GhostButton>
              <GhostButton size="sm" icon={PowerOff} onClick={() => void runBulk('deactivate')}>Desativar</GhostButton>
              <GhostButton size="sm" icon={Archive} onClick={() => void runBulk('archive')}>Arquivar</GhostButton>
              <input
                type="text" value={bulkTag} onChange={(e) => setBulkTag(e.target.value)}
                aria-label="Tag para aplicar em massa" placeholder="tag…"
                className="h-8 w-28 rounded-lg border border-border/70 bg-input/40 px-2 text-xs text-foreground"
              />
              <GhostButton size="sm" icon={Tag} onClick={() => void runBulk('tag', bulkTag)}>Aplicar tag</GhostButton>
            </>
          }
        />

        {bulkResult && <BulkResultPanel results={bulkResult} nameOf={nameOfSegment} onClose={() => setBulkResult(null)} />}

        <section className="rounded-2xl bg-card border border-border/70 overflow-hidden">
          <TalkXQueryBoundary
            query={{ isLoading, isError, error }}
            entity="os segmentos"
            onRetry={() => refetch()}
            skeleton={<div className="p-4"><TalkXSkeletonRows rows={5} /></div>}
            isEmpty={segments.length === 0}
            empty={<div className="p-4"><TalkXEmptyState icon={Bookmark} title="Nenhum segmento salvo" description="Crie segmentos inteligentes para campanhas mais assertivas." actionLabel="Criar segmento" onAction={openNew} /></div>}
          >
           {filtered.length === 0 ? (<div className="p-4"><TalkXEmptyState icon={Search} title="Nenhum segmento encontrado" description="Ajuste os filtros ou tente outro termo." /></div>)
           : viewMode === 'grid' ? (
            <div data-testid="segments-grid" className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 p-4">
              {paged.map((s) => {
                const rulesFlat = (s.rules?.groups ?? []).flatMap((g) => g.rules);
                const originLabel = s.origin === 'crm360' ? 'CRM 360°' : s.origin === 'zapp' ? 'ZAPP' : 'Personalizado';
                const statusLabel = s.status === 'active' ? 'Ativo' : s.status === 'inactive' ? 'Inativo' : 'Rascunho';
                return (
                  <div key={s.id} data-testid="segment-card" role="button" tabIndex={0} ref={selected?.id === s.id ? bindSelectedRow : null} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); setSelected(s); } }} onClick={() => setSelected(s)} className={cn('bg-card border border-border/70 rounded-xl p-3 cursor-pointer hover:bg-muted/20 transition-colors space-y-2', selected?.id === s.id && 'ring-1 ring-primary')}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground line-clamp-2">{s.name}</p>
                      <button type="button" onClick={(e) => { e.stopPropagation(); void toggleFav(s); }} aria-label={s.is_favorite ? 'Remover favorito' : 'Favoritar'} className="shrink-0 text-muted-foreground hover:text-dash-amber">{s.is_favorite ? <Star className="w-4 h-4 text-dash-amber fill-dash-amber" /> : <StarOff className="w-4 h-4" />}</button>
                    </div>
                    <p className="text-2xs text-foreground-secondary line-clamp-2">{s.description || 'Sem descrição'}</p>
                    <div className="flex flex-wrap gap-1">
                      <Pill label={originLabel} tone={s.origin === 'crm360' ? 'violet' : 'info'} />
                      <Pill label={statusLabel} tone={s.status === 'active' ? 'success' : 'muted'} dot />
                      {s.draft_saved_at && !s.archived_at && <Pill label="Alterações não publicadas" tone="warning" />}
                      {s.archived_at && <Pill label="Arquivado" tone="muted" />}
                    </div>
                    <p className="text-xs text-foreground-secondary">{rulesFlat.length === 0 ? 'Toda a base' : `${rulesFlat.length} critério${rulesFlat.length === 1 ? '' : 's'}`}</p>
                    <p className="text-sm font-bold text-foreground">{s.estimated_count != null ? fmtInt(s.estimated_count) : '—'} <span className="text-2xs text-foreground-secondary font-normal">contatos</span></p>
                  </div>
                );
              })}
            </div>
           ) : (
            <div data-testid="segments-list" className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse">
                <thead className="bg-muted/20 border-b border-border/60"><tr>
                  <Th className="w-10"><input type="checkbox" checked={allPageSelected} onChange={toggleAllOnPage} aria-label="Selecionar todos os segmentos da página" className="w-3.5 h-3.5 accent-primary cursor-pointer" /></Th>
                  <Th className="w-8">⭐</Th><Th>Segmento</Th><Th>Origem</Th><Th>Critérios</Th><Th>Público estimado</Th><Th>Último uso</Th><Th>Público relativo</Th><Th className="text-right">Ações</Th>
                </tr></thead>
                <tbody>
                  {paged.map((s) => (
                    <tr key={s.id} data-testid="segment-card" ref={selected?.id === s.id ? bindSelectedRow : null} tabIndex={0} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); setSelected(s); } }} className={cn('border-b border-border/40 hover:bg-muted/20 cursor-pointer transition-colors', selected?.id === s.id && 'bg-primary/5')} onClick={() => setSelected(s)}>
                      <Td><div onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={selectedIds.includes(s.id)} onChange={() => toggleSelect(s.id)} aria-label={`Selecionar ${s.name}`} className="w-3.5 h-3.5 accent-primary cursor-pointer" /></div></Td>
                      <Td><button type="button" onClick={(e) => { e.stopPropagation(); void toggleFav(s); }} aria-label={s.is_favorite ? 'Remover favorito' : 'Favoritar'} className="text-muted-foreground hover:text-dash-amber">{s.is_favorite ? <Star className="w-4 h-4 text-dash-amber fill-dash-amber" /> : <StarOff className="w-4 h-4" />}</button></Td>
                      <Td>
                        <p className="text-sm font-semibold text-foreground">{s.name}</p>
                        <p className="text-2xs text-foreground-secondary truncate max-w-[220px]">{s.description || 'Sem descrição'}</p>
                        {/* X101 — o rascunho pendente avisa aqui e não em coluna nova:
                            a tabela já tem 8 colunas e a informação é secundária. */}
                        <div className="flex flex-wrap gap-1 mt-1">
                          {s.draft_saved_at && !s.archived_at && <Pill label="Alterações não publicadas" tone="warning" />}
                          {s.archived_at && <Pill label="Arquivado" tone="muted" />}
                        </div>
                      </Td>
                      <Td><Pill label={s.origin === 'crm360' ? 'CRM 360°' : s.origin === 'zapp' ? 'ZAPP' : 'Personalizado'} tone={s.origin === 'crm360' ? 'violet' : 'info'} /></Td>
                      <Td>
                        <div className="flex flex-wrap gap-1 max-w-[280px]">
                          {(s.rules?.groups ?? []).flatMap((g) => g.rules).slice(0, 3).map((r, i) => {
                            const field = RULE_FIELDS.find((f) => f.value === r.field)?.label ?? r.field;
                            return <span key={i} className="text-3xs px-1.5 py-0.5 rounded bg-primary/10 text-[hsl(var(--primary-text))] border border-primary/20">{field}</span>;
                          })}
                          {(s.rules?.groups ?? []).flatMap((g) => g.rules).length > 3 && <span className="text-3xs text-muted-foreground">+{(s.rules?.groups ?? []).flatMap((g) => g.rules).length - 3}</span>}
                          {(s.rules?.groups ?? []).flatMap((g) => g.rules).length === 0 && <span className="text-2xs text-muted-foreground italic">Toda a base</span>}
                        </div>
                      </Td>
                      <Td><span className="text-sm font-bold text-foreground">{s.estimated_count != null ? fmtInt(s.estimated_count) : '—'}</span><span className="text-2xs text-foreground-secondary ml-1">contatos</span></Td>
                      <Td><span className="text-xs text-foreground-secondary">{s.last_used_at ? fmtAgo(s.last_used_at) : 'Nunca'}</span></Td>
                      <Td><ProgressBar value={Math.min(100, ((s.estimated_count ?? 0) / Math.max(...segments.map((x) => x.estimated_count ?? 0), 1)) * 100)} tone="info" height={6} className="w-[80px]" label={`Tamanho estimado do segmento ${s.name ?? s.id}`} /></Td>
                      <Td className="text-right">
                        <div onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button type="button" className="h-8 w-8 rounded-lg border border-border/70 bg-input/40 inline-flex items-center justify-center hover:bg-muted/50" aria-label="Ações"><MoreVertical className="w-4 h-4" /></button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => { setSelected(s); }}><Users className="w-4 h-4 mr-2" />Ver detalhes</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => onUseCampaign([s.id])}><Zap className="w-4 h-4 mr-2" />Usar em campanha</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openEdit(s)}><Pencil className="w-4 h-4 mr-2" />Editar</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => toggleFav(s)}>{s.is_favorite ? <StarOff className="w-4 h-4 mr-2" /> : <Star className="w-4 h-4 mr-2" />}{s.is_favorite ? 'Remover favorito' : 'Favoritar'}</DropdownMenuItem>
                              {/* X101 — rascunho pendente: o operador precisa ver e poder descartar. */}
                              {s.draft_saved_at && !s.archived_at && (
                                <DropdownMenuItem onClick={() => descartarRascunho(s)}>
                                  <FileClock className="w-4 h-4 mr-2" />Descartar rascunho
                                </DropdownMenuItem>
                              )}
                              {s.archived_at
                                ? <DropdownMenuItem onClick={() => restaurarSegmento(s)}><RotateCcw className="w-4 h-4 mr-2" />Restaurar</DropdownMenuItem>
                                : <DropdownMenuItem onClick={() => arquivarSegmento(s)}><Archive className="w-4 h-4 mr-2" />Arquivar</DropdownMenuItem>}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-dash-red" onClick={() => setDeleting(s)}><Trash2 className="w-4 h-4 mr-2" />Excluir</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </TalkXQueryBoundary>
          {filtered.length > 0 && <div className="px-4 pb-4 pt-2 border-t border-border/50"><TalkXPagination page={page} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={choosePageSize} noun="segmentos" /></div>}
        </section>
      </div>

      {/* Detail rail */}
      <div className="space-y-4 min-w-0">
        {selected ? (
          <SegmentDetailRail s={selectedSegment!} others={segments.filter((x) => x.id !== selectedSegment!.id)} onEdit={() => openEdit(selectedSegment!)} onCampaign={() => onUseCampaign([selectedSegment!.id])} onClose={closePanel} onFavorite={() => updateSegment.mutateAsync({ id: selectedSegment!.id, is_favorite: !selectedSegment!.is_favorite })} onRestoreVersion={(v) => void carregarVersao(selectedSegment!, v)} restoringVersion={restaurandoVersao} />
        ) : (
          <RailCard icon={Bookmark} title="Selecione um segmento" subtitle="Clique em um segmento para ver os detalhes e ações disponíveis.">
            <p className="text-xs text-foreground-secondary">Os segmentos permitem direcionar suas campanhas para grupos específicos de contatos com base em regras de comportamento e dados do CRM.</p>
          </RailCard>
        )}
      </div>

      {confirmDeleteDialog}
    </div>
  );
}


/* ------------------------------------------------------------------ */
/* KPIs da biblioteca (X103)                                          */
/* ------------------------------------------------------------------ */

function LibraryKpiSkeleton() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => <KpiCardSkeleton key={i} />)}
    </div>
  );
}

const fmtDec = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Mini-barras de 8 meses: cada coluna é um mês da série da RPC. Mês sem retrato
 * gravado (`has_data` falso) fica FORA das barras em vez de virar zero — um zero
 * desenhado seria lido como "nenhum segmento naquele mês".
 */
function barsFromSeries(series: TalkXSegmentLibraryMonth[], key: 'total_segments' | 'active_segments'): number[] {
  return series.filter((m) => m.has_data).map((m) => m[key] ?? 0);
}

/** Variação relativa contra o mês anterior. Sem mês anterior (base zero) não há %. */
function variacaoMesAnterior(atual: number, anterior: number): KpiDelta {
  if (!Number.isFinite(anterior) || anterior <= 0) return null;
  return { pct: Math.round(((atual - anterior) / anterior) * 100), label: 'vs. mês anterior' };
}

function LibraryKpis({ stats }: { stats: TalkXSegmentLibraryStats }) {
  const conv = stats.conversion;
  // Abaixo da base mínima a RPC devolve has_data falso e value_pct nulo: a tela
  // mantém o card "Conversão média" e mostra o estado sem dados dentro dele,
  // nunca um percentual inventado.
  const conversaoDisponivel = conv.has_data && conv.value_pct !== null;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
      <DashboardKpiCard
        size="compact" index={0} label="Total de segmentos" tile="blue" icon={Database} barsColor="blue"
        value={fmtInt(stats.total_segments)} delta={null} bars={barsFromSeries(stats.series, 'total_segments')}
      />
      <DashboardKpiCard
        size="compact" index={1} label="Ativos este mês" tile="green" icon={Check} barsColor="green"
        value={fmtInt(stats.active_this_month)}
        delta={variacaoMesAnterior(stats.active_this_month, stats.active_previous_month)}
        bars={barsFromSeries(stats.series, 'active_segments')}
      />
      <DashboardKpiCard
        size="compact" index={2} label="CRM 360° conectados" tile="violet" icon={Shield} barsColor="violet" chart="none"
        value={fmtInt(stats.crm360_connected)}
        delta={variacaoMesAnterior(stats.crm360_connected, stats.crm360_previous_month)}
        bars={null}
      />
      {conversaoDisponivel ? (
        <DashboardKpiCard
          size="compact" index={3} label="Conversão média" tile="amber" icon={BarChart3} barsColor="amber" chart="none"
          value={`${fmtDec(conv.value_pct as number)}%`}
          delta={conv.delta_pp === null ? null : {
            text: `${conv.delta_pp >= 0 ? '+' : '-'}${fmtDec(Math.abs(conv.delta_pp))} p.p. vs. mês anterior`,
            tone: conv.delta_pp >= 0 ? 'success' : 'muted',
          }}
          bars={null}
        />
      ) : (
        <DashboardKpiCard
          size="compact" index={3} label="Conversão média" tile="amber" icon={BarChart3} barsColor="amber" chart="none"
          value="—"
          delta={null}
          bars={null}
          footer={(
            <p className="text-2xs leading-snug text-muted-foreground">
              <span className="font-semibold text-foreground-secondary">Sem dados ainda</span>{' '}
              A conversão média aparece com {fmtInt(conv.min_deliveries)} entregues ou mais no mês (neste mês: {fmtInt(conv.deliveries)}).
            </p>
          )}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* X114 — feedback do lote (itens aplicados × itens não aplicados)     */
/* ------------------------------------------------------------------ */

/**
 * Motivo do item não aplicado, lido do veredito do servidor. A guarda de uso
 * (P0001: segmento em campanha scheduled/sending/paused) é BLOQUEIO — o item é
 * "não aplicável", nunca sucesso; os demais códigos são falha de aplicação.
 */
function motivoFalha(r: TalkXSegmentBulkResult): string {
  const detalhe = r.error_message?.trim();
  return r.error_code === 'P0001'
    ? `Não aplicável — ${detalhe || 'bloqueado pela guarda de uso (segmento em campanha ativa).'}`
    : `Falhou — ${detalhe || 'o servidor não aplicou este item.'}`;
}

/**
 * Resumo do lote POR SEGMENTO: quantos entraram, quantos não, e o detalhamento
 * item a item do que ficou de fora. Só o que falhou aparece na lista — item
 * aplicado não é listado, e item bloqueado nunca conta como aplicado.
 */
function BulkResultPanel({ results, nameOf, onClose }: { results: TalkXSegmentBulkResult[]; nameOf: (id: string) => string; onClose: () => void }) {
  const aplicados = results.filter((r) => r.succeeded);
  const falhos = results.filter((r) => !r.succeeded);
  return (
    <section
      data-testid="talkx-bulk-resultado" role="status" aria-live="polite" aria-label="Resultado da ação em massa"
      className="rounded-xl border border-border/70 bg-card px-3.5 py-3 space-y-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-foreground">Resultado da ação em massa</span>
        <Pill label={`${aplicados.length} aplicado${aplicados.length === 1 ? '' : 's'}`} tone={aplicados.length > 0 ? 'success' : 'muted'} />
        {falhos.length > 0 && <Pill label={`${falhos.length} não aplicado${falhos.length === 1 ? '' : 's'}`} tone="danger" />}
        <button
          type="button" onClick={onClose} aria-label="Fechar resultado"
          className="ml-auto h-7 w-7 rounded-md border border-border/70 bg-input/40 inline-flex items-center justify-center hover:bg-muted/50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {falhos.length === 0 ? (
        <p className="text-2xs text-foreground-secondary">Todos os itens selecionados foram aplicados.</p>
      ) : (
        <div className="space-y-1">
          <p className="text-2xs text-foreground-secondary">Confira item a item o que não foi aplicado:</p>
          <ul className="space-y-1">
            {falhos.map((r) => (
              <li key={r.segment_id} data-testid="talkx-bulk-item-falho" className="flex items-start gap-2 text-xs">
                <AlertTriangle className="w-3.5 h-3.5 text-dash-amber mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="font-medium text-foreground">{nameOf(r.segment_id)}</span>
                  <span className="text-foreground-secondary"> · {motivoFalha(r)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function describeRule(rule: SegmentRule): string {
  const fieldDef = RULE_FIELDS.find((f) => f.value === rule.field);
  const fieldLabel = fieldDef?.label ?? rule.field;
  if (rule.op === 'in_last_days') return `${fieldLabel} nos últimos ${rule.value} dias`;
  if (rule.op === 'not_in_last_days') return `${fieldLabel} há mais de ${rule.value} dias`;
  if (rule.op === 'is_set') return `${fieldLabel} está preenchido`;
  if (rule.op === 'is_empty') return `${fieldLabel} está vazio`;
  const kindOps = RULE_OPS[fieldDef?.kind ?? 'text'] ?? [];
  const opLabel = kindOps.find((o) => o.value === rule.op)?.label ?? rule.op;
  return `${fieldLabel} ${opLabel} ${rule.value}`;
}

function SegmentDetailRail({ s, others, onEdit, onCampaign, onClose, onFavorite, onRestoreVersion, restoringVersion }: {
  s: TalkXSegment; others: TalkXSegment[]; onEdit: () => void; onCampaign: () => void; onClose: () => void;
  onFavorite: () => void; onRestoreVersion: (version: TalkXSegmentVersion) => void; restoringVersion?: boolean;
}) {
  const { data: est, refetch: refetchEst, isFetching: estFetching } = useAudienceEstimate(s.rules, true);
  // X108 — números do servidor: a contagem de agora vem da RPC (est) e a variação da
  // série diária gravada pela rotina (X103). Sem série, cai na última contagem publicada.
  const { data: tendencia } = useSegmentCountTrend(s.id);
  const contagemAgora = est?.count != null ? fmtInt(est.count) : s.estimated_count != null ? fmtInt(s.estimated_count) : '—';
  const deltaResumo = tendencia?.delta != null && tendencia.delta !== 0
    ? ` (${tendencia.delta > 0 ? '+' : '−'}${fmtInt(Math.abs(tendencia.delta))} em ${tendencia.windowDays} dias)`
    : '';
  const rulesFlat = (s.rules?.groups ?? []).flatMap((g) => g.rules);
  const originLabel = s.origin === 'crm360' ? 'Dados do CRM 360°, sincronizado' : s.origin === 'zapp' ? 'Dados do ZAPP, em tempo real' : 'Personalizado';
  return (
    <section className="bg-card border border-border/70 rounded-xl flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-3 pt-3 pb-2 border-b border-border/50">
        <h2 className="text-sm font-semibold text-foreground">Detalhes do segmento</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="h-7 w-7 rounded-md border border-border/70 bg-input/40 flex items-center justify-center hover:bg-muted/50"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-3 flex flex-col gap-2 overflow-y-auto">
        <div>
          <p className="text-sm font-medium text-foreground">{s.name}</p>
          {s.description && <p className="text-xs text-foreground-secondary">{s.description}</p>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Pill label={s.status === 'active' ? 'Ativo' : s.status === 'inactive' ? 'Inativo' : 'Rascunho'} tone={s.status === 'active' ? 'success' : 'muted'} dot />
          {s.is_favorite && <Pill label="⭐ Favorito" tone="warning" />}
          {/* X101 — sem este aviso o operador edita, vê o número velho no cartão e
              não sabe que a regra nova está gravada esperando publicação. */}
          {s.draft_saved_at && !s.archived_at && <Pill label="Alterações não publicadas" tone="warning" />}
          {s.archived_at && <Pill label="Arquivado" tone="muted" />}
        </div>
        {rulesFlat.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-foreground mb-1">Principais critérios</p>
            {rulesFlat.slice(0, 5).map((r) => (
              <p key={r.id} className="text-xs text-foreground-secondary py-0.5">{describeRule(r)}</p>
            ))}
            {/* Acima de 5 o painel cortava em silêncio: o usuário não tinha como
                saber que o segmento filtra por mais coisas do que ele está lendo. */}
            {rulesFlat.length > 5 && (
              <p className="text-2xs text-muted-foreground py-0.5">+{rulesFlat.length - 5} critério{rulesFlat.length - 5 === 1 ? '' : 's'} — abra em Editar segmento</p>
            )}
          </div>
        )}
        {/* X108 — o resumo do segmento era só o número de agora: sem a variação não
            havia como saber se o público cresce ou murcha antes de usar em campanha. */}
        <MetaRow label="Público estimado" value={<span className="font-bold text-sm">{contagemAgora} contatos{deltaResumo}</span>} />
        <MetaRow label="Origem" value={originLabel} />
        <MetaRow label="Criado em" value={s.created_at ? fmtDateTime(s.created_at) : '—'} />
        {/* X101 — revisão publicada e quando: é a prova de qual regra está no ar. */}
        {typeof s.revision === 'number' && s.revision > 0 && (
          <MetaRow label="Revisão publicada" value={<span>v{s.revision}{s.published_at ? ` · ${fmtDateTime(s.published_at)}` : ''}</span>} />
        )}
        {s.draft_saved_at && <MetaRow label="Rascunho salvo" value={fmtDateTime(s.draft_saved_at)} />}
        <MetaRow label="Último uso" value={s.last_used_at ? fmtDateTime(s.last_used_at) : 'Nunca'} />
        {/* A amostra já vinha do hook (useAudienceEstimate) e era mostrada no
            construtor e no wizard, mas nunca aqui: conferir quem cai no segmento
            exigia abrir o construtor. */}
        {est?.sample && est.sample.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-foreground mb-1">Amostra de contatos (5)</p>
            {est.sample.map((c) => (
              <div key={c.id} className="flex items-center gap-2 py-1">
                <InitialsAvatar name={c.name || '?'} size={24} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{c.name}</p>
                  <p className="text-2xs text-foreground-secondary truncate">{c.phone}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        {/* X109 — público paginado e sobreposição com os outros segmentos.
            O clique no contato abre a conversa no inbox (mesmo caminho do CRM). */}
        <SegmentAudienceTabs
          segment={s}
          others={others}
          onOpenContact={(contact) => openContactChat(contact.id)}
        />
        {/* X157 — tags mais usadas por quem já recebeu campanha deste segmento.
            A RPC `talkx_segment_tags` existia sem nenhuma tela lendo (C-11). */}
        <SegmentTagsBlock segmentId={s.id} />
        {/* X103/X108 — dia a dia do tamanho do público (rotina diária grava; aqui só lê). */}
        <SegmentCountTrendBlock segmentId={s.id} />
        {/* X110 — o histórico era gravado desde a X101 e não tinha leitor. */}
        <SegmentVersionsBlock segmentId={s.id} currentRevision={s.revision ?? null} onRestore={onRestoreVersion} restoring={restoringVersion} />
        <div className="flex flex-col gap-2 mt-1">
          <PrimaryButton icon={Zap} onClick={onCampaign} disabled={s.status !== 'active'} className="w-full justify-center">Usar em campanha</PrimaryButton>
          {s.status !== 'active' && <p className="text-xs text-destructive text-center">Segmento inativo: não pode ser usado em campanha.</p>}
          <GhostButton icon={Pencil} onClick={onEdit} className="w-full justify-center">Editar segmento</GhostButton>
          {/* Sem disabled/spinner o botão aceitava clique duplo e não dava sinal
              nenhum de que estava contando. O isFetching é do mesmo hook já usado
              no construtor (TalkXSegmentBuilder) e no wizard. */}
          <GhostButton icon={RefreshCw} onClick={() => refetchEst()} disabled={estFetching} className={cn('w-full justify-center', estFetching && 'opacity-60 [&_svg]:motion-safe:animate-spin')}>{estFetching ? 'Recontando…' : 'Recontar público'}</GhostButton>
          <GhostButton icon={s.is_favorite ? StarOff : Star} onClick={onFavorite} className="w-full justify-center">{s.is_favorite ? 'Desfavoritar' : 'Favoritar'}</GhostButton>
        </div>
      </div>
    </section>
  );
}
