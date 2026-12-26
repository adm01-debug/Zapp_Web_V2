import { useState, useRef, useCallback, useEffect, useMemo, lazy, Suspense } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { PageHeader } from '../../hospedeiro/PageHeader';
import { Switch } from '@/components/ui/switch';
import { useMyWorkItems }   from '../../hooks/tasks/useMyWorkItems';
import { openContactChat }  from '../../hospedeiro/useSendProduct';
import { memoizedApplyFilters, memoizedBucketByDue, memoizedBucketByStatus, memoizedKpis, bucketByStatus } from '../../hooks/tasks/workItemAggregates';
import { useQuadros } from '../../hooks/tasks/useQuadros';
import { colunasDoQuadro, escolherQuadro, chaveDoQuadro } from '../../hooks/tasks/colunasPorTime';
import type { WorkItemEquipe } from '../../hooks/tasks/workItemExtra.types';
import { QuadroSelector, CHAVE_SEM_QUADRO } from './board/QuadroSelector';
import { countDoing } from '../../hooks/tasks/workItemMachine';
import { useTasksFilters }  from '../../hooks/tasks/useTasksFilters';
import type { WorkItem, WorkItemStatus } from '../../hooks/tasks/workItem.types';
// Etapa 069: o estado de UI (seleção/painel/modal/densidade) passa a viver no
// contexto — as superfícies leem por `useTasksUi` em vez de reabrir este arquivo.
import { TasksUiProvider } from './shared/TasksUiContext';
import { WIP_LIMITS, KANBAN_COLUMNS } from '../../hooks/tasks/workItem.types';
import type { WorkItemInput, MoveOpts } from '../../hooks/tasks/useMyWorkItems';
import { ModeSwitcher, MODOS_PADRAO, type TaskMode } from './shared/ModeSwitcher';
import { QuickAdd }         from './shared/QuickAdd';
import { TasksFilterBar }   from './shared/TasksFilterBar';
import { TasksKpiStrip, TasksKpiStripSkeleton, type KpiDueRecorte, type TasksDensity } from './shared/TasksKpiStrip';
import { TasksListMode }    from './list/TasksListMode';
import { TasksBoardMode }   from './board/TasksBoardMode';
import { TasksAgendaMode }  from './agenda/TasksAgendaMode';
import { WorkItemSheet }    from './shared/WorkItemSheet';
import { CancelarTarefaDialog } from './shared/CancelarTarefaDialog';
import { usePedeMotivo, usePerdidos, perdidosKey } from '../../hooks/tasks/usePerda';
import { useQueryClient } from '@tanstack/react-query';
import { obterAdaptadorTarefas } from '../../adapter';
import { TasksHeaderMenu }  from './shared/TasksHeaderMenu';
import { useTasksUi }       from './shared/tasksUi';
// RG-01: a aba que configura as regras que viram tarefa. Só aparece onde o
// hospedeiro registra a capacidade `regras` no adaptador.
import { useTemRegras } from '../../hooks/tasks/useRegrasTarefa';
import { RegrasTarefaView } from './regras/RegrasTarefaView';
// RG-02: a aba dos robôs, capacidade opcional pelo mesmo critério.
import { useTemRobos } from '../../hooks/tasks/useRobosTarefa';
import { RobosTarefaView } from './robos/RobosTarefaView';

const STORAGE_KEY = 'tasks-mode';

/**
 * Etapa 154 (plano, linha 434) — o modal "Nova tarefa" entra no bundle só
 * quando abre (`import()` dinâmico): a Lista/Quadro/Agenda não pagam por um
 * diálogo que quase nunca está na tela. Enquanto o pedaço chega, o fallback é
 * `null` — o clique já mudou o estado e a superfície de trás continua viva.
 */
const NewTaskDialog = lazy(() =>
  import('./shared/NewTaskDialog').then((m) => ({ default: m.NewTaskDialog })),
);

/**
 * O modal lê o `TasksUiContext` (mesma fonte do botão do cabeçalho e da tecla
 * `N`) e só existe montado com `modalOpen` — abrir de novo reabre limpo.
 */
function NewTaskModal() {
  const { modalOpen } = useTasksUi();
  if (!modalOpen) return null;
  return (
    <Suspense fallback={null}>
      <NewTaskDialog />
    </Suspense>
  );
}

export function TasksModule() {
  // RG-01: `regras` é o 4º botão e some onde a capacidade não existe. Por isso
  // o modo salvo é conferido contra os modos VISÍVEIS: quem voltou da aba de
  // regras num hospedeiro que depois perdeu a capacidade cai na Lista em vez de
  // abrir num modo que não tem botão nem conteúdo.
  const temRegras = useTemRegras();
  const temRobos = useTemRobos();
  const modosVisiveis = useMemo<readonly TaskMode[]>(
    () => [...MODOS_PADRAO, ...(temRegras ? ['regras' as const] : []), ...(temRobos ? ['robos' as const] : [])],
    [temRegras, temRobos],
  );
  const modoSalvo = (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) as TaskMode) || 'list';
  const savedMode = modosVisiveis.includes(modoSalvo) ? modoSalvo : 'list';
  const [mode, setModeState] = useState<TaskMode>(savedMode);
  const [selectedItem, setSelectedItem] = useState<WorkItem | null>(null);
  /** Etapa 28 (B2): o Sheet aberto por DnD/kebab já vem pedindo o motivo.
   *  Etapa 31: o "Escolher…" do RemindChip abre focado no alarme. */
  const [focusField, setFocusField] = useState<'waiting_reason' | 'remind_at' | undefined>(undefined);
  /** Etapa 27: id lido da URL uma única vez, no primeiro render. */
  const [idNaUrl] = useState(() => new URLSearchParams(window.location.search).get('task'));
  const [linkConsumido, setLinkConsumido] = useState(false);
  const quickAddRef = useRef<HTMLInputElement>(null);
  /** Etapa 78: região viva (sr-only) que narra o que aconteceu na tela. */
  const [anuncio, setAnuncio] = useState('');

  // Repetir a mesma frase não muda o texto da região e o leitor de tela não
  // reanuncia; o espaço de largura zero força a troca sem mexer no que é lido.
  const anunciar = useCallback((mensagem: string) => {
    setAnuncio(prev => (prev === mensagem ? `${mensagem}\u200B` : mensagem));
  }, []);

  const setMode = (m: TaskMode) => {
    setModeState(m);
    localStorage.setItem(STORAGE_KEY, m);
  };

  // B13: uma unica query para os tres modos. A query ja traz `done` dos ultimos
  // 30 dias; o recorte de 7 dias da Lista e local. Trocar de modo nao gera request.
  const hook = useMyWorkItems();
  const { isLoading, isError, createAndGetId, move, reorder, complete, reopen, snooze, setReminder, deleteItem } = hook;

  // Etapa 45/46: a barra de filtros (estado no reducer, espelhado na URL) e o
  // recorte aplicado UMA vez, sobre os itens que a query única já carregou —
  // nenhum modo nem filtro dispara request novo (B13 continua valendo).
  const filtros = useTasksFilters();
  // Etapa 185: versões memorizadas — a MESMA lista e os MESMOS filtros devolvem
  // a MESMA referência, então trocar de modo não refaz o recorte nem os baldes.
  const items = memoizedApplyFilters(hook.items, filtros.filters);
  const byDue = memoizedBucketByDue(items);
  const byStatus = memoizedBucketByStatus(items);
  const kpiData = memoizedKpis(items);

  // Fase F (auditoria): o filtro é recorte de TELA. O que descreve o trabalho
  // real — contagem do cabeçalho, card "Fazendo" e a trava de WIP do Quadro —
  // olha a lista completa; senão a tela anuncia "1/3" com 3 reais e aceita um
  // drop que o próprio hook recusa (rollback com toast).
  // Etapa 185: `hook.kpis`/`hook.byStatus` JÁ são o resultado sobre `hook.items`
  // (memoizados no hook) — reusar evita o mesmo cálculo duas vezes por render.
  const kpiReal      = hook.kpis;
  const doingReal    = countDoing(hook.items);
  const byStatusReal = hook.byStatus;

  // A-03: vários quadros por time. A fonte que sabe listar quadros (tabela
  // `tarefas`) liga o seletor; a do Zapp não tem e o Quadro segue como sempre.
  // O quadro à vista vai na URL (`?quadro=<slug>`), como o `?task=`.
  const quadrosCfg = useQuadros();
  const [chaveQuadro, setChaveQuadro] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('quadro'),
  );
  const trocarQuadro = useCallback((chave: string) => {
    setChaveQuadro(chave);
    const url = new URL(window.location.href);
    url.searchParams.set('quadro', chave);
    window.history.replaceState(null, '', url.pathname + url.search);
  }, []);
  const temQuadros = quadrosCfg.quadros.length > 0;
  const quadroAtual = temQuadros && chaveQuadro !== CHAVE_SEM_QUADRO
    ? escolherQuadro(quadrosCfg.quadros, chaveQuadro)
    : null;
  const colunasDoAtual = useMemo(
    () => (quadroAtual ? colunasDoQuadro(quadrosCfg.colunas, quadroAtual.id) : []),
    [quadroAtual, quadrosCfg.colunas],
  );
  // Quadro sem colunas próprias ainda: as 5 padrão (e nada de coluna_id no banco).
  const colunasQuadro = colunasDoAtual.length > 0 ? colunasDoAtual : undefined;
  const noQuadroAtual = useCallback((i: WorkItem) => {
    const e = i as WorkItemEquipe;
    if (!temQuadros) return true;
    if (!quadroAtual) return !e.quadro_id && !e.coluna_id && !e.coluna_retida_id;  // "sem quadro"
    if (e.quadro_id === quadroAtual.id) return true;
    return colunasDoAtual.some(c => c.id === e.coluna_id || c.id === e.coluna_retida_id);
  }, [temQuadros, quadroAtual, colunasDoAtual]);
  const byStatusQuadro = useMemo(
    () => (temQuadros ? bucketByStatus(items.filter(noQuadroAtual)) : byStatus),
    [temQuadros, items, noQuadroAtual, byStatus],
  );
  const byStatusRealQuadro = useMemo(
    () => (temQuadros ? bucketByStatus(hook.items.filter(noQuadroAtual)) : byStatusReal),
    [temQuadros, hook.items, noQuadroAtual, byStatusReal],
  );

  // Etapa 023 (cartão T13): o KPI "Atrasadas"/"Para hoje" é um BOTÃO de
  // recorte de prazo. Ele escreve no MESMO filtro da barra (`setDue`) — nada de
  // estado paralelo na tela — e clicar de novo devolve o recorte para 'all'.
  const recortePrazo: KpiDueRecorte | null =
    filtros.filters.due === 'overdue' || filtros.filters.due === 'today'
      ? filtros.filters.due
      : null;
  const alternarRecortePrazo = (due: KpiDueRecorte) =>
    filtros.setDue(recortePrazo === due ? 'all' : due);

  // Etapa 025 (D2): a densidade da FAIXA acompanha o modo — no Quadro ela é a
  // faixa compacta da imagem 05 (ganha altura para as colunas).
  const densidadeKpis: TasksDensity = mode === 'board' ? 'compact' : 'comfortable';

  // Contatos que aparecem nas tarefas carregadas: fonte local, sem query nova.
  const contactOptions = Array.from(
    new Map(
      hook.items
        .filter(i => i.contact !== null)
        .map(i => [i.contact!.id, { id: i.contact!.id, name: i.contact!.name ?? '' }])
    ).values()
  ).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  // Etapa 43: o subtítulo do cabeçalho mostra números reais em pt-BR (separador
  // de milhar) e com singular correto — "1 aberta", não "1 abertas".
  // Fase F (auditoria): "reais" é literal — o filtro não muda o cabeçalho.
  // Etapa 013 (plano, linha 251; imagem 05, linha 133): o subtítulo ganha a
  // chamada "Seu espaço de execução" na frente das duas contagens.
  const openCount = byStatusReal.backlog.length + byStatusReal.todo.length + byStatusReal.doing.length + byStatusReal.waiting.length;
  const subtitleAbertas = `${openCount.toLocaleString('pt-BR')} ${openCount === 1 ? 'aberta' : 'abertas'}`;
  const subtitleHoje = `${kpiReal.dueToday.toLocaleString('pt-BR')} para hoje`;
  const subtitulo = `Seu espaço de execução · ${subtitleAbertas} · ${subtitleHoje}`;

  // Flag de animacao de entrada: saiu da API do hook na etapa 18 e vive aqui.
  const hasMounted = useRef(false);
  useEffect(() => { hasMounted.current = true; }, []);

  // Etapa 79: com movimento reduzido a troca de modo nao anima — o AnimatePresence
  // continua montando/desmontando (o conteudo nao pode piscar), mas com 0s.
  const reduceMotion = useReducedMotion() ?? false;

  // Etapa 044 (refazer 2): tela estreita — o MESMO sinal que manda Prioridade e
  // Contato para o popover "Filtros". O setup dos testes responde `matches:false`,
  // então na suíte a barra larga é o padrão e o Quadro é o caso determinístico.
  const [estreito, setEstreito] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1024px)');
    const sync = () => setEstreito(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  /** No Quadro (faixa compacta) e em tela estreita os dois ocupam o popover. */
  const filtrosAgrupados = mode === 'board' || estreito;

  // Etapa 043 (refazer 2): id criado na captura que entra na lista com realce de
  // 1,2 s. O foco de volta ao campo é do próprio QuickAdd.
  const [destaqueId, setDestaqueId] = useState<string | null>(null);
  const destaqueTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (destaqueTimer.current !== null) window.clearTimeout(destaqueTimer.current);
  }, []);

  const handleToggleDone = useCallback(async (item: WorkItem) => {
    if (item.status === 'done') {
      await reopen(item);
      anunciar('Desfeito');
    } else {
      await complete(item);
      anunciar('Concluída');
    }
  }, [reopen, complete, anunciar]);

  // Etapa 26 (B3): abrir e fechar o Sheet mantém a URL em sincronia (`?task=<id>`).
  // Etapa 28/29/31: `focus` abre o Sheet já pedindo um campo — o motivo de espera
  // (portão do Aguardando) ou o alarme ("Escolher…" do RemindChip).
  const abrirSheet = useCallback((item: WorkItem, focus?: 'waiting_reason' | 'remind_at') => {
    setLinkConsumido(true);
    setSelectedItem(item);
    setFocusField(focus);
    const url = new URL(window.location.href);
    url.searchParams.set('task', item.id);
    window.history.replaceState(null, '', url.pathname + url.search);
  }, []);

  const fecharSheet = useCallback(() => {
    setLinkConsumido(true);
    setSelectedItem(null);
    setFocusField(undefined);
    const url = new URL(window.location.href);
    url.searchParams.delete('task');
    window.history.replaceState(null, '', url.pathname + url.search);
  }, []);

  // Etapa 77/78: "Movida para {coluna} ({n} de {limite})" — a contagem olha o
  // recorte real do alvo (a coluna com WIP duro é a que importa).
  const anunciarMovimento = useCallback((item: WorkItem, to: WorkItemStatus) => {
    const coluna = KANBAN_COLUMNS.find(c => c.status === to)?.label ?? to;
    const limite = WIP_LIMITS[to].hard;
    if (!limite) { anunciar(`Movida para ${coluna}`); return; }
    const n = Math.min(hook.items.filter(i => i.status === to && i.id !== item.id).length + 1, limite);
    anunciar(`Movida para ${coluna} (${n} de ${limite})`);
  }, [hook.items, anunciar]);

  // Etapa 29 (B2): mover para Aguardando nunca escreve direto — o motivo é
  // obrigatório, então o portão abre o Sheet pedindo (mesmo caminho do DnD).
  const handleMoveTo = useCallback((item: WorkItem, to: WorkItemStatus) => {
    if (to === 'waiting') { abrirSheet(item, 'waiting_reason'); return; }
    anunciarMovimento(item, to);
    void move(item, to);
  }, [move, abrirSheet, anunciarMovimento]);

  // O DnD do Quadro chama `onMove` direto: o mesmo aviso vale para as duas portas.
  const moverComAviso = useCallback((item: WorkItem, to: WorkItemStatus, opts?: MoveOpts) => {
    anunciarMovimento(item, to);
    void move(item, to, opts);
  }, [move, anunciarMovimento]);

  // A-04: perda com motivo. A fonte com lista de motivos (tabela `tarefas`) faz o
  // "Cancelar" abrir a escolha do motivo e mostra a coluna "Perdido / Cancelado";
  // a do Zapp cancela direto, como sempre.
  const pedeMotivo = usePedeMotivo();
  const queryClient = useQueryClient();
  const usuarioIdPerda = obterAdaptadorTarefas().useUsuarioId();
  const [cancelando, setCancelando] = useState<WorkItem | null>(null);
  const perdidosTodos = usePerdidos();
  const perdidos = useMemo(
    () => (perdidosTodos ? perdidosTodos.filter(noQuadroAtual) : undefined),
    [perdidosTodos, noQuadroAtual],
  );
  const pedirCancelar = useCallback((item: WorkItem) => {
    if (pedeMotivo) setCancelando(item);
    else void deleteItem(item);
  }, [pedeMotivo, deleteItem]);
  const confirmarCancelar = useCallback((item: WorkItem, motivo: string) => {
    setCancelando(null);
    hook.cancel(item, motivo)
      .then(() => queryClient.invalidateQueries({ queryKey: perdidosKey(usuarioIdPerda) }))
      .catch(() => { /* o hook já avisou e desfez o otimista */ });
  }, [hook, queryClient, usuarioIdPerda]);

  // A-03/A-05: no quadro de time o arrasto grava a coluna nova e troca o limite
  // pessoal de 3 pelo do quadro; sem colunas próprias (padrão) não há coluna_id
  // para gravar — o id da coluna padrão é o próprio status.
  const moverNoQuadro = useCallback((item: WorkItem, to: WorkItemStatus, opts?: MoveOpts) => {
    if (!opts) { moverComAviso(item, to); return; }
    const { coluna_id, limitePorPessoa: _limite, ...resto } = opts;
    moverComAviso(item, to, {
      ...resto,
      ...(colunasQuadro && coluna_id ? { coluna_id } : {}),
      ...(quadroAtual ? { limitePorPessoa: quadroAtual.limite_por_pessoa ?? null } : {}),
    });
  }, [moverComAviso, colunasQuadro, quadroAtual]);

  // Etapa 78: "Tarefa criada" cobre as três portas de captura (QuickAdd do
  // cabeçalho, da coluna e da Agenda).
  const criarComAviso = useCallback(async (input: WorkItemInput) => {
    // `createAndGetId` é o mesmo caminho do `create` (dedupe por `clientTaskId`),
    // só devolve o id — sem ele não há item novo para realçar.
    const novoId = await createAndGetId(input);
    anunciar('Tarefa criada');
    // Idempotência (IA-047): repetir um pedido em voo devolve `null`; aí não há
    // item NOVO entrando na Caixa de entrada e nada deve piscar.
    if (novoId) {
      setDestaqueId(novoId);
      if (destaqueTimer.current !== null) window.clearTimeout(destaqueTimer.current);
      destaqueTimer.current = window.setTimeout(() => setDestaqueId(null), 1200);
    }
  }, [createAndGetId, anunciar]);

  // A-05: o menu "Mover para" do cartão no quadro de time segue o limite do
  // quadro; na Lista e na Agenda ("Minhas tarefas") vale o pessoal de 3.
  const moverParaNoQuadro = useCallback((item: WorkItem, to: WorkItemStatus) => {
    if (!quadroAtual) { handleMoveTo(item, to); return; }
    if (to === 'waiting') { abrirSheet(item, 'waiting_reason'); return; }
    anunciarMovimento(item, to);
    void move(item, to, { limitePorPessoa: quadroAtual.limite_por_pessoa ?? null });
  }, [quadroAtual, handleMoveTo, abrirSheet, anunciarMovimento, move]);

  // A-03: o "+" da coluna de entrada do quadro de time cria a tarefa NAQUELE quadro.
  const criarNoQuadro = useCallback((input: WorkItemInput) => {
    if (!quadroAtual) return criarComAviso(input);
    const status = input.status ?? 'backlog';
    return criarComAviso({
      ...input,
      quadroId: quadroAtual.id,
      colunaId: colunasQuadro?.find(c => c.status === status)?.id ?? null,
    });
  }, [criarComAviso, quadroAtual, colunasQuadro]);

  // Etapa 28: o DnD cai no mesmo portão quando solta em Aguardando sem motivo.
  const handleRequestWaitingReason = useCallback((item: WorkItem) => {
    abrirSheet(item, 'waiting_reason');
  }, [abrirSheet]);

  // Etapa 32: clique no contato do item abre a conversa no inbox — mesmo
  // mecanismo do produto (`open-contact-chat`, escutado em useRealtimeInbox).
  const handleOpenContact = useCallback((item: WorkItem) => {
    const contactId = item.contact?.id;
    if (contactId) openContactChat(contactId);
  }, []);

  // Etapas 30/31: ações do kebab e do RemindChip ligadas às mutations do hook.
  const handleComplete = useCallback((item: WorkItem) => {
    void complete(item).then(() => anunciar('Concluída'));
  }, [complete, anunciar]);
  const handleReopen = useCallback((item: WorkItem) => {
    void reopen(item).then(() => anunciar('Desfeito'));
  }, [reopen, anunciar]);
  const handleSnooze = useCallback((item: WorkItem, minutes: number | 'tomorrow9') => { void snooze(item, minutes); }, [snooze]);
  const handleClearReminder = useCallback((item: WorkItem) => { void setReminder(item, null); }, [setReminder]);
  const handleOpenReminder = useCallback((item: WorkItem) => { abrirSheet(item, 'remind_at'); }, [abrirSheet]);

  // Etapa 77: os 7 atalhos do módulo vivem no registry global
  // (`useGlobalKeyboardShortcuts` + `defaultShortcuts`), com escopo
  // `view === 'tasks'` e guarda de input. Aqui só chega o comando,
  // pelo evento `tasks-shortcut` — o módulo não instala listener de teclado.
  const aplicarAtalho = useCallback((id: string, key?: string) => {
    // `tasks-focus-quickadd` (tecla `N`) NÃO é tratado aqui: desde a etapa 014
    // o comando abre o modal de criação pelo `TasksUiContext`, e quem está
    // dentro do provedor é o `TasksHeaderMenu` (este módulo monta o provedor,
    // então não lê o próprio contexto).
    if (id === 'tasks-mode') {
      setMode(key === '2' ? 'board' : key === '3' ? 'agenda' : 'list');
      return;
    }
    if (id === 'tasks-search') {
      document.querySelector<HTMLInputElement>('[aria-label="Buscar tarefa"]')?.focus();
      return;
    }
    // `E`/`X`/`Delete` agem no card com foco (o mesmo contrato do próprio card).
    const idDoCard = (document.activeElement as HTMLElement | null)
      ?.closest?.('[data-testid="work-item-card"]')?.getAttribute('data-item-id');
    const item = idDoCard ? hook.items.find(i => i.id === idDoCard) ?? null : null;
    if (!item) return;
    if (id === 'tasks-open-sheet') abrirSheet(item);
    if (id === 'tasks-complete') void handleToggleDone(item);
    if (id === 'tasks-cancel') pedirCancelar(item);
  }, [hook.items, abrirSheet, handleToggleDone, pedirCancelar]);

  // O handler fica numa ref para o listener não se remontar a cada render e sair
  // das deps do efeito (mesmo padrão do registry), sem `useEffect` + `setState`.
  const atalhoRef = useRef(aplicarAtalho);
  useEffect(() => { atalhoRef.current = aplicarAtalho; });
  useEffect(() => {
    const aoAtalhar = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; key?: string }>).detail;
      if (detail?.id) atalhoRef.current(detail.id, detail.key);
    };
    document.addEventListener('tasks-shortcut', aoAtalhar);
    return () => document.removeEventListener('tasks-shortcut', aoAtalhar);
  }, []);

  // Etapa 27: F5 com `?task=<id>` reabre o Sheet. Derivado (não é efeito):
  // o item vem da URL e some assim que o usuário fecha o Sheet.
  const itemDoLink = !linkConsumido && idNaUrl
    ? hook.items.find(i => i.id === idNaUrl) ?? null
    : null;
  const itemAberto = selectedItem ?? itemDoLink;

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <AlertTriangle className="h-8 w-8 text-[hsl(var(--destructive-text))]" />
        <p className="text-sm text-muted-foreground">Não foi possível carregar suas tarefas</p>
        <button type="button" onClick={() => hook.refetch()} className="text-sm text-primary hover:underline">Tentar novamente</button>
      </div>
    );
  }

  return (
    <TasksUiProvider>
    {/* E15: tasks é layout:'full' (o ViewContainer não envolve com o gutter),
        então o módulo aplica o próprio — px-4/pt-2 no celular, como o
        compactGutter, e --layout-gutter a partir de md. */}
    <div
      data-testid="tasks-module"
      className="flex flex-col h-full gap-4 px-4 pt-2 md:px-[var(--layout-gutter)] md:pt-[var(--layout-gutter)]"
    >
      {/* Etapa 78: região viva única do módulo — narra criar, concluir, mover e
          desfazer sem roubar o foco de quem usa leitor de tela. */}
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="tasks-live"
      >
        {anuncio}
      </div>
      <PageHeader
        variant="plain"
        title="Tarefas"
        subtitle={subtitulo}
        actions={<TasksHeaderMenu />}
        breadcrumbs={[{ label: 'Início', href: '/' }, { label: 'Tarefas' }]}
      />

      {/* KPIs (etapa 44: 5 cards de 88px no padrão ContactKpiCard; etapa 023:
          clicáveis; etapa 025: faixa compacta no Quadro; etapa 027: esqueleto
          com a mesma grade enquanto o dado não chega) */}
      {isLoading ? (
        <TasksKpiStripSkeleton density={densidadeKpis} />
      ) : (
        <TasksKpiStrip
          kpis={{ ...kpiData, doingCount: doingReal }}
          density={densidadeKpis}
          activeDue={recortePrazo}
          onToggleDue={alternarRecortePrazo}
          onOpenBoard={() => setMode('board')}
        />
      )}

      {/* QuickAdd (etapa 57: a Agenda tem o seu, com o dia selecionado) */}
      {mode !== 'agenda' && mode !== 'regras' && mode !== 'robos' && (
        <div data-testid="tasks-capture-row" className="flex flex-col gap-2 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1">
            <QuickAdd ref={quickAddRef} onAdd={criarComAviso} defaultStatus="backlog" />
          </div>
          <label className="flex h-12 shrink-0 items-center gap-2 rounded-xl border border-border bg-input px-3 text-[13px]">
            <Switch checked={filtros.filters.done} onCheckedChange={filtros.toggleDone} aria-label="Mostrar concluídas" />
            Mostrar concluídas
          </label>
        </div>
      )}

      {/* Toolbar (etapa 044, refazer 2): modos à esquerda; busca, Prioridade,
          Contato e Filtros à direita (`ml-auto`). No Quadro e em tela estreita,
          Prioridade e Contato entram no popover "Filtros" (imagem 05). */}
      <div className="flex items-center gap-3 flex-wrap">
        <ModeSwitcher mode={mode} onChange={setMode} modos={modosVisiveis} />
        {mode !== 'regras' && mode !== 'robos' && (
        <div data-testid="tasks-filter-bar-slot" className="ml-auto flex min-w-0 items-center">
        <TasksFilterBar
          filters={filtros.filters}
          searchText={filtros.textoDaBusca}
          contactOptions={contactOptions}
          onSearch={filtros.setSearch}
          onPrio={filtros.setPrio}
          onContact={filtros.setContact}
          onToggleAlarm={filtros.toggleAlarm}
          onToggleDone={filtros.toggleDone}
          onClear={filtros.clear}
          isActive={filtros.isActive}
          showDoneToggle={mode === 'agenda'}
          agruparPrioContato={filtrosAgrupados}
        />
        </div>
        )}
      </div>

      {/* Conteúdo com troca de modo */}
      <AnimatePresence mode="wait">
        <motion.div
          key={mode}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.12 }}
          data-testid="tasks-mode-content"
          className="flex-1 min-h-0 overflow-auto pb-4 md:pb-[var(--layout-gutter)]"
        >
          {mode === 'list' && (
            <TasksListMode
              byDue={byDue}
              isLoading={isLoading}
              searchQuery={filtros.filters.q}
              filtersActive={filtros.isActive}
              onOpen={abrirSheet}
              onToggleDone={handleToggleDone}
              onMoveTo={handleMoveTo}
              onDelete={pedirCancelar}
              onClearFilter={filtros.clear}
              hasMounted={hasMounted}
              doingCount={doingReal}
              onOpenContact={handleOpenContact}
              onRequestWaitingReason={handleRequestWaitingReason}
              onComplete={handleComplete}
              onReopen={handleReopen}
              onSnooze={handleSnooze}
              onClearReminder={handleClearReminder}
              onOpenReminder={handleOpenReminder}
              destaqueId={destaqueId}
            />
          )}
          {mode === 'board' && temQuadros && (
            <div className="mb-2 flex w-full min-w-0 items-center" data-testid="board-quadro-row">
              <QuadroSelector
                quadros={quadrosCfg.quadros}
                valor={quadroAtual ? chaveDoQuadro(quadroAtual) : CHAVE_SEM_QUADRO}
                onChange={trocarQuadro}
              />
            </div>
          )}
          {mode === 'board' && (
            <TasksBoardMode
              key={quadroAtual?.id ?? CHAVE_SEM_QUADRO}
              byStatus={byStatusQuadro}
              byStatusFull={byStatusRealQuadro}
              isLoading={isLoading || quadrosCfg.carregando}
              doingCount={quadroAtual ? undefined : doingReal}
              colunas={colunasQuadro}
              {...(quadroAtual ? { limitePorPessoa: quadroAtual.limite_por_pessoa ?? null } : {})}
              onMove={moverNoQuadro}
              onMoveTo={moverParaNoQuadro}
              onRequestWaitingReason={handleRequestWaitingReason}
              onReorder={reorder}
              onOpen={abrirSheet}
              onDelete={pedirCancelar}
              onCreate={criarNoQuadro}
              perdidos={perdidos}
              onOpenContact={handleOpenContact}
              onComplete={handleComplete}
              onReopen={handleReopen}
              onSnooze={handleSnooze}
              onClearReminder={handleClearReminder}
              onOpenReminder={handleOpenReminder}
            />
          )}
          {mode === 'agenda' && (
            <TasksAgendaMode
              items={items}
              overdue={byDue.overdue}
              isLoading={isLoading}
              onCreate={criarComAviso}
              quickAddRef={quickAddRef}
              onOpen={abrirSheet}
              onToggleDone={handleToggleDone}
              onMoveTo={handleMoveTo}
              onDelete={pedirCancelar}
              doingCount={doingReal}
              onOpenContact={handleOpenContact}
              onRequestWaitingReason={handleRequestWaitingReason}
              onComplete={handleComplete}
              onReopen={handleReopen}
              onSnooze={handleSnooze}
              onClearReminder={handleClearReminder}
              onOpenReminder={handleOpenReminder}
            />
          )}
          {mode === 'regras' && (
            // O time vem do quadro à vista: regra mora em `regras_tarefa.time_id`
            // e `tarefas_pode_configurar` pergunta por time. Sem quadro escolhido
            // o `timeId` é null — a view lista sem permitir criar, porque a RPC
            // recusaria com `time_obrigatorio`.
            <RegrasTarefaView timeId={quadroAtual?.time_id ?? null} />
          )}
          {mode === 'robos' && (
            // Robô é por QUADRO (a policy `tarefa_robos_ler` exige quadro), então
            // sem quadro à vista a lista vem vazia e explicando o que fazer.
            <RobosTarefaView
              quadroId={quadroAtual?.id ?? null}
              timeId={quadroAtual?.time_id ?? null}
              sistema={quadroAtual?.sistema ?? ''}
              colunas={colunasDoAtual}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <CancelarTarefaDialog item={cancelando} onConfirmar={confirmarCancelar} onFechar={() => setCancelando(null)} />

      {/* Etapa 26 (B3): clicar no card abre o Sheet de edição */}
      <WorkItemSheet
        item={itemAberto}
        open={itemAberto !== null}
        onOpenChange={(o) => { if (!o) fecharSheet(); }}
        onSave={(it, patch) => hook.update(it.id, patch)}
        onMove={(it, to, waitingReason) => move(it, to, waitingReason ? { waitingReason } : undefined)}
        onSnooze={(it, minutes) => { void hook.snooze(it, minutes); }}
        onSetReminder={(it, iso) => { void hook.setReminder(it, iso); }}
        onCancel={pedirCancelar}
        contactOptions={contactOptions}
        doingCount={doingReal}
        focusField={focusField}
      />

      {/* Etapa 154: modal "Nova tarefa" — montado sob demanda quando
          `modalOpen`, aberto pelo botão do cabeçalho, pela tecla N e (adiante)
          pelo menu das colunas. */}
      <NewTaskModal />
    </div>
    </TasksUiProvider>
  );
}
