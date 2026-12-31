import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Send, Search, Loader2, ListChecks, ChevronDown, Wand2, TriangleAlert } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ModuleHeader, StatusPill, fmtInt, fmtDateTime } from '@/components/talkx/talkxShared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TalkXMessageEditor } from '@/components/talkx/TalkXMessageEditor';
import { interpretarFrase } from '@/lib/multiplix-frase';
import type { MultiplixFraseResultado } from '@/lib/multiplix-frase';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { useDebouncedCallback } from '@/lib/debounce';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription,
  AlertDialogFooter, AlertDialogAction, AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import {
  useMultiplixRamos, useMultiplixUfs, useMultiplixSearch, useMultiplixCount, MultiplixOverLimitError,
  type MultiplixSearchFilters, type MultiplixAudienceRow,
} from '@/hooks/integrations/useMultiplixAudience';
import { useMultiplixDispatchesList, useCreateMultiplixDispatch, fetchMultiplixDispatchesPage, confirmCreatedDraft, type MultiplixDispatch } from '@/hooks/integrations/useMultiplixDispatches';
import { updateMultiplixDraft, upsertMultiplixTextBlock } from '@/hooks/integrations/useMultiplixReview';
import { useMultiplixDraftAutosave } from '@/hooks/integrations/useMultiplixDraftAutosave';
import { useMultiplixPressao, acionadasNaJanela, descreverPressao } from '@/hooks/integrations/useMultiplixPressao';
import { MultiplixMonitor } from './MultiplixMonitor';
import { MultiplixReviewPanel } from './MultiplixReviewPanel';
import { MultiplixConnectionPicker } from './MultiplixConnectionPicker';
import { useMultiplixSendConnections } from '@/hooks/integrations/useMultiplixSendConnections';
import { MultiplixSavedAudiences } from './MultiplixSavedAudiences';
import { MultiplixVoicesPanel } from './MultiplixVoicesPanel';

const DISPATCH_STATUS: Record<string, { label: string; tone: 'success' | 'danger' | 'warning' | 'info' | 'violet' | 'muted' }> = {
  draft: { label: 'Rascunho', tone: 'muted' },
  scheduled: { label: 'Agendado', tone: 'violet' },
  sending: { label: 'Enviando', tone: 'info' },
  paused: { label: 'Pausado', tone: 'warning' },
  completed: { label: 'Concluído', tone: 'success' },
  completed_with_failures: { label: 'Concluído com falhas', tone: 'warning' },
  failed: { label: 'Falhou', tone: 'danger' },
  cancelled: { label: 'Cancelado', tone: 'danger' },
};

type RoleValue = 'cliente' | 'fornecedor' | 'transportadora';

const ROLE_LABELS: Record<RoleValue, string> = {
  cliente: 'Cliente', fornecedor: 'Fornecedor', transportadora: 'Transportadora',
};

// E017: `multiplix_list_ramos` já devolve "Não informado" (COALESCE do ramo
// vazio) e a busca aceita `p_ramo = 'Não informado'`. A opção é garantida aqui
// porque a listagem é carregada uma vez e pode não trazer nenhuma empresa sem
// ramo no momento do carregamento — sem isto o filtro perderia a linha.
const RAMO_NAO_INFORMADO = 'Não informado';

/** Busca de texto do combobox sem acento e sem caixa: "credito" acha "Crédito". */
function normalizaFiltro(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const DESTINO_LABELS: Record<string, string> = {
  contato_pessoa: 'Contato', telefone_empresa: 'Empresa · sem pessoa cadastrada', sem_destino: 'Sem destino',
};

const PLACEHOLDER_CHIPS = [
  { token: '{{empresa}}', label: 'Empresa', acao: 'inserir a empresa' },
  { token: '{{saudacao}}', label: 'Saudação', acao: 'inserir a saudação' },
];

/**
 * F76 — variáveis que o envio resolve sem depender do snapshot do disparo: os
 * chips acima e as datas do `personalize` do kernel (`_shared/multiplix-content.ts`).
 * Só alimenta o AVISO de variável desconhecida no editor; não bloqueia o envio,
 * porque `variables_snapshot` pode trazer outras chaves válidas.
 */
const MULTIPLIX_KNOWN_VARIABLES = ['{{empresa}}', '{{saudacao}}', '{{data}}', '{{data_atual}}'] as const;

/**
 * F76 — teto da mensagem do Multiplix = o que o backend do Multiplix aceita:
 * `message_template` `.max(65_536)` em `supabase/functions/multiplix-dispatch/index.ts`,
 * `length(p_template) > 65536` na RPC `multiplix_create_draft` e
 * `MAX_TEXT_CHARS = 65_536` em `supabase/functions/_shared/messaging/evolution-go.ts`.
 * Não é o 4096 do Talk X (`MESSAGE_LIMIT` em `talkx/useCampaignEditor.ts`).
 */
const MULTIPLIX_MESSAGE_MAX_CHARS = 65_536;

const PAGE_SIZE = 50;
// Maior pagina que o servidor aceita: `SearchParamsSchema.page_size` em
// supabase/functions/multiplix-audience/index.ts e `.max(200)`.
const SERVER_PAGE_MAX = 200;
// Teto de POLITICA do servidor (`RESOLVE_POLICY_MAX_IDS` no mesmo arquivo):
// acima disso a edge responde `multiplix_over_policy_limit{count,limit}` —
// nomeado, nunca truncado em silencio (`RESOLVE_REQUEST_MAX_IDS = 20.000` e so
// a guarda de transporte do Zod). O 500 que morava aqui era um teto do FRONT
// que o backend ja tinha derrubado (F47): a selecao era cortada em silencio
// sem que o servidor recusasse nada.
const POLICY_MAX_IDS = 10_000;
// Paginas necessarias para materializar o teto de politica no maior tamanho de
// pagina aceito — limite duro do laco de "Selecionar todos".
const SELECT_ALL_MAX_PAGES = Math.ceil(POLICY_MAX_IDS / SERVER_PAGE_MAX);
// Teto de opcoes do "Visualizar como" (regiao 03): a selecao pode ter ate
// POLICY_MAX_IDS empresas, mas um <select> com milhares de SelectItem trava o
// Radix (Collection) e nao serve pra nada (ninguem rola 10.000 opcoes) — a
// previa e amostra, nao lista de destino.
const PREVIEW_OPTIONS_MAX = 200;
// Altura estimada da linha do publico (celula de 2 linhas + padding). O
// virtualizador mede a linha montada (`measureElement`) e corrige o resto;
// isto so evita salto no primeiro render.
const AUDIENCE_ROW_ESTIMATE = 56;

/** Etiqueta numerada de uma das três regiões simultâneas (01/02/03). */
function StepLabel({ step, label }: { step: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid h-5 w-5 place-items-center rounded-md border border-border text-3xs font-bold text-muted-foreground">
        {step}
      </span>
      <span className="text-2xs font-bold uppercase tracking-widest text-muted-foreground">{label}</span>
    </div>
  );
}

export default function MultiplixView() {
  const { data: ramos, isLoading: loadingRamos } = useMultiplixRamos();
  const { data: ufs, isLoading: loadingUfs } = useMultiplixUfs();
  const search = useMultiplixSearch();
  const count = useMultiplixCount();
  const createDispatch = useCreateMultiplixDispatch();

  // E127: papéis não são exclusivos (há empresas cliente E fornecedor) — o
  // filtro manda TODOS os marcados e a RPC casa por OU (`p_roles`).
  const [roles, setRoles] = useState<RoleValue[]>([]);
  const [ramo, setRamo] = useState('');
  const [ramoOpen, setRamoOpen] = useState(false);
  const [ramoBusca, setRamoBusca] = useState('');
  const [uf, setUf] = useState('');
  const [term, setTerm] = useState('');
  // EVO-1: a frase digitada e o que o parser entendeu dela (nulo = nada interpretado).
  const [frase, setFrase] = useState('');
  const [fraseLida, setFraseLida] = useState<MultiplixFraseResultado | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // F75: empresas EXCLUÍDAS do disparo. Exclusão vence inclusão (mesma regra do
  // `applyExclusions` da edge): "selecionar todos", público aplicado e o envio
  // nunca trazem de volta uma empresa excluída.
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  // F60: conexão de envio escolhida; `null` = automática (comportamento anterior).
  const [whatsappConnectionId, setWhatsappConnectionId] = useState<string | null>(null);
  // F60/F76: `max_chars` declarado da conexão escolhida vira o teto do compositor.
  const { data: sendConnectionsData } = useMultiplixSendConnections();
  const sendConnections = sendConnectionsData ?? [];
  // F72: a composição vive na região 02 da própria tela (antes, só dentro do
  // MultiplixComposerDialog, que o Radix não montava fechado).
  const [name, setName] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('');
  const [previewCompanyId, setPreviewCompanyId] = useState('');
  const [confirmStartOpen, setConfirmStartOpen] = useState(false);
  const [overLimit, setOverLimit] = useState<{ count: number; limit: number | null; startNow: boolean } | null>(null);
  const [monitorId, setMonitorId] = useState<string | null>(null);
  // F79: o rascunho SALVO desta composição. Enquanto ele existe, a região 03
  // mostra aptidão/revisão/prévia reais e "Salvar rascunho" atualiza o MESMO
  // disparo (nunca cria outro). `draftBlockId` é o bloco de texto devolvido pela
  // prévia/upsert — é ele que recebe o texto editado, pois o ENVIO materializa
  // de `multiplix_blocks` e não do campo de texto da tabela.
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftBlockId, setDraftBlockId] = useState<string | null>(null);
  const [rows, setRows] = useState<MultiplixAudienceRow[]>([]);
  const [page, setPage] = useState(0);
  const [submittedFilters, setSubmittedFilters] = useState<MultiplixSearchFilters>({});
  // P2 fix (Codex, review da PR #958): 'search' e uma mutation COMPARTILHADA
  // entre a busca inicial e o loadMore -- isSuccess vira false a cada
  // 'loadMore' em andamento, escondendo a tabela (e as linhas ja carregadas)
  // ate a proxima resposta. 'hasSearched' so liga na primeira busca e nunca
  // desliga, entao a tabela nao pisca/some durante paginacao nem fica
  // escondida se uma pagina seguinte falhar.
  const [hasSearched, setHasSearched] = useState(false);
  // P2 fix (Codex, review da PR #958): quando 'count' falha (RPC
  // independente), count.data fica undefined para sempre e o botao
  // "Carregar mais" nunca aparecia de novo, mesmo com mais paginas
  // disponiveis. Uma pagina cheia (== PAGE_SIZE) e evidencia de que pode
  // haver mais -- usada como fallback so quando count.data e desconhecido.
  // P2 fix v2 (Codex, 3a review da PR #958): tambem serve como guarda
  // primario -- pagina curta (empresa removida apos snapshot do count) deve
  // esconder o botao mesmo quando count.data > rows.length. Condicao:
  // lastPageFull && (count.data === undefined || rows.length < count.data).
  const [lastPageFull, setLastPageFull] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const searchVersionRef = useRef(0);
  const submittedFiltersRef = useRef<MultiplixSearchFilters>({});
  const dispatches = useMultiplixDispatchesList();
  // F79: o rascunho salvo invalida a revisão do servidor. Um contador na
  // `queryKey` força o recálculo sem exigir `QueryClientProvider` — os testes
  // antigos desta tela montam o componente sem provider e não podem quebrar.
  const [reviewVersion, setReviewVersion] = useState(0);
  // F78: autosave do rascunho já salvo. Sem isto, fechar a aba no meio da
  // edição perdia o texto: o único caminho de gravação era o botão
  // "Atualizar rascunho". `autosaveAssinaturaRef` guarda o que JÁ está no
  // servidor para não regravar o mesmo conteúdo (nem no primeiro render depois
  // de salvar, nem quando só o foco muda).
  const [autosaveEstado, setAutosaveEstado] = useState<'ocioso' | 'salvando' | 'salvo' | 'erro'>('ocioso');
  const [autosaveEm, setAutosaveEm] = useState<Date | null>(null);
  const autosaveAssinaturaRef = useRef<string | null>(null);
  const autosaveTextoRef = useRef<string>('');
  const autosaveRodandoRef = useRef(false);
  const enviandoRef = useRef(false);
  const selectableRows = rows.slice(0, POLICY_MAX_IDS);
  // F75: linhas excluídas não entram no "selecionar todas as visíveis".
  const includableRows = selectableRows.filter((r) => !excluded.has(r.company_id));
  const allVisibleSelected = includableRows.length > 0 && includableRows.every((r) => selected.has(r.company_id));

  // F74: a tabela de publico pode passar de 5.000 linhas (o total vem do
  // servidor em `count`); sem virtualizacao cada linha vira um <tr> no DOM e a
  // rolagem trava. Mesmo padrao de @tanstack/react-virtual ja usado em
  // TalkXContactSelector/VirtualizedRealtimeList.
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const getScrollElement = useCallback(() => tableScrollRef.current, []);
  const estimateAudienceRow = useCallback(() => AUDIENCE_ROW_ESTIMATE, []);
  // Ref em vez de dependencia: mantem `getItemKey` estavel quando a busca troca
  // a lista inteira (mesmo padrao de TalkXContactSelector).
  const rowsRef = useRef<MultiplixAudienceRow[]>(rows);
  rowsRef.current = rows;
  const getAudienceItemKey = useCallback(
    (index: number) => rowsRef.current[index]?.company_id ?? index,
    [],
  );
  // TanStack Virtual devolve funcoes nao memoizaveis pelo React Compiler —
  // mesma limitacao ja aceita nos outros usos deste hook no repo.
  // eslint-disable-next-line react-hooks/incompatible-library
  const audienceVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement,
    estimateSize: estimateAudienceRow,
    overscan: 12,
    getItemKey: getAudienceItemKey,
  });
  const virtualRows = audienceVirtualizer.getVirtualItems();
  const lastVirtualRow = virtualRows[virtualRows.length - 1];
  const paddingTop = virtualRows[0]?.start ?? 0;
  const paddingBottom = lastVirtualRow ? audienceVirtualizer.getTotalSize() - lastVirtualRow.end : 0;

  // TL-043/F81 — o histórico é lido UMA página por vez: `recentRows` é a página
  // 0 (refeita pelo polling do hook) e `olderRows` são as páginas que o
  // operador pediu. O `total` EXATO do servidor (`meta.total` do
  // `dispatch.list`) é o que torna o caso parcial visível ("50 de 137") — antes
  // a página era jogada na tela como se fosse o histórico inteiro, sem rótulo e
  // sem caminho para os disparos mais antigos (o único jeito de abrir o monitor
  // é clicar numa linha desta lista).
  const recentRows = useMemo(() => dispatches.data?.rows ?? [], [dispatches.data]);
  const historyTotal = dispatches.data?.total ?? null;
  const [olderRows, setOlderRows] = useState<MultiplixDispatch[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const historyRows = useMemo(() => {
    // Um disparo criado depois da primeira página empurra o offset: o mesmo id
    // pode voltar na página 0 E numa página antiga. A página 0 (`recentRows`,
    // refeita pelo polling do hook a cada 10 s) é SEMPRE a mais nova, então ela
    // VENCE: por isso ela é iterada PRIMEIRO e só a primeira escrita fica
    // (`if (!has)` — o `Map` mantém a posição da primeira inserção, então a
    // ordem "mais novo primeiro" é preservada e a página antiga nunca
    // sobrescreve a versão nova).
    const byId = new Map<string, MultiplixDispatch>();
    for (const d of [...recentRows, ...olderRows]) if (!byId.has(d.id)) byId.set(d.id, d);
    return [...byId.values()];
  }, [recentRows, olderRows]);
  const hasMoreHistory = historyTotal !== null && historyRows.length < historyTotal;
  // F81 — filtros do histórico. Recortam as linhas JÁ carregadas (a lista é
  // paginada no servidor), então o rodapé diz isso e "Carregar mais antigos"
  // continua valendo para trazer mais disparos ao recorte.
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState('all');
  const historyFiltrados = useMemo(() => {
    const termo = historySearch.trim().toLowerCase();
    return historyRows.filter((d) => {
      if (historyStatus !== 'all' && d.status !== historyStatus) return false;
      if (!termo) return true;
      return d.name.toLowerCase().includes(termo);
    });
  }, [historyRows, historySearch, historyStatus]);

  const loadOlder = async () => {
    setLoadingOlder(true);
    setOlderError(null);
    try {
      const page = await fetchMultiplixDispatchesPage(historyRows.length);
      // Append por id: a página antiga pode repetir um disparo já carregado
      // (`recentRows` empurra o offset a cada nova linha), e anexar sem filtrar
      // duplicava a linha na lista. Filtra contra o que já está na tela
      // (recentes + antigas); a página 0 continua vencendo no `historyRows`.
      setOlderRows((prev) => {
        const jaCarregados = new Set([...recentRows, ...prev].map((d) => d.id));
        const novos = page.rows.filter((d) => !jaCarregados.has(d.id));
        return [...prev, ...novos];
      });
    } catch (e) {
      // Falha de leitura não vira lista vazia confirmada: o aviso fica na tela.
      setOlderError(e instanceof Error ? e.message : 'Erro ao carregar os disparos mais antigos');
    } finally {
      setLoadingOlder(false);
    }
  };

  const filters: MultiplixSearchFilters = useMemo(() => ({
    roles: roles.length ? roles : undefined,
    ramo: ramo || undefined,
    uf: uf || undefined,
    search: term || undefined,
  }), [roles, ramo, uf, term]);

  // E128: combobox do ramo — a lista vem do servidor (566 valores) e a busca
  // por texto é feita aqui, sem acento e sem caixa.
  const ramoOpcoes = useMemo(() => {
    const nomes = (ramos ?? []).map((r) => r.ramo_atividade);
    if (!nomes.includes(RAMO_NAO_INFORMADO)) nomes.push(RAMO_NAO_INFORMADO);
    return nomes;
  }, [ramos]);

  const ramoTotais = useMemo(
    () => new Map((ramos ?? []).map((r) => [r.ramo_atividade, r.total])),
    [ramos],
  );

  const ramosFiltrados = useMemo(() => {
    const alvo = normalizaFiltro(ramoBusca.trim());
    if (!alvo) return ramoOpcoes;
    return ramoOpcoes.filter((nome) => normalizaFiltro(nome).includes(alvo));
  }, [ramoOpcoes, ramoBusca]);

  const rolesRotulo = roles.length === 0
    ? 'Todos'
    : roles.length === 1
      ? ROLE_LABELS[roles[0]]
      : `${ROLE_LABELS[roles[0]]} +${roles.length - 1}`;

  const ramoRotulo = ramo === '' ? 'Todos' : ramo;

  const runSearch = () => {
    if (loadingAll) return;
    const searchVersion = searchVersionRef.current + 1;
    searchVersionRef.current = searchVersion;
    submittedFiltersRef.current = filters;
    setPage(0);
    setSubmittedFilters(filters);
    // F73/E131: a seleção SOBREVIVE à troca de filtro (era `setSelected(new
    // Set())` aqui) — o público é o que o operador marcou; o filtro é só a
    // lente. Sem isto, cada troca de papel/ramo/UF apagava até 500 marcas.
    // P1 fix (Codex, review da PR #958): 'rows' antigo (de outro filtro)
    // ficava na tela e continuava clicavel enquanto a nova busca (page 0)
    // ainda estava em voo -- selecionar uma linha nesse intervalo mantinha
    // o company_id em 'selected' mesmo depois de 'rows' trocar para o novo
    // resultado, e esse id fantasma podia ir parar num disparo real criado
    // pelo rodapé. Limpa 'rows' de imediato, antes do mutate.
    setRows([]);
    // P2 fix (Codex, 2a review da PR #958): sem este reset, lastPageFull=true
    // de uma busca anterior persiste durante o voo da nova page 0 -- se a
    // nova busca falhar, o botao Carregar mais aparece com rows=[] e o
    // clique pede page 1 pulando page 0 para sempre.
    setLastPageFull(false);
    count.mutate(filters);
    search.mutate({ ...filters, page: 0, page_size: PAGE_SIZE }, { onSuccess: (data) => {
      if (searchVersion !== searchVersionRef.current) return;
      setRows(data);
      setHasSearched(true);
      setLastPageFull(data.length === PAGE_SIZE);
    } });
  };

  // P1+P2 fix (Codex, review da PR #958):
  // - 'loadMore' usava os filtros AO VIVO, nao o snapshot do ultimo Buscar --
  //   se o usuario mudasse um filtro sem clicar Buscar e depois clicasse
  //   Carregar mais, a resposta (de outro filtro) era anexada em cima da
  //   audiencia antiga, misturando duas buscas na mesma selecao.
  // - 'page' avancava antes da resposta: numa falha de rede/timeout a pagina
  //   fica pulada para sempre (nunca mais pedida) sem nenhuma linha extra.
  // Fix: usa 'submittedFilters' (travado no Buscar) e so avanca 'page' dentro
  // do onSuccess.
  const loadMore = () => {
    if (loadingAll) return;
    const nextPage = page + 1;
    const searchVersion = searchVersionRef.current;
    search.mutate(
      { ...submittedFilters, page: nextPage, page_size: PAGE_SIZE },
      { onSuccess: (data) => {
        if (searchVersion !== searchVersionRef.current) return;
        setPage(nextPage);
        setRows((prev) => [...prev, ...data]);
        setLastPageFull(data.length === PAGE_SIZE);
      } },
    );
  };

  // E126: busca com debounce. Depois da primeira consulta a lista se atualiza
  // sozinha 300 ms após a última tecla; o botão "Buscar" continua valendo para
  // os outros filtros. O callback lê o closure mais recente, então o termo
  // efetivo é sempre o que está no campo quando o timer dispara.
  const buscarAposDigitar = useDebouncedCallback(() => { if (hasSearched) runSearch(); }, 300);

  const handleTermChange = (value: string) => {
    setTerm(value);
    if (hasSearched) buscarAposDigitar();
  };

  // F75: excluir tira a empresa da seleção e a mantém fora até "Incluir de novo".
  const toggleExclude = (companyId: string) => {
    if (excluded.has(companyId)) {
      setExcluded((prev) => { const next = new Set(prev); next.delete(companyId); return next; });
      return;
    }
    setExcluded((prev) => new Set(prev).add(companyId));
    setSelected((prev) => {
      if (!prev.has(companyId)) return prev;
      const next = new Set(prev);
      next.delete(companyId);
      return next;
    });
  };

  // F75: público salvo aplicado UNE à seleção atual (sem mexer em `rows` nem na
  // versão da busca), respeitando exclusões e o teto de política.
  const applySavedAudience = (companyIds: string[]) => {
    const next = new Set(selected);
    let added = 0;
    let cut = 0;
    for (const id of companyIds) {
      if (excluded.has(id) || next.has(id)) continue;
      if (next.size >= POLICY_MAX_IDS) { cut += 1; continue; }
      next.add(id);
      added += 1;
    }
    setSelected(next);
    if (cut > 0) {
      toast.error(`Limite de ${fmtInt(POLICY_MAX_IDS)} empresas por disparo: ${fmtInt(cut)} empresa(s) do público ficaram de fora.`);
    } else {
      toast.success(`${fmtInt(added)} empresa(s) do público adicionada(s) à seleção.`);
    }
  };

  const toggleRole = (value: RoleValue) => {
    setRoles((prev) => (prev.includes(value) ? prev.filter((r) => r !== value) : [...prev, value]));
  };

  /**
   * EVO-1 — transforma a frase em filtros e MOSTRA o que entendeu. Não consulta o
   * público e não dispara nada: quem busca continua sendo o botão "Buscar". Filtro
   * que a frase não mencionou fica como está (a frase soma ao que o operador já
   * escolheu nos controles; nunca zera o trabalho dele).
   */
  const interpretar = () => {
    const lido = interpretarFrase(
      frase,
      ramoOpcoes,
      (ufs ?? []).map((u) => u.uf),
    );
    setFraseLida(lido);
    if (lido.filtros.roles?.length) setRoles(lido.filtros.roles);
    if (lido.filtros.ramo) setRamo(lido.filtros.ramo);
    if (lido.filtros.uf) setUf(lido.filtros.uf);
    if (lido.filtros.search) setTerm(lido.filtros.search);
  };

  const toggleRow = (companyId: string) => {
    if (excluded.has(companyId)) return;
    setSelected((prev) => {
      if (prev.has(companyId)) {
        const next = new Set(prev);
        next.delete(companyId);
        return next;
      }
      if (prev.size >= POLICY_MAX_IDS) {
        toast.error(`Limite de ${fmtInt(POLICY_MAX_IDS)} empresas por disparo. Desmarque alguma antes de adicionar outra.`);
        return prev;
      }
      return new Set(prev).add(companyId);
    });
  };

  // F74: "Selecionar todos" do cabecalho continua sendo "as linhas
  // carregadas" (o que o operador ve na tela). O conjunto inteiro do filtro tem
  // botao proprio (selectAllResults) com o N do servidor.
  const toggleAllVisible = () => {
    if (allVisibleSelected) { setSelected(new Set()); return; }
    if (rows.length > POLICY_MAX_IDS) {
      toast.error(`O servidor aceita no máximo ${fmtInt(POLICY_MAX_IDS)} empresas por disparo. Foram selecionadas as primeiras ${fmtInt(POLICY_MAX_IDS)} linhas carregadas — refine o filtro para pegar o restante.`);
    }
    setSelected(new Set(includableRows.map((r) => r.company_id)));
  };

  // F74: "Selecionar todos os N resultados" — N vem do SERVIDOR (`count`, F47)
  // e nao do conjunto carregado; a selecao e materializada paginando a busca no
  // maior tamanho de pagina que o servidor aceita, ate o teto de POLITICA
  // (acima dele a edge responde `multiplix_over_policy_limit`, nomeado, entao
  // avisamos por toast em vez de cortar em silencio). O disparo leva os N ids
  // inteiros: a edge re-resolve em lotes de 1.000 (F27).
  const selectAllResults = async () => {
    const total = count.data;
    if (total === undefined || loadingAll) return;
    const target = Math.min(total, POLICY_MAX_IDS);
    if (target > 0 && selected.size >= target) { setSelected(new Set()); return; }
    const searchVersion = searchVersionRef.current;
    const filtersSnapshot = submittedFiltersRef.current;
    setLoadingAll(true);
    try {
      const collected: MultiplixAudienceRow[] = [];
      // SELECT_ALL_MAX_PAGES e teto duro: se o servidor devolvesse paginas
      // cheias para sempre (dado mudando entre chamadas) o laco termina de
      // qualquer forma.
      for (let p = 0; p < SELECT_ALL_MAX_PAGES && collected.length < target; p += 1) {
        const data = await search.mutateAsync({ ...filtersSnapshot, page: p, page_size: SERVER_PAGE_MAX });
        if (data.length === 0) break;
        collected.push(...data);
        if (data.length < SERVER_PAGE_MAX) break;
      }
      const unique: MultiplixAudienceRow[] = [];
      const seen = new Set<string>();
      for (const r of collected) {
        if (seen.has(r.company_id)) continue;
        seen.add(r.company_id);
        unique.push(r);
        if (unique.length >= target) break;
      }
      if (searchVersion !== searchVersionRef.current || filtersSnapshot !== submittedFiltersRef.current) return;
      setRows(unique);
      setHasSearched(true);
      // A lista ficou completa: nao ha proxima pagina a pedir com o tamanho de
      // pagina de "Carregar mais" (misturar 50 e 200 pularia linhas).
      setPage(0);
      setLastPageFull(false);
      setSelected(new Set(unique.map((r) => r.company_id).filter((id) => !excluded.has(id))));
      if (total > POLICY_MAX_IDS) {
        toast.error(`O servidor aceita no máximo ${fmtInt(POLICY_MAX_IDS)} empresas por disparo. Foram selecionadas as primeiras ${fmtInt(unique.length)} — refine o filtro para pegar o restante.`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao carregar todos os resultados do filtro');
    } finally {
      setLoadingAll(false);
    }
  };

  const busy = createDispatch.isPending;

  // F78 (TL-010): a conta do disparo tem de ficar SEMPRE visivel —
  // "N contatos x M blocos = N x M mensagens". N e a selecao da regiao 01 (cada
  // empresa selecionada e um destino; o servidor devolve a contagem real de
  // destinatarios depois de resolver o publico). M e o numero de blocos da
  // composicao: hoje so existe o bloco de texto da regiao 02, e ele so conta
  // quando tem conteudo — bloco vazio nao vira mensagem.
  const contactCount = selected.size;
  const blockCount = messageTemplate.trim() ? 1 : 0;
  const messageCount = contactCount * blockCount;
  const messageCountLabel = messageCount === 1 ? '1 mensagem' : `${messageCount} mensagens`;

  // F78 (TL-010): titulo sugerido (publico + assunto), editavel e opcional.
  const suggestedName = useMemo(() => {
    const assunto = messageTemplate.trim().split(/\r?\n/)[0]?.trim().slice(0, 60) ?? '';
    return ['Multiplix', `${contactCount} contato${contactCount === 1 ? '' : 's'}`, assunto]
      .filter(Boolean)
      .join(' · ');
  }, [contactCount, messageTemplate]);

  // F78 (TL-010): a exigencia de titulo continua sobre o titulo EFETIVO
  // (digitado ou sugestao) — a edge exige `name` nao vazio.
  const tituloEfetivo = name.trim() || suggestedName;
  // F76/F60: o teto do texto é o da CONEXÃO escolhida quando ele é menor que o
  // do Multiplix — a conexão com `max_chars` declarado recusa o item no worker, e
  // o compositor não pode deixar isso passar só no disparo. Sem conexão escolhida
  // (automática) ou sem `max_chars` declarado vale o teto do Multiplix.
  // O teto so vale com a lista de conexoes ja carregada: antes dela chegar (ou
  // quando a escolha cai e o seletor volta para "Automatica") nao ha teto a aplicar.
  const maxCharsDaConexao = whatsappConnectionId && sendConnectionsData !== undefined
    ? sendConnections.find((c) => c.id === whatsappConnectionId)?.capabilities.max_chars
    : undefined;
  const messageMaxChars = typeof maxCharsDaConexao === 'number' && Number.isFinite(maxCharsDaConexao) && maxCharsDaConexao > 0
    ? Math.min(maxCharsDaConexao, MULTIPLIX_MESSAGE_MAX_CHARS)
    : MULTIPLIX_MESSAGE_MAX_CHARS;

  // F76: acima de messageMaxChars o disparo não sai. Conta o texto
  // SEM trim — a mesma base do contador do editor (`value.length`), para o botão
  // nunca travar com o contador dentro do limite (nem o contrário).
  const canSubmit = messageTemplate.trim().length > 0 && messageTemplate.length <= messageMaxChars && selected.size > 0 && tituloEfetivo.length > 0;

  // F78: autosave do rascunho já salvo. Sem isto, fechar a aba no meio da
  // edição perdia o texto: o único caminho de gravação era o botão "Atualizar
  // rascunho". O hook reusa o MESMO caminho do botão (texto vai para o BLOCO,
  // que é a fonte do envio) e nunca escreve durante um envio em andamento.
  const [salvandoManual, setSalvandoManual] = useState(false);
  const textoSalvoRef = useRef(messageTemplate.trim());
  const autosave = useMultiplixDraftAutosave({
    draftId,
    name: tituloEfetivo,
    text: messageTemplate,
    whatsappConnectionId,
    blockId: draftBlockId,
    enabled: !busy && !salvandoManual,
    maxChars: messageMaxChars,
    onBlockSaved: setDraftBlockId,
    onSaved: () => {
      // Renomear o disparo não muda o que a pessoa vai receber: só recalcula
      // prévia/revisão quando o TEXTO salvo mudou.
      const texto = messageTemplate.trim();
      if (texto === textoSalvoRef.current) return;
      textoSalvoRef.current = texto;
      setReviewVersion((version) => version + 1);
    },
  });
  // F78: uma gravação de rascunho só — usada pelo botão e pelo autosave, para
  // os dois caminhos nunca divergirem (o texto vai para o BLOCO, que é a fonte
  // do envio; `message_template` é só o espelho). Devolve o bloco atualizado.
  const persistDraft = useCallback(
    async (
      dispatchId: string,
      campos: { name: string; text: string; whatsappConnectionId: string | null; blockId: string | null },
    ) => {
      await updateMultiplixDraft(dispatchId, {
        name: campos.name,
        messageTemplate: campos.text,
        whatsappConnectionId: campos.whatsappConnectionId,
      });
      return upsertMultiplixTextBlock({ dispatchId, text: campos.text, blockId: campos.blockId });
    },
    [],
  );

  // F78: assinatura do que está na tela. Nome, texto e conexão são os três
  // campos que o rascunho salvo aceita alterar; mudou qualquer um, muda a
  // assinatura e o autosave entra.
  const assinaturaDoRascunho = JSON.stringify([tituloEfetivo, messageTemplate.trim(), whatsappConnectionId]);

  // F78: texto vazio não é rascunho válido — gravar isso apagaria o texto bom
  // no servidor e derrubaria prévia/revisão. Texto acima do teto também não
  // entra: o envio o recusaria e o usuário ainda está corrigindo.
  const podeAutosalvar = Boolean(draftId)
    && messageTemplate.trim().length > 0
    && messageTemplate.length <= messageMaxChars
    && tituloEfetivo.length > 0;

  const gravarRascunhoSeMudou = useCallback(async () => {
    if (!draftId || !podeAutosalvar) return;
    if (enviandoRef.current || autosaveRodandoRef.current) return;
    if (autosaveAssinaturaRef.current === assinaturaDoRascunho) return;

    const alvo = {
      dispatchId: draftId,
      assinatura: assinaturaDoRascunho,
      name: tituloEfetivo,
      text: messageTemplate.trim(),
      whatsappConnectionId,
      blockId: draftBlockId,
      textoMudou: messageTemplate.trim() !== autosaveTextoRef.current,
    };
    autosaveRodandoRef.current = true;
    setAutosaveEstado('salvando');
    try {
      const blockId = await persistDraft(alvo.dispatchId, {
        name: alvo.name,
        text: alvo.text,
        whatsappConnectionId: alvo.whatsappConnectionId,
        blockId: alvo.blockId,
      });
      setDraftBlockId(blockId);
      autosaveAssinaturaRef.current = alvo.assinatura;
      autosaveTextoRef.current = alvo.text;
      setAutosaveEm(new Date());
      setAutosaveEstado('salvo');
      // A prévia/revisão é do servidor: só quando o TEXTO mudou vale recalcular.
      // Renomear o disparo não muda o que a pessoa vai receber.
      if (alvo.textoMudou) setReviewVersion((version) => version + 1);
    } catch {
      // Silencioso de propósito (nada de toast a cada tecla): o rodapé avisa e
      // o botão "Atualizar rascunho" continua sendo o caminho manual.
      setAutosaveEstado('erro');
    } finally {
      autosaveRodandoRef.current = false;
    }
  }, [
    draftId, podeAutosalvar, assinaturaDoRascunho, tituloEfetivo, messageTemplate,
    whatsappConnectionId, draftBlockId, persistDraft,
  ]);

  // F78: cadência do autosave — 1,2s depois da última alteração (o mesmo ritmo
  // do contador desta tela). Abaixo disso cada tecla viraria uma escrita.
  const autosaveAgendado = useDebouncedCallback(() => { void gravarRascunhoSeMudou(); }, 1200);

  useEffect(() => {
    if (!podeAutosalvar) return;
    if (autosaveAssinaturaRef.current === assinaturaDoRascunho) return;
    autosaveAgendado();
  }, [podeAutosalvar, assinaturaDoRascunho, autosaveAgendado]);

  // F78: trocar de aba/minimizar é o momento em que o rascunho se perde. Grava
  // na hora, sem esperar o debounce. `visibilitychange` cobre também o fechar
  // da aba na maioria dos navegadores.
  useEffect(() => {
    const aoEsconder = () => {
      if (document.visibilityState !== 'hidden') return;
      autosaveAgendado.cancel();
      void gravarRascunhoSeMudou();
    };
    document.addEventListener('visibilitychange', aoEsconder);
    return () => document.removeEventListener('visibilitychange', aoEsconder);
  }, [autosaveAgendado, gravarRascunhoSeMudou]);


  // F08: manda os company_ids; a edge re-resolve sob o JWT e cria na transacao.
  const submit = async (startNow: boolean, confirmOverLimit = false) => {
    if (!canSubmit) return;
    enviandoRef.current = true;
    const texto = messageTemplate.trim();
    setSalvandoManual(true);
    try {
      // F79: rascunho já salvo nesta tela -> atualiza o MESMO disparo. O texto
      // vai para o BLOCO (fonte do envio); `message_template` é só o espelho.
      if (draftId) {
        const blockId = await persistDraft(draftId, {
          name: tituloEfetivo,
          text: texto,
          whatsappConnectionId,
          blockId: draftBlockId,
        });
        setDraftBlockId(blockId);
        textoSalvoRef.current = texto;
        autosaveAssinaturaRef.current = assinaturaDoRascunho;
        autosaveTextoRef.current = texto;
        setAutosaveEm(new Date());
        setAutosaveEstado('salvo');
        // A revisão é do servidor: depois de salvar, o que está na tela
        // (aptidão/revisão/prévia) tem de ser recalculado com o texto novo.
        setReviewVersion((version) => version + 1);

        if (!startNow) {
          toast.success('Rascunho atualizado.');
          dispatches.refetch();
          return;
        }
        const start = await confirmCreatedDraft(draftId);
        if (start.confirmed) {
          toast.success(
            start.status === 'scheduled'
              ? 'Disparo confirmado e agendado. O envio começa na hora marcada.'
              : 'Disparo confirmado. O envio começa em instantes.',
          );
        } else {
          toast.error(`Rascunho salvo, mas não foi iniciado: ${start.message}`);
        }
        setMonitorId(draftId);
        return;
      }

      const result = await createDispatch.mutateAsync({
        name: tituloEfetivo,
        messageTemplate: texto,
        companyIds: Array.from(selected).filter((id) => !excluded.has(id)),
        startNow,
        confirmOverLimit,
        whatsappConnectionId,
      });
      // Um toast so: o inicio passa pelo confirm (regras.md §8) e, se ele
      // recusar, o rascunho fica salvo e o motivo vem em PT-BR (nunca o codigo).
      if (!startNow) {
        toast.success(`Disparo salvo como rascunho (${result.recipientCount} contato(s)).`);
        // F79: permanece na tela com o rascunho salvo, para o painel 03 mostrar
        // aptidão, revisão e prévia REAIS antes de iniciar. Antes a tela ia
        // direto ao monitor e a conferência real nunca acontecia.
        setDraftId(result.id);
        setDraftBlockId(null);
        textoSalvoRef.current = texto;
        // F78: o que acabou de ir para o servidor é a referência do autosave —
        // sem isto o primeiro efeito gravaria o mesmo conteúdo de novo.
        autosaveAssinaturaRef.current = assinaturaDoRascunho;
        autosaveTextoRef.current = texto;
        setAutosaveEm(new Date());
        setAutosaveEstado('salvo');
        setReviewVersion((version) => version + 1);
        dispatches.refetch();
        return;
      }
      if (result.start?.confirmed) {
        toast.success(
          result.start.status === 'scheduled'
            ? `Disparo confirmado e agendado para ${result.recipientCount} contato(s).`
            : `Disparo confirmado para ${result.recipientCount} contato(s). O envio começa em instantes.`,
        );
      } else {
        toast.error(`Disparo salvo como rascunho, mas não foi iniciado: ${result.start?.message ?? 'tente de novo pelo monitor.'}`);
      }
      setName('');
      setMessageTemplate('');
      setSelected(new Set());
      setWhatsappConnectionId(null);
      dispatches.refetch();
      setDraftId(null);
      setDraftBlockId(null);
      setMonitorId(result.id);
    } catch (e) {
      // F17: acima do teto, o servidor recusa e devolve o numero real.
      if (e instanceof MultiplixOverLimitError) {
        setOverLimit({ count: e.count, limit: e.limit, startNow });
        return;
      }
      toast.error(e instanceof Error ? e.message : 'Erro ao criar disparo');
    } finally {
      // F78: o autosave não pode escrever por cima de um envio em andamento.
      setSalvandoManual(false);
      enviandoRef.current = false;
    }
  };

  /** F79: começa uma composição nova, sem tocar no rascunho já salvo. */
  const startNewDraft = () => {
    textoSalvoRef.current = '';
    autosaveAgendado.cancel();
    autosaveAssinaturaRef.current = null;
    autosaveTextoRef.current = '';
    setAutosaveEstado('ocioso');
    setAutosaveEm(null);
    setDraftId(null);
    setDraftBlockId(null);
    setName('');
    setMessageTemplate('');
    setSelected(new Set());
    setWhatsappConnectionId(null);
    setPreviewCompanyId('');
  };

  const insertPlaceholder = (token: string) => setMessageTemplate((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);

  // Regiao 03: previa derivada da selecao (sem efeito de sincronizacao).
  const selectedRows = useMemo(() => rows.filter((r) => selected.has(r.company_id)), [rows, selected]);

  // EVO-2: a empresa que já recebeu mensagem nos últimos dias é anunciada
  // ANTES do disparo. O cálculo é do servidor; aqui só se filtra as acionadas.
  const pressao = useMultiplixPressao(selectedRows.map((r) => r.company_id));
  const jaAcionadas = useMemo(() => acionadasNaJanela(pressao.data ?? []), [pressao.data]);
  const previewRow = selectedRows.find((r) => r.company_id === previewCompanyId) ?? selectedRows[0] ?? null;
  const previewText = messageTemplate.replace(/\{\{\s*empresa\s*\}\}/gi, previewRow?.company_name ?? '{{empresa}}');

  if (monitorId) {
    return (
      <div className="min-h-full w-full min-w-0">
        <MultiplixMonitor dispatchId={monitorId} onBack={() => setMonitorId(null)} />
      </div>
    );
  }

  return (
    <div className="flex min-h-full w-full min-w-0 flex-col gap-6">
      <ModuleHeader
        icon={Send}
        color="blue"
        title="Multiplix"
        subtitle="Envio em massa para fornecedores, transportadoras e clientes"
      />

      {/* F64/F65 — a edge `multiplix-voices` existia sem tela: o operador nao
          tinha como ver para quais vozes tem permissao nem ouvir a previa. */}
      <MultiplixVoicesPanel />

      {historyRows.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <ListChecks className="w-4 h-4" />
              <span>Disparos recentes</span>
              {/* TL-043/F81: sem o total do servidor ao lado, a página de 50 se
                  passava pela história inteira. */}
              {historyTotal !== null && (
                <span className="text-xs font-normal text-muted-foreground tabular-nums">
                  {fmtInt(historyRows.length)} de {fmtInt(historyTotal)}
                </span>
              )}
            </p>
            {/* F81 — filtro por nome e por status do disparo. */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  aria-label="Filtrar disparos por nome"
                  placeholder="Filtrar por nome..."
                  className="h-8 w-[10rem] pl-7 text-xs"
                />
              </div>
              <Select value={historyStatus} onValueChange={setHistoryStatus}>
                <SelectTrigger aria-label="Filtrar disparos por status" className="h-8 w-auto bg-input/40 border-border/70 text-xs min-w-[8rem]">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os status</SelectItem>
                  {Object.entries(DISPATCH_STATUS).map(([valor, cfg]) => (
                    <SelectItem key={valor} value={valor}>{cfg.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(historySearch.trim() !== '' || historyStatus !== 'all') && (
                <span className="text-2xs text-muted-foreground tabular-nums" data-testid="historico-filtrado-contagem">
                  {fmtInt(historyFiltrados.length)} de {fmtInt(historyRows.length)} carregados
                </span>
              )}
            </div>
          </div>
          {/* Lista todos os disparos carregados, com rolagem. Antes o `slice(0, 8)`
              escondia do 9o em diante: o dado vinha do servidor e nao tinha
              nenhum caminho de clique para o monitor. */}
          <div className="divide-y divide-border/40 max-h-[22.5rem] overflow-auto">
            {historyFiltrados.length === 0 && (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Nenhum disparo carregado combina com o filtro
                {hasMoreHistory ? ' — carregue mais antigos para ampliar a busca.' : '.'}
              </p>
            )}
            {historyFiltrados.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setMonitorId(d.id)}
                className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-muted/20 rounded-lg px-2 -mx-2"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{d.name}</p>
                  <p className="text-2xs text-muted-foreground">{fmtDateTime(d.created_at)} · {fmtInt(d.sent_count)}/{fmtInt(d.total_recipients)} enviadas</p>
                </div>
                <StatusPill status={d.status} map={DISPATCH_STATUS} />
              </button>
            ))}
          </div>
          {olderError && <p className="mt-2 text-xs text-destructive">{olderError}</p>}
          {hasMoreHistory && (
            <div className="flex justify-center border-t border-border/40 pt-3">
              <Button variant="outline" size="sm" onClick={loadOlder} disabled={loadingOlder}>
                {loadingOlder ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
                Carregar mais antigos
              </Button>
            </div>
          )}
        </div>
      )}

      {/* F72: as três regiões ficam simultâneas na tela (grid do protótipo). */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* 01 PÚBLICO */}
        <div
          role="region"
          aria-label="01 Público"
          className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card"
        >
          <div className="border-b border-border p-4">
            <StepLabel step="01" label="PÚBLICO" />
            <p className="mt-1.5 text-sm font-semibold text-foreground">Com quem vamos falar?</p>
            <p className="text-2xs text-muted-foreground">Combine contatos, empresas e ramos.</p>
          </div>

          <div className="flex flex-col gap-3 border-b border-border p-4">
            {/* EVO-1 — seleção por linguagem natural, COM conferência (especificação §12).
                A frase só produz filtros; nada é consultado nem disparado ao apertar Enter.
                O que foi entendido aparece em chips e o resto fica na busca livre — o
                operador confere antes de buscar. */}
            <form
              className="flex flex-col gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                interpretar();
              }}
            >
              <label htmlFor="multiplix-frase" className="text-xs text-muted-foreground">
                Descrever o público
              </label>
              <div className="flex gap-2">
                <Input
                  id="multiplix-frase"
                  aria-label="Descrever o público em uma frase"
                  value={frase}
                  onChange={(e) => setFrase(e.target.value)}
                  placeholder="ex.: fornecedores de embalagens de São Paulo"
                  autoComplete="off"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="icon"
                  aria-label="Interpretar a frase em filtros"
                  disabled={!frase.trim()}
                >
                  <Wand2 className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-2xs text-muted-foreground">
                Vira filtro para você conferir. Não envia nada.
              </p>
            </form>

            {fraseLida && (
              <div className="flex flex-wrap items-center gap-1.5" data-testid="multiplix-frase-entendido">
                <span className="text-2xs text-muted-foreground">Entendi:</span>
                {fraseLida.entendidos.length === 0 && (
                  <span className="text-2xs text-muted-foreground">nada ainda — refine a frase</span>
                )}
                {fraseLida.entendidos.map((e) => (
                  <span
                    key={e.campo}
                    className="rounded-full border border-border bg-muted px-2 py-0.5 text-2xs text-foreground"
                  >
                    {e.rotulo}: {e.valor}
                  </span>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-2xs"
                  onClick={() => {
                    setFraseLida(null);
                    setFrase('');
                  }}
                >
                  limpar
                </Button>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Público</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" aria-label="Público" aria-haspopup="listbox" className="h-10 w-full justify-between font-normal">
                    <span className="truncate">{rolesRotulo}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" aria-label="Filtro de público" className="w-56 p-1">
                  <div className="flex flex-col">
                    <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/40">
                      <Checkbox checked={roles.length === 0} onCheckedChange={() => setRoles([])} aria-label="Todos os públicos" />
                      Todos
                    </label>
                    {(Object.entries(ROLE_LABELS) as Array<[RoleValue, string]>).map(([value, label]) => (
                      <label key={value} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/40">
                        <Checkbox checked={roles.includes(value)} onCheckedChange={() => toggleRole(value)} aria-label={label} />
                        {label}
                      </label>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Ramo</span>
              <Popover open={ramoOpen} onOpenChange={(next) => { setRamoOpen(next); if (!next) setRamoBusca(''); }}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" aria-label="Ramo" disabled={loadingRamos} className="h-10 w-full justify-between font-normal">
                    <span className="truncate">{ramoRotulo}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" aria-label="Filtro de ramo" className="w-72 p-0">
                  {/* Filtro do cmdk desligado: a busca é feita aqui, sem acento e
                      sem caixa, sobre os 566 valores que o servidor devolveu. */}
                  <Command shouldFilter={false}>
                    <CommandInput placeholder="Buscar ramo…" value={ramoBusca} onValueChange={setRamoBusca} />
                    <CommandList>
                      <CommandEmpty>Nenhum ramo encontrado</CommandEmpty>
                      <CommandItem value="todos" onSelect={() => { setRamo(''); setRamoOpen(false); }}>
                        Todos
                      </CommandItem>
                      {ramosFiltrados.map((nome) => (
                        <CommandItem key={nome} value={nome} onSelect={() => { setRamo(nome); setRamoOpen(false); }}>
                          <span className="truncate">{nome}</span>
                          {ramoTotais.has(nome) && (
                            <span className="ml-auto text-2xs text-muted-foreground tabular-nums">{fmtInt(ramoTotais.get(nome) ?? 0)}</span>
                          )}
                        </CommandItem>
                      ))}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">UF</span>
              <Select value={uf || 'all'} onValueChange={(v) => setUf(v === 'all' ? '' : v)} disabled={loadingUfs}>
                <SelectTrigger aria-label="UF" className="w-full"><SelectValue placeholder="Todas" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {(ufs ?? []).map((u) => (
                    <SelectItem key={u.uf} value={u.uf}>{u.uf} ({u.total})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Buscar por nome</span>
              <Input aria-label="Buscar por nome" value={term} onChange={(e) => handleTermChange(e.target.value)} placeholder="Nome da empresa..." />
            </div>

            <Button className="w-full" onClick={runSearch} disabled={search.isPending || count.isPending || loadingAll}>
              {search.isPending || count.isPending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Search className="h-4 w-4" />}
              Buscar
            </Button>
          </div>

          <MultiplixSavedAudiences
            ruleFilters={submittedFilters}
            selectedIds={Array.from(selected)}
            excludedIds={Array.from(excluded)}
            onApply={applySavedAudience}
          />

          {!hasSearched && (
            <p className="px-4 pt-3 text-sm text-muted-foreground" data-testid="multiplix-empty-hint">
              Escolha os filtros e clique em Buscar para ver o público.
            </p>
          )}

          {count.data !== undefined && (
            <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
              <p className="text-sm text-muted-foreground">
                <strong>{count.data}</strong> empresa(s) no filtro atual.
                {rows.length > 0 && rows.length < count.data && ` Mostrando ${rows.length}.`}
              </p>
              {/* F74: o N e do SERVIDOR (`count`, F47) — nao o tamanho da pagina
                  carregada. */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => void selectAllResults()}
                disabled={loadingAll || count.data === 0}
              >
                {loadingAll ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <ListChecks className="h-4 w-4" />}
                {count.data > 0 && selected.size >= Math.min(count.data, POLICY_MAX_IDS)
                  ? `Desmarcar os ${fmtInt(Math.min(count.data, POLICY_MAX_IDS))} resultados`
                  : `Selecionar todos os ${fmtInt(count.data)} resultados`}
              </Button>
            </div>
          )}

          {/* P2 fix (Codex, review da PR #958, 2 rounds): gate em 'hasSearched'
              (liga na 1a busca, nunca desliga) -- 'search.isSuccess' reflete a
              mutation COMPARTILHADA com loadMore, entao virava false a cada
              pagina seguinte em andamento e escondia as linhas ja carregadas;
              tambem nao dependia de count.data (RPC independente que pode falhar
              sem que a busca em si tenha falhado). */}
          {hasSearched && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-border">
              {/* F74: o corpo da tabela renderiza so a janela visivel (+ overscan);
                  duas linhas-espaçadoras `aria-hidden` reservam a altura total para
                  a barra de rolagem. Sem isso, 5.000 linhas carregadas viram
                  5.000 <tr> no DOM e a rolagem trava. */}
              <div ref={tableScrollRef} className="max-h-[30rem] overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          checked={allVisibleSelected}
                          onCheckedChange={toggleAllVisible}
                          aria-label="Selecionar todas as empresas visíveis"
                        />
                      </TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Ramo</TableHead>
                      <TableHead>UF</TableHead>
                      <TableHead>Destino</TableHead>
                      <TableHead>Escopo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paddingTop > 0 && (
                      <TableRow aria-hidden="true" className="border-0 hover:bg-transparent">
                        <TableCell colSpan={6} style={{ height: `${paddingTop}px`, padding: 0 }} />
                      </TableRow>
                    )}
                    {virtualRows.map((virtualRow) => {
                      const row = rows[virtualRow.index];
                      if (!row) return null;
                      const isExcluded = excluded.has(row.company_id);
                      return (
                        <TableRow
                          key={row.company_id}
                          data-index={virtualRow.index}
                          ref={audienceVirtualizer.measureElement}
                        >
                          <TableCell>
                            <Checkbox
                              checked={selected.has(row.company_id)}
                              onCheckedChange={() => toggleRow(row.company_id)}
                              disabled={isExcluded}
                              aria-label={`Selecionar ${row.company_name}`}
                            />
                          </TableCell>
                          <TableCell className="font-medium">
                            <span className={isExcluded ? 'text-muted-foreground line-through' : undefined}>{row.company_name}</span>
                            {/* F75: exclusão explícita do disparo (vence seleção e público aplicado). */}
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              className="h-auto px-1 py-0 text-2xs"
                              aria-label={isExcluded ? `Incluir ${row.company_name} de novo` : `Excluir ${row.company_name} do disparo`}
                              onClick={() => toggleExclude(row.company_id)}
                            >
                              {isExcluded ? 'Incluir de novo' : 'Excluir'}
                            </Button>
                          </TableCell>
                          <TableCell>{row.ramo_atividade}</TableCell>
                          <TableCell>{row.uf ?? '—'}</TableCell>
                          <TableCell>
                            {row.destino_e164 ? (
                              <Badge variant="outline">{DESTINO_LABELS[row.destino_origem] ?? row.destino_origem}</Badge>
                            ) : (
                              <Badge variant="destructive">Sem WhatsApp</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{row.motivo_inclusao}</TableCell>
                        </TableRow>
                      );
                    })}
                    {paddingBottom > 0 && (
                      <TableRow aria-hidden="true" className="border-0 hover:bg-transparent">
                        <TableCell colSpan={6} style={{ height: `${paddingBottom}px`, padding: 0 }} />
                      </TableRow>
                    )}
                    {rows.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground">
                          Nenhuma empresa encontrada para este filtro.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              {/* P2 fix v2 (Codex, 3a review da PR #958): lastPageFull agora e
                  guarda primario -- pagina curta (empresa removida apos snapshot
                  do count) definia lastPageFull=false mas count.data > rows.length
                  ainda mantinha o botao vísivel para sempre. Fix: lastPageFull &&
                  (count.data === undefined || rows.length < count.data). */}
              {(rows.length > 0 || !search.isError) && lastPageFull && (count.data === undefined || rows.length < count.data) && (
                <div className="flex justify-center border-t border-border p-3">
                  <Button variant="outline" size="sm" onClick={loadMore} disabled={search.isPending || loadingAll}>
                    {search.isPending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : null}
                    {count.data !== undefined
                      ? `Carregar mais (${count.data - rows.length} restante${count.data - rows.length === 1 ? '' : 's'})`
                      : 'Carregar mais'}
                  </Button>
                </div>
              )}
            </div>
          )}

          {search.error && (
            <p className="px-4 pb-3 text-sm text-destructive">{search.error.message}</p>
          )}

          <div className="mt-auto border-t border-border p-4">
            <p className="text-sm text-foreground"><strong>{selected.size}</strong> empresa(s) selecionada(s)</p>
            {excluded.size > 0 && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground" data-testid="multiplix-excluidas">
                <span><strong>{fmtInt(excluded.size)}</strong> empresa(s) excluída(s) do disparo</span>
                <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setExcluded(new Set())}>
                  Limpar exclusões
                </Button>
              </p>
            )}
            <p className="mt-1 text-2xs text-muted-foreground">Seleção limitada a {fmtInt(POLICY_MAX_IDS)} empresas por disparo.</p>
          </div>
        </div>

        {/* 02 COMPOSIÇÃO */}
        <div
          role="region"
          aria-label="02 Composição"
          className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card"
        >
          <div className="border-b border-border p-4">
            <StepLabel step="02" label="COMPOSIÇÃO" />
            <p className="mt-1.5 text-sm font-semibold text-foreground">Sua mensagem, do seu jeito.</p>
            <p className="text-2xs text-muted-foreground">Escreva uma mensagem única para as empresas selecionadas.</p>
          </div>

          {/* F78 (TL-010): a conta do disparo fica SEMPRE visivel. */}
          <p
            data-testid="multiplix-contagem-mensagens"
            aria-live="polite"
            className="mx-4 mt-4 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-foreground"
          >
            {`${contactCount} contato${contactCount === 1 ? '' : 's'} × ${blockCount} bloco${blockCount === 1 ? '' : 's'} = ${messageCountLabel}`}
          </p>

          <div className="flex flex-col gap-1 p-4">
            <span className="text-xs text-muted-foreground">Nome do disparo (opcional)</span>
            <Input aria-label="Nome do disparo" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Convite feira 2026" />
            {/* F78 (TL-010): sem nome digitado sai o titulo sugerido. */}
            <p className="text-xs text-muted-foreground">
              Título sugerido: <span className="text-foreground">{suggestedName}</span>
            </p>
          </div>

          <div className="px-4 pb-4">
            <MultiplixConnectionPicker
              value={whatsappConnectionId}
              onChange={setWhatsappConnectionId}
              messageLength={messageTemplate.trim().length}
            />
          </div>

          <div className="flex flex-col gap-1 px-4 pb-4">
            <span className="text-xs text-muted-foreground">Mensagem</span>
            <TalkXMessageEditor
              ariaLabel="Mensagem"
              value={messageTemplate}
              onChange={setMessageTemplate}
              placeholder="Olá {{empresa}}, {{saudacao}}!"
              rows={7}
              limit={messageMaxChars}
              knownVariables={MULTIPLIX_KNOWN_VARIABLES}
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {PLACEHOLDER_CHIPS.map((chip) => (
                <Button
                  key={chip.token}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`${chip.acao} na mensagem`}
                  onClick={() => insertPlaceholder(chip.token)}
                >
                  + {chip.label}
                </Button>
              ))}
            </div>
          </div>

          <p className="mt-auto px-4 pb-4 text-2xs text-muted-foreground">
            Conversa individual, sem criar grupos. O mesmo texto é preparado uma vez e vale para as empresas selecionadas.
          </p>
        </div>

        {/* 03 PRÉVIA & REVISÃO */}
        <div
          role="region"
          aria-label="03 Prévia e revisão"
          className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card"
        >
          <div className="border-b border-border p-4">
            <StepLabel step="03" label="PRÉVIA & REVISÃO" />
            <p className="mt-1.5 text-sm font-semibold text-foreground">Veja antes de enviar.</p>
            <p className="text-2xs text-muted-foreground">Confira a experiência de cada pessoa.</p>
          </div>

          <div className="border-b border-border p-4">
            <span className="text-2xs font-bold uppercase tracking-widest text-muted-foreground">Visualizar como</span>
            <Select
              value={previewRow?.company_id ?? ''}
              onValueChange={setPreviewCompanyId}
              disabled={selectedRows.length === 0}
            >
              <SelectTrigger aria-label="Visualizar como" className="mt-1 w-full">
                <SelectValue placeholder="Selecione uma empresa" />
              </SelectTrigger>
              <SelectContent>
                {/* F74: a seleção pode ter até POLICY_MAX_IDS (10.000) empresas
                    (selectAllResults) — um <select> com 10.000 opções trava o
                    Radix (cada SelectItem se registra na Collection) e não é
                    navegável por ninguém. A prévia é só uma amostra para
                    revisão visual, não uma lista de destino: corta nas
                    primeiras PREVIEW_OPTIONS_MAX. */}
                {selectedRows.slice(0, PREVIEW_OPTIONS_MAX).map((r) => (
                  <SelectItem key={r.company_id} value={r.company_id}>{r.company_name}</SelectItem>
                ))}
                {selectedRows.length > PREVIEW_OPTIONS_MAX && (
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">
                    +{fmtInt(selectedRows.length - PREVIEW_OPTIONS_MAX)} empresa(s) selecionada(s) fora da amostra de prévia
                  </p>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-3 p-4">
            {/* F79: aptidão + revisão + prévia reais (edge); a prévia local é
                apenas o fallback enquanto o rascunho não existe. */}
            <MultiplixReviewPanel
              dispatchId={draftId}
              companyId={previewRow?.company_id ?? null}
              fallbackText={previewRow ? previewText : ''}
              hasSelection={Boolean(previewRow)}
              refreshKey={reviewVersion}
            />
          </div>

          <div className="mt-auto border-t border-border p-4">
            <p className="text-2xs text-muted-foreground">
              {draftId
                ? 'Rascunho salvo: a prévia usa o mesmo texto que o envio usa.'
                : 'Prévia local: as variáveis são substituídas no envio.'}
            </p>
            <p className="mt-1 text-2xs text-muted-foreground">Os destinatários não se veem.</p>
          </div>
        </div>
      </div>

      {/* Rodapé fixo: resumo do disparo + ações (antes viviam no diálogo). */}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-lg">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{name.trim() || 'Novo disparo'}</p>
          {draftId && (
            <p
              role="status"
              aria-live="polite"
              data-testid="multiplix-autosave"
              className={`text-2xs ${autosave.status === 'error' || autosaveEstado === 'erro' ? 'text-destructive' : 'text-muted-foreground'}`}
            >
              {(autosave.status === 'saving' || autosaveEstado === 'salvando') && (
                <>
                  <Loader2 className="inline h-3 w-3 motion-safe:animate-spin" /> Salvando...
                </>
              )}
              {autosave.status === 'saved' &&
                `Rascunho salvo${autosaveEm ? ` as ${autosaveEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''} - salvo automaticamente, as alteracoes atualizam este disparo`}
              {(autosave.status === 'error' || autosaveEstado === 'erro') &&
                'Não foi possível salvar automaticamente - use "Atualizar rascunho"'}
              {autosave.status === 'idle' &&
                (autosave.dirty
                  ? 'Alteracoes ainda nao salvas - salvando em instantes'
                  : 'Rascunho salvo - as alteracoes atualizam este disparo')}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {draftId && (
            <Button variant="ghost" disabled={busy} onClick={startNewDraft}>
              Novo disparo
            </Button>
          )}
          <Button variant="outline" disabled={busy || !canSubmit} onClick={() => void submit(false)}>
            {busy ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : null}
            {draftId ? 'Atualizar rascunho' : 'Salvar rascunho'}
          </Button>
          <Button disabled={busy || !canSubmit} onClick={() => setConfirmStartOpen(true)}>
            {busy ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : null}
            {draftId ? 'Iniciar agora' : 'Salvar e iniciar agora'}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmStartOpen} onOpenChange={setConfirmStartOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Iniciar disparo agora?</AlertDialogTitle>
            <AlertDialogDescription>
              {/* F78: o número que vale é o de MENSAGENS (contatos × blocos), o mesmo
                  do card da composição. Antes mostrava só as empresas selecionadas,
                  então quem confirmava via um número menor do que o enviado. */}
              Isso envia <strong>{messageCountLabel}</strong> no WhatsApp para{' '}
              {contactCount} empresa{contactCount === 1 ? '' : 's'} — sem volta. Confirma?
            </AlertDialogDescription>
            {jaAcionadas.length > 0 && (
              <div
                data-testid="multiplix-pressao-aviso"
                className="rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-foreground"
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  {jaAcionadas.length} empresa(s) já foram acionadas recentemente
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {jaAcionadas.slice(0, 5).map((r) => (
                    <li key={r.company_id}>
                      <strong>{r.empresa ?? 'Empresa'}</strong> — {descreverPressao(r)}
                    </li>
                  ))}
                </ul>
                {jaAcionadas.length > 5 && (
                  <p className="mt-1 text-muted-foreground">+{jaAcionadas.length - 5} outra(s) empresa(s).</p>
                )}
              </div>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmStartOpen(false); void submit(true); }}>
              Iniciar agora
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={overLimit !== null} onOpenChange={(next) => { if (!next) setOverLimit(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disparo acima do teto de contatos</AlertDialogTitle>
            <AlertDialogDescription>
              A seleção gerou {overLimit?.count ?? 0} contato(s) elegível(is)
              {overLimit?.limit ? `, acima do teto de ${overLimit.limit}` : ''}. Confirma criar o disparo com todos?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const pending = overLimit;
                setOverLimit(null);
                if (pending) void submit(pending.startNow, true);
              }}
            >
              Confirmar e criar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
