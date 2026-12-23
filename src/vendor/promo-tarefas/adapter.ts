/**
 * Contrato entre o módulo promo-tarefas e o sistema que o hospeda.
 *
 * Nenhum arquivo do módulo importa Supabase (nem cliente, nem tipos gerados):
 * tudo o que toca o banco passa pela `FonteDeTarefas` deste arquivo. Cada
 * sistema registra o seu adaptador uma vez, na entrada do app:
 *
 *   registrarAdaptadorTarefas({
 *     fonte: criarFonteConversationTasks(supabase),   // ou a fonte da tabela `tarefas`
 *     useUsuarioId: () => useAuth().profile?.id ?? '',
 *     ...
 *   });
 *
 * As partes opcionais (contatos, navegação, cabeçalho, log, notificações) têm
 * um padrão neutro: sem elas o módulo funciona, só não mostra o que depende
 * delas (ex.: sem `contatos`, a busca de contato fica vazia).
 */
import type { ComponentType, ReactNode } from 'react';
import type { WorkItemContact } from './hooks/tasks/workItem.types';
import type { ConfigQuadros } from './hooks/tasks/colunasPorTime';

// ---------------------------------------------------------------------------
// Linhas como o banco devolve e grava
// ---------------------------------------------------------------------------

/** Linha da tabela de tarefas (com o contato embutido, quando houver). */
export interface LinhaTarefa {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  remind_at: string | null;
  notified_at: string | null;
  waiting_reason: string | null;
  position: number;
  started_at: string | null;
  status_changed_at: string;
  completed_at: string | null;
  contact_id: string | null;
  created_by: string;
  /** Nulo no banco é tratado como `created_by` pelo módulo. */
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  contact?: WorkItemContact | null;
  // RB-002 (A-01): colunas que só a fonte da tabela `tarefas` preenche; a de
  // `conversation_tasks` continua sem elas (undefined == time único, sem SLA).
  /** Quadro do time (`tarefa_quadros.id`). */
  quadro_id?: string | null;
  /** Coluna configurada do time (`tarefa_colunas.id`). */
  coluna_id?: string | null;
  /** Time dono da tarefa (`tarefas.time_id`); fila sem responsável quando `assigned_to` é vazio. */
  time_id?: string | null;
  /** SLA da regra, em horas úteis (`tarefas.sla_horas_uteis`). */
  sla_horas_uteis?: number | null;
  /** Campos que só a regra altera (`tarefas.campos_travados`); a UI trava a edição desses campos. */
  campos_travados?: string[];
  /** A-05: coluna que a regra pediu e estava cheia (`tarefas.coluna_retida_id`). */
  coluna_retida_id?: string | null;
  /** A-04: motivo da perda, da lista fechada do quadro (`tarefas.motivo_cancelamento`). */
  motivo_cancelamento?: string | null;
  /** A-06: o que foi feito, ao concluir (`tarefas.resultado`). */
  resultado?: string | null;
}

/** Colunas que o badge do menu lê. */
export type LinhaBadge = Pick<LinhaTarefa, 'id' | 'due_date' | 'remind_at' | 'notified_at' | 'status'>;

/** Tarefa nova, no vocabulário do banco. */
export interface NovaTarefa {
  title: string;
  description: string | null;
  contact_id: string | null;
  created_by: string;
  assigned_to: string;
  priority: string;
  status: string;
  position: number;
  due_date: string | null;
  remind_at: string | null;
  waiting_reason: string | null;
  /** Chave idempotente do clique (índice único com `created_by`). */
  client_task_id: string | null;
  /** A-03: quadro e coluna de destino (só a fonte da tabela `tarefas` usa). */
  quadro_id?: string | null;
  coluna_id?: string | null;
}

/** Campos que o módulo altera numa tarefa existente. */
export type PatchTarefa = Partial<
  Pick<
    LinhaTarefa,
    | 'title'
    | 'description'
    | 'priority'
    | 'contact_id'
    | 'due_date'
    | 'remind_at'
    | 'notified_at'
    | 'waiting_reason'
    | 'status'
    | 'completed_at'
    | 'started_at'
    | 'coluna_id'
    | 'motivo_cancelamento'
    | 'resultado'
  >
>;

/** Ordem gravada depois de arrastar (vai num único upsert). */
export interface PosicaoTarefa {
  id: string;
  position: number;
  title: string;
  created_by: string;
}

export interface FiltroListagem {
  usuarioId: string;
  /** Só as tarefas deste contato (aba Tarefas do chat). */
  contactId?: string;
  /** Inclui canceladas (filtro "Canceladas"). */
  includeCancelled?: boolean;
  /** `done` só a partir deste instante (ISO); `done` sem `completed_at` sempre entra. */
  concluidasDesde: string;
}

/**
 * A única porta do módulo para o banco. Toda falha é lançada (o hook mostra o
 * aviso e desfaz o otimista); leitura incompleta também é falha.
 */
export interface FonteDeTarefas {
  /** Todas as tarefas do usuário (sem teto de página), ordenadas por posição. */
  listar(filtro: FiltroListagem): Promise<LinhaTarefa[]>;
  /** Tarefas abertas do usuário, só com as colunas do badge. */
  listarParaBadge(usuarioId: string): Promise<LinhaBadge[]>;
  /** Devolve o id criado; `null` quando a chave idempotente já existia (não é erro). */
  inserir(tarefa: NovaTarefa): Promise<string | null>;
  atualizar(id: string, patch: PatchTarefa): Promise<void>;
  /** Igual a `atualizar`, mas devolve quantas linhas mudaram (0 = a RLS filtrou). */
  atualizarContando(id: string, patch: PatchTarefa): Promise<number>;
  gravarPosicoes(linhas: PosicaoTarefa[]): Promise<void>;
  /** Avisa quando qualquer tarefa do usuário muda. Devolve a função que encerra a escuta. */
  assinarMudancas(usuarioId: string, aoMudar: () => void): () => void;
  /**
   * A-03 (opcional): quadros e colunas que a pessoa vê (a RLS já recortou por
   * time, cargo e departamento). Sem este método o modo Quadro segue com as 5
   * colunas padrão e o limite pessoal de 3, como no Zapp (`conversation_tasks`).
   */
  listarQuadros?(): Promise<ConfigQuadros>;
  /**
   * A-04 (opcional): a lista FECHADA de motivos de perda do quadro (a própria ou,
   * sem ela, a padrão: Valor, Prazo, Atendimento, Desistiu). Com este método,
   * "Cancelar" abre a escolha do motivo, que o banco confere; sem ele (Zapp),
   * cancelar segue como antes.
   */
  motivosCancelamento?(quadroId: string | null): Promise<string[]>;
  /** A-04 (opcional): tarefas canceladas desde `desde` (ISO), para a coluna "Perdido / Cancelado". */
  listarCanceladas?(desde: string): Promise<LinhaTarefa[]>;
  /** A-06 (opcional): checklist, comentários, anexos, histórico, resultado e tempo no painel. */
  painel?: FonteDoPainel;
}

// ---------------------------------------------------------------------------
// A-06: o painel da tarefa (só a fonte da tabela `tarefas`)
// ---------------------------------------------------------------------------

export interface ItemChecklistPainel { id: string; item: string; obrigatorio: boolean; feito: boolean; posicao: number }
export interface ComentarioPainel { id: string; autor_id: string; texto: string; mencoes: string[]; criado_em: string }
export interface AnexoPainel {
  id: string; nome: string | null; tipo: string | null; tamanho_bytes: number | null;
  hash_sha256: string | null; enviado_por_id: string; criado_em: string;
}
/** Linha do histórico (`tarefa_eventos`): `dados` traz status, coluna, motivo, resultado e cronômetro. */
export interface EventoPainel { seq: number; tipo: string; autor_id: string | null; dados: Record<string, unknown>; criado_em: string }

export interface DadosDoPainel {
  checklist: ItemChecklistPainel[];
  comentarios: ComentarioPainel[];
  anexos: AnexoPainel[];
  historico: EventoPainel[];
  resultado: string | null;
  estimativa_minutos: number | null;
  tempo_gasto_minutos: number;
  cronometro_iniciado_em: string | null;
}

export interface FonteDoPainel {
  carregar(tarefaId: string): Promise<DadosDoPainel>;
  adicionarItem(tarefaId: string, item: string, obrigatorio: boolean): Promise<void>;
  marcarItem(itemId: string, feito: boolean, autorId: string): Promise<void>;
  comentar(tarefaId: string, autorId: string, texto: string, mencoes: string[]): Promise<void>;
  /** Sobe para o Storage (`<tarefa>/<sha256>-<nome>`, até 25 MB) e registra o anexo. */
  anexar(tarefaId: string, autorId: string, arquivo: File): Promise<void>;
  salvarResultado(tarefaId: string, resultado: string | null): Promise<void>;
  salvarEstimativa(tarefaId: string, minutos: number | null): Promise<void>;
  cronometro(tarefaId: string, acao: 'iniciar' | 'pausar' | 'lancar', minutos?: number): Promise<void>;
  /** Colegas citáveis com `@nome` (quem sabe os nomes é o hospedeiro, pelo DP). */
  listarColegas?(): Promise<Array<{ id: string; nome: string }>>;
}

// ---------------------------------------------------------------------------
// Partes opcionais do hospedeiro
// ---------------------------------------------------------------------------

/** Contato como a busca do hospedeiro devolve. */
export interface ContatoHospedeiro {
  id: string;
  name: string;
  phone: string;
  avatar_url?: string | null;
  contact_type?: string | null;
}

export interface BuscaDeContatos {
  contacts: ContatoHospedeiro[];
  loading: boolean;
  handleSearchChange: (termo: string) => void;
}

export interface ContatosDoHospedeiro {
  /** Hook de busca por nome/telefone. */
  useBusca(): BuscaDeContatos;
  /** Contato pelo id (para mostrar o escolhido). */
  buscarPorId(id: string): Promise<{ data: ContatoHospedeiro | null; error: unknown }>;
}

export interface NavegacaoDoHospedeiro {
  /** Abre a conversa do contato (no Zapp: evento `open-contact-chat`). */
  abrirConversaDoContato?(contactId: string): void;
  /** Leva para a tela (no Zapp: `navigateToView('tasks')`). */
  irParaTela?(tela: string): void;
}

export interface NotificacoesDoHospedeiro {
  marcarComoLida(notificationId: string): Promise<void>;
}

export interface CabecalhoProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; href?: string; onClick?: () => void }>;
  actions?: ReactNode;
  variant?: 'card' | 'plain';
  className?: string;
}

export interface AdaptadorTarefas {
  fonte: FonteDeTarefas;
  /** Hook: id do usuário logado no vocabulário de `created_by`; '' sem login. */
  useUsuarioId(): string;
  contatos?: ContatosDoHospedeiro;
  navegacao?: NavegacaoDoHospedeiro;
  notificacoes?: NotificacoesDoHospedeiro;
  componentes?: { PageHeader?: ComponentType<CabecalhoProps> };
  log?: { error(...args: unknown[]): void };
  /**
   * RG-01 (opcional): configurar as regras que transformam evento em tarefa.
   * Hospedeiro que não registra simplesmente não mostra a aba — mesmo critério
   * das outras capacidades opcionais. O tipo vem do adaptador para o contrato
   * não depender de PostgREST.
   */
  regras?: import('./adapters/supabaseRegrasTarefa').FonteDeRegras;

  /**
   * RG-02 (opcional): configurar os robôs que agem sozinhos sobre a tarefa.
   * Mesma regra de `regras`: hospedeiro que não registra não mostra a aba.
   */
  robos?: import('./adapters/supabaseRobosTarefa').FonteDeRobos;

  /**
   * RG-04 (opcional): cadastrar e aprovar os modelos de aviso que a ação
   * `avisar` do robô usa. Separada de `robos` porque o modelo é por sistema e
   * quem APROVA é o dono, não quem configura robô.
   */
  avisos?: import('./adapters/supabaseModelosAviso').FonteDeAvisos;
}

// ---------------------------------------------------------------------------
// Registro
// ---------------------------------------------------------------------------

let atual: AdaptadorTarefas | null = null;

/** Registra (ou troca) o adaptador do sistema. Chame antes de renderizar o módulo. */
export function registrarAdaptadorTarefas(adaptador: AdaptadorTarefas): void {
  atual = adaptador;
}

/** Adaptador registrado. Sem registro é erro de montagem do hospedeiro, não do usuário. */
export function obterAdaptadorTarefas(): AdaptadorTarefas {
  if (!atual) {
    throw new Error(
      'promo-tarefas: nenhum adaptador registrado. Chame registrarAdaptadorTarefas() na entrada do app.',
    );
  }
  return atual;
}

/** A-06: painel da fonte registrada, sem lançar quando não há registro (o Sheet monta sozinho em testes e no exemplo). */
export function painelDaFonte(): FonteDoPainel | undefined {
  return atual?.fonte.painel;
}
