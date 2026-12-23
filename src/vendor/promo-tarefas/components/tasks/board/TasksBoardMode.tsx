import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DragDropContext, type DropResult } from '@hello-pangea/dnd';
import { toast } from 'sonner';
import { BoardColumn }      from './BoardColumn';
import type { WorkItem, WorkItemStatus } from '../../../hooks/tasks/workItem.types';
import type { WorkItemInput, MoveOpts } from '../../../hooks/tasks/useMyWorkItems';
import { KANBAN_COLUMNS } from '../../../hooks/tasks/workItem.types';
import { agruparPorColuna, type ColunaConfig } from '../../../hooks/tasks/colunasPorTime';
import type { WorkItemEquipe } from '../../../hooks/tasks/workItemExtra.types';
import { resolveDragEnd, type DragEndResolution } from './resolveDragEnd';
import { colunasPadraoTrilho, colunaVizinha, resolverMoverPorTeclado, bordasDeRolagem } from './boardInteracao';
import { useNarrowViewport, usePointerCoarse, usePressaoLonga } from '../shared/pointerMedia';
import type { WorkItemCardActions } from '../shared/cardActions';

interface Props extends WorkItemCardActions {
  byStatus: Record<WorkItemStatus, WorkItem[]>;
  isLoading: boolean;
  /** Fase F (auditoria): contagem REAL de "Fazendo" (lista não filtrada) — é ela
   *  que vale para a trava de WIP. Sem a prop, cai na própria coluna visível. */
  doingCount?: number;
  /** R2-MOD-055 (#423): as colunas SEM o recorte do filtro (lista completa do
   *  hook). Sem ela o arrasto usa o índice do recorte visível, que a persistência
   *  reusa na coluna inteira — o item cai onde o usuário não soltou. */
  byStatusFull?: Record<WorkItemStatus, WorkItem[]>;
  /** A-02: as colunas do quadro do time, na ordem; sem a prop (ou time sem
   *  configuração ainda), as 5 colunas padrão de sempre (`colunasPadraoTrilho`). */
  colunas?: ColunaConfig[];
  /** A-05: presente = quadro de time — o limite pessoal de 3 sai e vale o
   *  `limite_por_pessoa` do quadro (nulo = sem teto por pessoa). Ausente =
   *  quadro pessoal, com o limite de 3 de sempre. */
  limitePorPessoa?: number | null;
  onMove: (item: WorkItem, to: WorkItemStatus, opts?: MoveOpts) => void;
  /** Etapa 29: o kebab/menu do card passa pelo portão do Aguardando. */
  onMoveTo?: (item: WorkItem, to: WorkItemStatus) => void;
  /** Etapa 28: DnD para Aguardando sem motivo abre o Sheet pedindo o motivo. */
  onRequestWaitingReason?: (item: WorkItem) => void;
  onReorder: (positions: Array<{ id: string; position: number }>) => void;
  onOpen: (item: WorkItem) => void;
  onDelete: (item: WorkItem) => void;
  onCreate: (input: WorkItemInput) => Promise<void>;
  /** A-04: canceladas dos últimos 30 dias, com o motivo. Ausente = sem a faixa (Zapp). */
  perdidos?: WorkItem[];
}

/** Etapa 099/A-02: rótulo CURTO da aba — o abreviado de sempre nas 5 colunas
 *  padrão (`coluna.id === coluna.status`); nas colunas próprias do time, o nome
 *  configurado (ainda sem abreviação própria). */
function rotuloCurtoDaColuna(coluna: ColunaConfig): string {
  if (coluna.id === coluna.status) {
    return KANBAN_COLUMNS.find(c => c.status === coluna.status)?.shortLabel ?? coluna.nome;
  }
  return coluna.nome;
}

/** Ids da relação ABA (`tab`) → painel (`tabpanel`) da tela estreita. */
const ID_PAINEL_ABAS = 'board-tabpanel';
const idDaAba = (colunaId: string) => `board-tab-${colunaId}`;


export function TasksBoardMode({
  byStatus, isLoading, doingCount, byStatusFull, colunas: colunasProp, limitePorPessoa, onMove, onMoveTo, onRequestWaitingReason, onReorder, onOpen, onDelete, onCreate,
  onOpenContact, onComplete, onReopen, onSnooze, onClearReminder, onOpenReminder, perdidos,
}: Props) {
  const [verPerdidos, setVerPerdidos] = useState(false);
  // A-02: sem `colunas` (time ainda sem quadro próprio) usa as 5 padrão — mesmo
  // id do status de sempre, então todo o resto do componente (abas, atalhos de
  // teclado, droppableId) continua se comportando EXATAMENTE como antes da etapa.
  const colunasEfetivas = useMemo(() => colunasProp ?? colunasPadraoTrilho(), [colunasProp]);
  const todosOsItens = useMemo(() => Object.values(byStatus).flat() as WorkItemEquipe[], [byStatus]);
  const todosOsItensCompletos = useMemo(
    () => byStatusFull ? (Object.values(byStatusFull).flat() as WorkItemEquipe[]) : undefined,
    [byStatusFull],
  );
  const agrupado = useMemo(
    () => agruparPorColuna(todosOsItens, colunasEfetivas),
    [todosOsItens, colunasEfetivas],
  );
  const porColuna = agrupado.porColuna;
  // A-05: cartões que a regra criou com a coluna pedida cheia ficam fora das
  // colunas (coluna_retida_id); aparecem numa faixa própria, nunca somem.
  const retidos = useMemo(() => agrupado.semColuna.filter(i => i.coluna_retida_id), [agrupado]);
  const porColunaCompleta = useMemo(
    () => todosOsItensCompletos ? agruparPorColuna(todosOsItensCompletos, colunasEfetivas).porColuna : undefined,
    [todosOsItensCompletos, colunasEfetivas],
  );
  const doingTotal = doingCount ?? colunasEfetivas
    .filter(c => c.status === 'doing')
    .reduce((n, c) => n + (porColuna[c.id]?.length ?? 0), 0);
  // Etapa 52 (B8): guarda de onde o arrasto COMECOU — sem isso a coluna "Fazendo"
  // cheia bloqueia ate a reorganizacao dela mesma.
  const [dragSourceColunaId, setDragSourceColunaId] = useState<string | null>(null);
  // Etapa 83: coluna que levou o tranco do último drop recusado por limite cheio.
  const [colunaTremendo, setColunaTremendo] = useState<string | null>(null);
  const tremorTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (tremorTimer.current !== null) window.clearTimeout(tremorTimer.current);
  }, []);

  /** Dá o tranco curto na coluna de destino e o desfaz sozinho (o drop não move nada). */
  const tremerColuna = useCallback((alvo: string) => {
    setColunaTremendo(alvo);
    if (tremorTimer.current !== null) window.clearTimeout(tremorTimer.current);
    tremorTimer.current = window.setTimeout(() => setColunaTremendo(null), 600);
  }, []);
  // Etapa 81: no ponteiro grosso o arrasto sai de cena e o `MoveToMenu` do card
  // assume; na tela estreita (etapa 099) as ABAS no topo conduzem as colunas.
  const dragDesligado = usePointerCoarse();
  const telaEstreita  = useNarrowViewport();
  const pressaoArrasto = usePressaoLonga();
  // Etapa 093: o toggle "Concluídas" mostra/oculta a COLUNA Concluído do Quadro
  // (o switch "Mostrar concluídas" da barra de filtros corta os ITENS, não a
  // coluna). Nasce ligado — o Quadro sempre mostrou as cinco colunas.
  const [mostrarConcluidas, setMostrarConcluidas] = useState(true);
  const colunasVisiveis = mostrarConcluidas
    ? colunasEfetivas
    : colunasEfetivas.filter(c => c.status !== 'done');
  const trilhoRef     = useRef<HTMLDivElement>(null);
  const abasRef       = useRef<HTMLDivElement>(null);
  const [colunaVisivel, setColunaVisivel] = useState(0);
  // Etapa 098: sombras das bordas — só onde ainda há conteúdo escondido.
  const [bordas, setBordas] = useState({ esq: false, dir: false });

  /** Mede as sombras de borda sem depender de um scroll do usuário. */
  const atualizarBordas = useCallback(() => {
    const trilho = trilhoRef.current;
    if (!trilho) return;
    setBordas(bordasDeRolagem(trilho));
  }, []);

  useEffect(() => {
    atualizarBordas();
    const trilho = trilhoRef.current;
    const aoRedimensionar = () => atualizarBordas();
    window.addEventListener('resize', aoRedimensionar);
    const Observador = typeof ResizeObserver === 'undefined' ? null : ResizeObserver;
    const observador = trilho && Observador ? new Observador(aoRedimensionar) : null;
    if (trilho && observador) observador.observe(trilho);
    return () => {
      window.removeEventListener('resize', aoRedimensionar);
      observador?.disconnect();
    };
  }, [atualizarBordas]);

  /**
   * Etapa 099: troca a coluna à vista na tela estreita (clique/teclado nas
   * abas). Não é mais rolagem: o trilho deixa de ser carrossel, então a aba
   * ativa É a coluna montada. O foco segue a aba escolhida (roving tabIndex).
   */
  const irParaColuna = useCallback((indice: number) => {
    setColunaVisivel(indice);
    abasRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[indice]?.focus();
  }, []);

  /**
   * Etapa 099: setas/Home/End andam entre as abas — o padrão de `tablist`
   * (a aba ativa é a única parada do Tab; andar é pela seta).
   */
  const aoTecladoDasAbas = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const total = colunasVisiveis.length;
    const atual = Math.min(colunaVisivel, total - 1);
    let destino: number | null = null;
    if (e.key === 'ArrowRight') destino = (atual + 1) % total;
    else if (e.key === 'ArrowLeft') destino = (atual - 1 + total) % total;
    else if (e.key === 'Home') destino = 0;
    else if (e.key === 'End') destino = total - 1;
    if (destino === null) return;
    e.preventDefault();
    irParaColuna(destino);
  }, [colunaVisivel, colunasVisiveis.length, irParaColuna]);

  // Etapa 87: a decisão do arrasto (portão do Aguardando + trava de WIP 3/3) saiu
  // daqui para `resolveDragEnd` (função pura, em .ts); este handler só interpreta.
  //
  // Etapa 097: o teclado (Alt+←/→) passa pela MESMA decisão — `aplicarDecisao` é o
  // único lugar que interpreta, então teclado e arrasto não podem divergir.
  const aplicarDecisao = useCallback((decisao: DragEndResolution | null, alvoTranco?: string) => {
    if (!decisao) return;
    switch (decisao.action) {
      case 'reorder':
        onReorder(decisao.positions);
        return;
      case 'need_reason':
        // Etapa 28 (B2): Aguardando sem motivo não escreve no banco — abre o Sheet
        // já pedindo o motivo (o card volta à origem por conta da lib).
        onRequestWaitingReason?.(decisao.item);
        return;
      case 'blocked': {
        // Etapa 83: o card volta à origem (a lib cancela o drop) e a coluna de
        // destino leva o tranco curto — a borda avisa mesmo sem animação.
        if (decisao.reason === 'wip_full') {
          toast.error('Fazendo está cheio (máx. 3). Conclua um item antes.');
        } else if (decisao.reason === 'coluna_cheia') {
          // A-02: teto próprio da coluna do time (`limite_cartoes`), distinto do
          // teto global de "Fazendo" — mesma UX de tranco + aviso.
          const nome = colunasEfetivas.find(c => c.id === alvoTranco)?.nome ?? 'a coluna';
          toast.error(`${nome} está cheia. Conclua um item antes.`);
        } else if (decisao.reason === 'limite_por_pessoa') {
          // A-05: teto por pessoa do QUADRO (não o pessoal de 3).
          toast.error(`Limite do quadro: ${limitePorPessoa} em andamento por pessoa. Conclua um antes.`);
        } else {
          return;
        }
        if (alvoTranco) tremerColuna(alvoTranco);
        return;
      }
      case 'move':
        // etapa 15: leva o indice de destino para persistir a ordem das duas colunas
        onMove(decisao.item, decisao.to, decisao.opts);
        return;
    }
  }, [colunasEfetivas, limitePorPessoa, onMove, onRequestWaitingReason, onReorder, tremerColuna]);

  const handleDragEnd = useCallback((result: DropResult) => {
    setDragSourceColunaId(null);
    aplicarDecisao(
      resolveDragEnd(result, colunasEfetivas, porColuna, doingCount, porColunaCompleta, limitePorPessoa),
      result.destination?.droppableId,
    );
  }, [aplicarDecisao, colunasEfetivas, porColuna, porColunaCompleta, doingCount, limitePorPessoa]);

  /**
   * Etapa 097 — teclado do Quadro. Com o foco num cartão: ←/→ andam entre
   * colunas (pulando as vazias), ↑/↓ andam entre os cartões da coluna,
   * Alt+←/→ movem o cartão pela decisão de sempre e Enter é do próprio card
   * (`WorkItemCard` já abre no Enter). Com um arrasto em curso quem conduz as
   * setas é a própria lib de DnD, então aqui o handler se retira.
   */
  const handleTeclado = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    const trilho = trilhoRef.current;
    if (!trilho || dragSourceColunaId) return;
    const foco = e.target as HTMLElement;
    const cartao = foco.closest?.('[data-item-id]') as HTMLElement | null;
    // só o próprio cartão conduz: seta dentro do kebab/checkbox é daquele controle
    if (!cartao || cartao !== foco) return;
    const colunaId = cartao.closest('[data-coluna-id]')?.getAttribute('data-coluna-id');
    if (!colunaId) return;
    const daColuna = (id: string) =>
      Array.from(trilho.querySelectorAll<HTMLElement>(`[data-coluna-id="${id}"] [data-item-id]`));
    const cartoes = daColuna(colunaId);
    const indice = cartoes.indexOf(cartao);
    const passo: -1 | 1 | 0 = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;

    if (passo !== 0 && e.altKey) {
      const vizinha = colunaVizinha(colunasEfetivas, colunaId, passo);
      if (!vizinha) return;
      e.preventDefault();
      const item = (porColuna[colunaId] ?? []).find(it => it.id === cartao.getAttribute('data-item-id'));
      if (!item) return;
      aplicarDecisao(
        resolverMoverPorTeclado(item, vizinha, colunasEfetivas, porColuna, doingCount, porColunaCompleta, limitePorPessoa),
        vizinha.id,
      );
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const destino = cartoes[indice + (e.key === 'ArrowDown' ? 1 : -1)];
      if (!destino) return;
      e.preventDefault();
      destino.focus();
      return;
    }

    if (passo !== 0) {
      let c = colunaVizinha(colunasEfetivas, colunaId, passo);
      while (c) {
        const alvo = daColuna(c.id);
        if (alvo.length) {
          e.preventDefault();
          alvo[Math.min(indice, alvo.length - 1)].focus();
          return;
        }
        c = colunaVizinha(colunasEfetivas, c.id, passo);
      }
    }
  }, [aplicarDecisao, colunasEfetivas, porColuna, porColunaCompleta, doingCount, limitePorPessoa, dragSourceColunaId]);

  const ultimaColuna = colunasVisiveis.length - 1;
  // Etapa 099: com o toggle "Concluídas" desligado a faixa encurta — a coluna à
  // vista nunca pode passar da última aba.
  const colunaAtiva = Math.min(colunaVisivel, ultimaColuna);
  // Na tela estreita o trilho monta UMA coluna — a da aba ativa. Daí para cima
  // valem as cinco: quem decide quantas caem por linha é a grade (md/lg/xl).
  const colunasNoTrilho = telaEstreita ? [colunasVisiveis[colunaAtiva]] : colunasVisiveis;

  return (
    <DragDropContext
      onDragEnd={handleDragEnd}
      onDragStart={start => setDragSourceColunaId(start.source.droppableId)}
      dragHandleUsageInstructions="Pressione espaço para pegar a tarefa, use as setas para movê-la e espaço de novo para soltar. Esc cancela o movimento."
    >
      <div className="flex w-full min-w-0 flex-col h-full min-h-0 gap-2">
        {/* Etapas 092/093: o toggle "Concluídas" do Quadro. Ligado (padrão) a
            coluna Concluído aparece; desligado ela sai do trilho. É diferente do
            switch "Mostrar concluídas" da barra de filtros, que corta os ITENS da
            consulta — aqui o que muda é a COLUNA. Sem "ordenar coluna": a posição
            manual e a ordem por data de conclusão são as decisões de
            docs/design/TAREFAS_QUADRO_STATUS.md. */}
        <div className="flex w-full min-w-0 items-center justify-end gap-2" data-testid="board-toolbar">
          <button
            type="button"
            data-testid="board-done-toggle"
            aria-pressed={mostrarConcluidas}
            onClick={() => { setMostrarConcluidas(v => !v); setColunaVisivel(0); }}
            className={`min-h-10 min-w-10 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
              mostrarConcluidas
                ? 'border-primary/40 bg-primary/10 text-foreground'
                : 'border-border/70 text-muted-foreground hover:bg-muted'
            }`}
          >
            Concluídas
          </button>
        </div>

        {retidos.length > 0 && (
          <div
            data-testid="board-retidos"
            role="region"
            aria-label="Aguardando vaga na coluna"
            className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-lg border border-dashed border-border/70 px-3 py-2 text-xs"
          >
            <span className="font-medium text-muted-foreground">
              Aguardando vaga ({retidos.length.toLocaleString('pt-BR')}):
            </span>
            {retidos.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpen(item)}
                title={`Pedido para ${colunasEfetivas.find(c => c.id === item.coluna_retida_id)?.nome ?? 'uma coluna cheia'}`}
                className="min-h-9 rounded-md border border-border/70 px-2 text-left hover:bg-muted"
              >
                {item.title}
              </button>
            ))}
          </div>
        )}

        {/* Etapa 099: abaixo de 768px as cinco colunas viram UMA coluna por vez e
            a troca é por estas abas (D1: Quadro por estado). `flex-wrap` é de
            propósito: a faixa quebra linha em vez de ganhar rolagem lateral, e é
            ela quem substitui as antigas setas e os dots do carrossel. */}
        {telaEstreita && (
          <div
            ref={abasRef}
            role="tablist"
            aria-label="Estados do Quadro"
            data-testid="board-tabs"
            onKeyDown={aoTecladoDasAbas}
            className="flex w-full min-w-0 flex-wrap items-center gap-1"
          >
            {colunasVisiveis.map((coluna, i) => {
              const ativa = i === colunaAtiva;
              return (
                <button
                  key={coluna.id}
                  type="button"
                  role="tab"
                  id={idDaAba(coluna.id)}
                  aria-selected={ativa}
                  aria-controls={ID_PAINEL_ABAS}
                  tabIndex={ativa ? 0 : -1}
                  onClick={() => irParaColuna(i)}
                  className={`min-h-9 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    ativa
                      ? 'border-primary/40 bg-primary/10 text-foreground'
                      : 'border-border/70 text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {rotuloCurtoDaColuna(coluna)}
                </button>
              );
            })}
          </div>
        )}

        {/* Etapa 098: o trilho embrulhado pelas sombras de borda — elas marcam onde
            ainda ha coluna escondida. Etapa 099: o trilho deixou de ser carrossel
            (`overflow-x-auto`/snap saíram) e virou GRELHA — 1 coluna por vez na
            tela estreita e, de 768px para cima, 2/3/5 faixas que quebram linha em
            vez de rolar de lado. As sombras seguem medidas como rede de
            segurança: só aparecem se algo voltar a transbordar na horizontal. */}
        <div className="relative flex-1 min-h-0 flex w-full min-w-0">
          {bordas.esq && (
            <div
              data-testid="board-scroll-shadow-left"
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-background to-transparent"
            />
          )}
          {bordas.dir && (
            <div
              data-testid="board-scroll-shadow-right"
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-background to-transparent"
            />
          )}
          <div
            ref={trilhoRef}
            onScroll={atualizarBordas}
            onKeyDown={handleTeclado}
            data-testid="board-track"
            id={telaEstreita ? ID_PAINEL_ABAS : undefined}
            role={telaEstreita ? 'tabpanel' : undefined}
            aria-labelledby={telaEstreita ? idDaAba(colunasVisiveis[colunaAtiva].id) : undefined}
            className="grid w-full min-w-0 flex-1 gap-3 h-full min-h-0 pb-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 md:content-start md:overflow-y-auto"
          >
          {colunasNoTrilho.map(coluna => (
            <BoardColumn
              key={coluna.id}
              coluna={coluna}
              items={porColuna[coluna.id] ?? []}
              isLoading={isLoading}
              doingCount={doingTotal}
              dragSourceColunaId={dragSourceColunaId}
              dragDisabled={dragDesligado}
              pressaoArrasto={pressaoArrasto}
              shake={colunaTremendo === coluna.id}
              onOpen={onOpen}
              onMoveTo={(it, to) => (onMoveTo ?? onMove)(it, to)}
              onDelete={onDelete}
              onCreate={coluna.status === 'backlog' ? onCreate : undefined}
              onOpenContact={onOpenContact}
              onRequestWaitingReason={onRequestWaitingReason}
              onComplete={onComplete}
              onReopen={onReopen}
              onSnooze={onSnooze}
              onClearReminder={onClearReminder}
              onOpenReminder={onOpenReminder}
            />
          ))}
          </div>
        </div>

        {/* A-04: "Perdido / Cancelado" recolhida, fora do arrasto (cancelar é pelo
            botão, com motivo). Últimos 30 dias, com o motivo no cartão. */}
        {perdidos && (
          <section data-testid="board-perdidos" aria-label="Perdido / Cancelado" className="w-full min-w-0 rounded-lg border border-border/70">
            <button
              type="button"
              data-testid="board-perdidos-toggle"
              aria-expanded={verPerdidos}
              onClick={() => setVerPerdidos(v => !v)}
              className="flex min-h-9 w-full items-center justify-between px-3 text-xs font-medium text-muted-foreground hover:bg-muted"
            >
              <span>Perdido / Cancelado — últimos 30 dias ({perdidos.length.toLocaleString('pt-BR')})</span>
              <span aria-hidden>{verPerdidos ? '▾' : '▸'}</span>
            </button>
            {verPerdidos && (
              <ul className="flex flex-col gap-1 px-3 pb-2">
                {perdidos.length === 0 && <li className="text-xs text-muted-foreground">Nada perdido nos últimos 30 dias.</li>}
                {perdidos.map(item => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(item)}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-xs hover:bg-muted"
                    >
                      <span className="min-w-0 truncate line-through">{item.title}</span>
                      <span data-testid="board-perdido-motivo" className="shrink-0 rounded border border-border/70 px-1.5 text-2xs text-muted-foreground">
                        {(item as WorkItemEquipe).motivo_cancelamento ?? 'sem motivo'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </DragDropContext>
  );
}
