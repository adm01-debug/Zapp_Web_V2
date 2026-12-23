/**
 * Adaptador da tabela `regras_tarefa` (RG-01, `sql/promo_tarefas_modelo.sql`).
 * É o ÚNICO arquivo do pacote que conhece PostgREST para esta tabela, mesma
 * regra dos outros adaptadores (`supabaseTarefas.ts`, `supabaseConversationTasks.ts`).
 *
 * Assimetria proposital entre ler e gravar:
 *
 * - LER é `select` direto. A policy `regras_tarefa_ler` já devolve as regras
 *   para qualquer colaborador ativo, então não há filtro por usuário no cliente.
 * - GRAVAR é por RPC (`tarefas_regra_salvar`, `tarefas_regra_remover`). A tabela
 *   não tem policy de INSERT/UPDATE/DELETE para `authenticated` e não deve ter:
 *   quem pode configurar é o coordenador do time, e isso é decidido no banco por
 *   `tarefas_pode_configurar(time_id)`. Dar GRANT ao cliente obrigaria a repetir
 *   essa decisão em policy e aqui; com RPC a validação mora num lugar só.
 *
 * As RPCs devolvem `{ok: true, id}` ou `{ok: false, error: '<motivo>'}` — nunca
 * lançam por regra de negócio. `error` é chave estável para a tela traduzir;
 * a lista está em `MOTIVOS_REGRA`.
 */
import type { ClienteSupabase } from './supabaseConversationTasks';

const TABELA = 'regras_tarefa';
const COLUNAS =
  'id,sistema,nome,evento,condicao,tipo,titulo_modelo,descricao_modelo,time_id,' +
  'quadro_id,coluna_id,responsavel,sla_horas_uteis,prazo_campo,checklist_modelo,' +
  'chave_negocio,conclusao,evento_conclusao,prioridade,campos_travados,ativa,' +
  'criado_em,atualizado_em';

/** Operadores que `tarefas_condicao_valida` aceita na folha da condição. */
export const OPERADORES_CONDICAO = [
  'eq',
  'neq',
  'in',
  'existe',
  'gt',
  'gte',
  'lt',
  'lte',
  'contem',
  'comeca_com',
  'vazio',
  'antes_de',
  'depois_de',
  'entre',
] as const;
export type OperadorCondicao = (typeof OPERADORES_CONDICAO)[number];

/** Folha da árvore: um teste sobre um campo de `dados` do evento. */
export interface FolhaCondicao {
  campo: string;
  op: OperadorCondicao;
  /** `entre` exige exatamente dois valores; os demais operadores são livres. */
  valor?: unknown;
}
/**
 * Nó da árvore. O banco aceita array (equivale a `todos`) ou objeto com UMA
 * chave `todos` ou `algum`. Profundidade máxima 3 — `tarefas_condicao_valida`
 * recusa a partir do nível 4.
 */
export type NoCondicao = FolhaCondicao | { todos: NoCondicao[] } | { algum: NoCondicao[] } | NoCondicao[];

export const PROFUNDIDADE_MAXIMA_CONDICAO = 3;

/** Os 7 tipos que `tarefas_responsavel_valido` aceita. */
export const TIPOS_RESPONSAVEL = [
  'fila',
  'fixo',
  'campo',
  'papel',
  'chefe_imediato',
  'rodizio',
  'carteira',
] as const;
export type TipoResponsavel = (typeof TIPOS_RESPONSAVEL)[number];

export interface Responsavel {
  tipo: TipoResponsavel;
  /** `fixo`: uuid do colaborador. */
  colaborador_id?: string;
  /** `campo`: nome do campo de `dados` que traz o responsável. */
  campo?: string;
  /** `papel`: nome do papel que deve assumir. */
  papel?: string;
  /** Desempate de fila/rodízio. O banco assume `vez` quando ausente. */
  criterio?: 'vez' | 'menor_carga';
}

export const CONCLUSOES = ['manual', 'por_evento', 'no_dono'] as const;
export type Conclusao = (typeof CONCLUSOES)[number];

export const PRIORIDADES = ['low', 'medium', 'high', 'urgent'] as const;
export type PrioridadeRegra = (typeof PRIORIDADES)[number];

export interface LinhaRegra {
  id: string;
  sistema: string;
  nome: string;
  evento: string;
  condicao: NoCondicao;
  tipo: string;
  titulo_modelo: string;
  descricao_modelo: string | null;
  time_id: string;
  quadro_id: string | null;
  coluna_id: string | null;
  responsavel: Responsavel;
  sla_horas_uteis: number | null;
  prazo_campo: string | null;
  checklist_modelo: unknown[];
  chave_negocio: string | null;
  conclusao: Conclusao;
  evento_conclusao: string | null;
  prioridade: PrioridadeRegra;
  campos_travados: string[];
  ativa: boolean;
  criado_em: string;
  atualizado_em: string;
}

/** O que a tela manda para gravar. Sem `id` = criar; com `id` = alterar. */
export type RascunhoRegra = Partial<Omit<LinhaRegra, 'criado_em' | 'atualizado_em'>> &
  Pick<LinhaRegra, 'sistema' | 'nome' | 'evento' | 'tipo' | 'titulo_modelo' | 'time_id'>;

/** Motivos que as RPCs devolvem em `error`, para a tela traduzir. */
export const MOTIVOS_REGRA = {
  sem_permissao: 'Você não configura regras deste time.',
  time_obrigatorio: 'Escolha o time da regra.',
  regra_nao_encontrada: 'Esta regra não existe mais.',
  campo_obrigatorio_vazio: 'Preencha sistema, nome, evento, tipo e título.',
  condicao_invalida: 'A condição tem um operador ou campo inválido.',
  responsavel_invalido: 'O responsável está incompleto para o tipo escolhido.',
  checklist_invalido: 'O checklist precisa ser uma lista.',
  conclusao_invalida: 'Forma de conclusão inválida.',
  prioridade_invalida: 'Prioridade inválida.',
  sla_invalido: 'O SLA precisa ser maior que zero.',
  evento_conclusao_obrigatorio: 'Conclusão por evento exige o evento que fecha a tarefa.',
  chave_negocio_obrigatoria: 'Fechar por evento exige a chave de negócio, para achar a mesma tarefa.',
  regra_com_tarefas: 'Esta regra já gerou tarefas: desligue em vez de apagar.',
} as const;
export type MotivoRegra = keyof typeof MOTIVOS_REGRA;

export interface ResultadoRegra {
  ok: boolean;
  id?: string;
  /** Chave de `MOTIVOS_REGRA`, ou a mensagem crua quando o erro veio do transporte. */
  error?: string;
  /** Quantas tarefas impediram o apagar, quando `error === 'regra_com_tarefas'`. */
  tarefas?: number;
  desligada?: boolean;
  apagada?: boolean;
}

export interface FonteDeRegras {
  listar(filtro?: { timeId?: string; somenteAtivas?: boolean }): Promise<LinhaRegra[]>;
  salvar(rascunho: RascunhoRegra): Promise<ResultadoRegra>;
  /** `apagar: false` (padrão) desliga; `true` tenta apagar e falha se houver tarefa. */
  remover(id: string, apagar?: boolean): Promise<ResultadoRegra>;
  /** Se o usuário de agora configura regras deste time. */
  podeConfigurar(timeId: string): Promise<boolean>;
}

/** Texto legível de um motivo; cai na própria chave quando o motivo é desconhecido. */
export function mensagemDoMotivo(motivo: string | undefined): string {
  if (!motivo) return 'Não foi possível salvar a regra.';
  return (MOTIVOS_REGRA as Record<string, string>)[motivo] ?? motivo;
}

function exigirRpc(supabase: ClienteSupabase): NonNullable<ClienteSupabase['rpc']> {
  if (!supabase.rpc) {
    // Sem RPC não há como gravar: a tabela é fechada para escrita de propósito.
    throw new Error('O cliente do hospedeiro precisa expor `rpc` para configurar regras.');
  }
  return supabase.rpc.bind(supabase);
}

/**
 * Normaliza o retorno das RPCs. O PostgREST devolve o `jsonb` como objeto, mas
 * um hospedeiro que serialize diferente ainda cai de pé aqui.
 */
function lerResultado(data: unknown): ResultadoRegra {
  if (data && typeof data === 'object') return data as ResultadoRegra;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as ResultadoRegra;
    } catch {
      return { ok: false, error: data };
    }
  }
  return { ok: false, error: 'resposta_vazia' };
}

export function criarFonteDeRegras(supabase: ClienteSupabase): FonteDeRegras {
  return {
    async listar(filtro) {
      let q = supabase.from(TABELA).select(COLUNAS);
      if (filtro?.timeId) q = q.eq('time_id', filtro.timeId);
      if (filtro?.somenteAtivas) q = q.eq('ativa', true);
      // Ativas primeiro, depois alfabética: a lista é de configuração, não de fluxo.
      const { data, error } = await q.order('ativa', { ascending: false }).order('nome');
      if (error) throw error;
      return (data ?? []) as LinhaRegra[];
    },

    async salvar(rascunho) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_regra_salvar', { p_regra: rascunho });
      if (error) return { ok: false, error: error.message ?? String(error) };
      return lerResultado(data);
    },

    async remover(id, apagar = false) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_regra_remover', { p_id: id, p_apagar: apagar });
      if (error) return { ok: false, error: error.message ?? String(error) };
      return lerResultado(data);
    },

    async podeConfigurar(timeId) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_pode_configurar', { p_time_id: timeId });
      // Erro ao perguntar não vira "pode": a tela esconde o botão por padrão.
      if (error) return false;
      return data === true;
    },
  };
}
