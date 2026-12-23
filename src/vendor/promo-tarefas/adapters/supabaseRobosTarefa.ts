/**
 * Adaptador de `tarefa_robos` e do histórico de execução (RG-02,
 * `sql/promo_tarefas_modelo.sql`, seção 8). Mesma divisão do adaptador das
 * regras: é o único arquivo do pacote que conhece PostgREST para estas tabelas.
 *
 * Por que ler e gravar são diferentes:
 *
 * - LER é `select`. As policies `tarefa_robos_ler`, `tarefa_robo_execucoes_ler`
 *   e `tarefa_robo_passos_ler` já limitam ao que o colaborador enxerga, e a
 *   primeira exige `quadro_id is not null` — robô sem quadro não aparece para
 *   ninguém. Por isso a tela SEMPRE grava o quadro, inclusive no gatilho
 *   `evento`, onde o banco permitiria deixá-lo nulo: um robô invisível depois
 *   de criado seria pior que não deixar criar.
 * - GRAVAR é por RPC (`tarefas_robo_salvar`, `tarefas_robo_ligar`). O próprio
 *   modelo diz, no comentário da seção 8, que a configuração do coordenador
 *   passa por função — o cliente não tem GRANT de escrita e não deve ter.
 *
 * Robô NÃO se apaga. O desenho do motor manda desligar (`ativo = false`), para
 * o histórico de versões e de execuções continuar fazendo sentido; é por isso
 * que não existe `remover` aqui, só `ligar`.
 */
import type { ClienteSupabase } from './supabaseConversationTasks';

const TABELA = 'tarefa_robos';
const COLUNAS =
  'id,sistema,quadro_id,nome,gatilho,coluna_id,campo,evento,regra_id,chave_negocio,' +
  'condicao,acoes,ativo,versao,criado_em,atualizado_em';
const TABELA_EXEC = 'tarefa_robo_execucoes';
const COLUNAS_EXEC =
  'id,robo_id,robo_versao,tarefa_id,gatilho,profundidade,status,tentativas,' +
  'proxima_em,ultimo_erro,tarefa_alerta_id,criado_em,terminada_em';
const TABELA_PASSOS = 'tarefa_robo_passos';
const COLUNAS_PASSOS = 'id,execucao_id,tentativa,ordem,acao,status,detalhe,erro,criado_em';
const TABELA_MODELOS = 'tarefa_modelos_aviso';
const COLUNAS_MODELOS = 'id,sistema,nome,canal,texto,ativo,aprovado_em';

/** Os 7 gatilhos do check `tarefa_robos_gatilho`. */
export const GATILHOS_ROBO = [
  'entrar_coluna',
  'sair_coluna',
  'criada',
  'comentario',
  'campo_mudou',
  'prazo_vencido',
  'evento',
] as const;
export type GatilhoRobo = (typeof GATILHOS_ROBO)[number];

/** Gatilhos que exigem `coluna_id`. */
export const GATILHOS_COM_COLUNA: readonly GatilhoRobo[] = ['entrar_coluna', 'sair_coluna'];

/** Campos que `gatilho = 'campo_mudou'` aceita, na ordem do check do banco. */
export const CAMPOS_MONITORAVEIS = [
  'status',
  'prioridade',
  'responsavel_id',
  'prazo',
  'etiquetas',
  'titulo',
  'descricao',
  'coluna_id',
  'motivo_espera',
  'resultado',
] as const;
export type CampoMonitoravel = (typeof CAMPOS_MONITORAVEIS)[number];

/** As 6 ações de `tarefas_robo_acao_valida`. */
export const ACOES_ROBO = ['mover', 'avisar', 'atribuir', 'comentar', 'cancelar', 'criar_tarefa'] as const;
export type TipoAcaoRobo = (typeof ACOES_ROBO)[number];

/** Limite do check `acoes ... jsonb_array_length between 1 and 10`. */
export const MAX_ACOES = 10;

/** Para quem o aviso vai; o banco aceita só estes dois e assume `responsavel`. */
export const DESTINOS_AVISO = ['responsavel', 'criador'] as const;
export type DestinoAviso = (typeof DESTINOS_AVISO)[number];

export type AcaoRobo =
  | { acao: 'mover'; coluna_id: string }
  | { acao: 'avisar'; modelo_id: string; para?: DestinoAviso }
  | { acao: 'atribuir'; responsavel: Responsavel }
  | { acao: 'comentar'; texto: string }
  | { acao: 'cancelar'; motivo: string }
  | {
      acao: 'criar_tarefa';
      titulo: string;
      responsavel?: Responsavel;
      prazo_horas_uteis?: number;
      sistema?: string;
    };

// O responsável é o mesmo objeto das regras — `tarefas_responsavel_valido` é a
// mesma função para os dois, então o tipo vem de lá em vez de ser recriado.
import type { Responsavel, NoCondicao, TipoResponsavel } from './supabaseRegrasTarefa';
import { TIPOS_RESPONSAVEL } from './supabaseRegrasTarefa';
export type { Responsavel, NoCondicao, TipoResponsavel };
/** Mesmos 7 tipos das regras: a validação no banco é a mesma função. */
export const TIPOS_RESPONSAVEL_ROBO = TIPOS_RESPONSAVEL;
/** Tipos que exigem um complemento para `tarefas_responsavel_valido` passar. */
export const COMPLEMENTO_DO_RESPONSAVEL: Partial<Record<TipoResponsavel, 'colaborador_id' | 'campo' | 'papel'>> = {
  fixo: 'colaborador_id',
  campo: 'campo',
  papel: 'papel',
};

export interface LinhaRobo {
  id: string;
  sistema: string;
  quadro_id: string | null;
  nome: string;
  gatilho: GatilhoRobo;
  coluna_id: string | null;
  campo: CampoMonitoravel | null;
  evento: string | null;
  regra_id: string | null;
  chave_negocio: string | null;
  condicao: NoCondicao;
  acoes: AcaoRobo[];
  ativo: boolean;
  versao: number;
  criado_em: string;
  atualizado_em: string;
}

/** O que a tela manda para gravar. Sem `id` = criar; com `id` = alterar. */
export type RascunhoRobo = Partial<Omit<LinhaRobo, 'criado_em' | 'atualizado_em' | 'versao'>> &
  Pick<LinhaRobo, 'sistema' | 'nome' | 'gatilho' | 'acoes'> & { quadro_id: string };

export type StatusExecucao = 'pendente' | 'ok' | 'erro' | 'morta' | 'ignorada';

export interface LinhaExecucao {
  id: string;
  robo_id: string;
  robo_versao: number;
  tarefa_id: string;
  gatilho: string;
  profundidade: number;
  status: StatusExecucao;
  tentativas: number;
  proxima_em: string;
  ultimo_erro: string | null;
  tarefa_alerta_id: string | null;
  criado_em: string;
  terminada_em: string | null;
}

export type StatusPasso = 'ok' | 'pulado' | 'sem_destino' | 'erro' | 'desfeito';

export interface LinhaPasso {
  id: number;
  execucao_id: string;
  tentativa: number;
  ordem: number;
  acao: string | null;
  status: StatusPasso;
  detalhe: Record<string, unknown>;
  erro: string | null;
  criado_em: string;
}

export interface ModeloAviso {
  id: string;
  sistema: string;
  nome: string;
  canal: 'interno' | 'whatsapp' | 'email';
  texto: string;
  ativo: boolean;
  aprovado_em: string | null;
}

/** Motivos que as RPCs devolvem em `error`, para a tela traduzir. */
export const MOTIVOS_ROBO = {
  sem_permissao: 'Você não configura os robôs deste quadro.',
  quadro_obrigatorio: 'Escolha o quadro do robô.',
  quadro_nao_encontrado: 'Este quadro não existe mais.',
  robo_nao_encontrado: 'Este robô não existe mais.',
  campo_obrigatorio_vazio: 'Preencha sistema e nome.',
  gatilho_invalido: 'Gatilho inválido.',
  coluna_obrigatoria: 'Entrar e sair de coluna exigem a coluna.',
  coluna_de_outro_quadro: 'A coluna escolhida é de outro quadro.',
  campo_invalido: 'Este campo não é monitorável.',
  evento_incompleto: 'O gatilho por evento exige o evento, a regra e a chave de negócio.',
  regra_nao_encontrada: 'A regra escolhida não existe mais.',
  condicao_invalida: 'A condição tem um operador ou campo inválido.',
  sem_acao: 'Um robô precisa de ao menos uma ação.',
  acoes_demais: `Um robô aceita no máximo ${MAX_ACOES} ações.`,
  acao_invalida: 'Uma das ações está incompleta.',
  modelo_nao_aprovado: 'Só modelo de aviso aprovado e ativo pode ser usado.',
} as const;
export type MotivoRobo = keyof typeof MOTIVOS_ROBO;

export interface ResultadoRobo {
  ok: boolean;
  id?: string;
  /** Chave de `MOTIVOS_ROBO`, ou a mensagem crua quando o erro veio do transporte. */
  error?: string;
  /** Qual ação foi recusada, quando `error === 'acao_invalida'`. */
  acao?: string;
  ativo?: boolean;
}

export interface FonteDeRobos {
  listar(filtro?: { quadroId?: string; somenteAtivos?: boolean }): Promise<LinhaRobo[]>;
  salvar(rascunho: RascunhoRobo): Promise<ResultadoRobo>;
  /** Liga ou desliga. Não existe apagar: ver o cabeçalho deste arquivo. */
  ligar(id: string, ativo: boolean): Promise<ResultadoRobo>;
  /** Últimas execuções de um robô, mais recentes primeiro. */
  execucoes(roboId: string, limite?: number): Promise<LinhaExecucao[]>;
  /** Passos de uma execução, na ordem em que rodaram. */
  passos(execucaoId: string): Promise<LinhaPasso[]>;
  /** Modelos de aviso que a ação `avisar` pode usar (ativos e aprovados). */
  modelosAviso(): Promise<ModeloAviso[]>;
  /** Se o usuário de agora configura os robôs deste time. */
  podeConfigurar(timeId: string): Promise<boolean>;
}

/** Texto legível de um motivo; cai na própria chave quando o motivo é desconhecido. */
export function mensagemDoMotivoRobo(motivo: string | undefined): string {
  if (!motivo) return 'Não foi possível salvar o robô.';
  return (MOTIVOS_ROBO as Record<string, string>)[motivo] ?? motivo;
}

function exigirRpc(supabase: ClienteSupabase): NonNullable<ClienteSupabase['rpc']> {
  if (!supabase.rpc) {
    throw new Error('O cliente do hospedeiro precisa expor `rpc` para configurar robôs.');
  }
  return supabase.rpc.bind(supabase);
}

function lerResultado(data: unknown): ResultadoRobo {
  if (data && typeof data === 'object') return data as ResultadoRobo;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as ResultadoRobo;
    } catch {
      return { ok: false, error: data };
    }
  }
  return { ok: false, error: 'resposta_vazia' };
}

export function criarFonteDeRobos(supabase: ClienteSupabase): FonteDeRobos {
  return {
    async listar(filtro) {
      let q = supabase.from(TABELA).select(COLUNAS);
      if (filtro?.quadroId) q = q.eq('quadro_id', filtro.quadroId);
      if (filtro?.somenteAtivos) q = q.eq('ativo', true);
      // Ligados primeiro, depois alfabética: lista de configuração, não de fluxo.
      const { data, error } = await q.order('ativo', { ascending: false }).order('nome');
      if (error) throw error;
      return (data ?? []) as LinhaRobo[];
    },

    async salvar(rascunho) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_robo_salvar', { p_robo: rascunho });
      if (error) return { ok: false, error: error.message ?? String(error) };
      return lerResultado(data);
    },

    async ligar(id, ativo) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_robo_ligar', { p_id: id, p_ativo: ativo });
      if (error) return { ok: false, error: error.message ?? String(error) };
      return lerResultado(data);
    },

    async execucoes(roboId, limite = 20) {
      const { data, error } = await supabase
        .from(TABELA_EXEC)
        .select(COLUNAS_EXEC)
        .eq('robo_id', roboId)
        .order('criado_em', { ascending: false })
        .limit(limite);
      if (error) throw error;
      return (data ?? []) as LinhaExecucao[];
    },

    async passos(execucaoId) {
      const { data, error } = await supabase
        .from(TABELA_PASSOS)
        .select(COLUNAS_PASSOS)
        .eq('execucao_id', execucaoId)
        .order('tentativa')
        .order('ordem');
      if (error) throw error;
      return (data ?? []) as LinhaPasso[];
    },

    async modelosAviso() {
      // Modelo não aprovado é recusado pela RPC ao salvar: nem entra na lista.
      const { data, error } = await supabase
        .from(TABELA_MODELOS)
        .select(COLUNAS_MODELOS)
        .eq('ativo', true)
        .not('aprovado_em', 'is', null)
        .order('nome');
      if (error) throw error;
      return (data ?? []) as ModeloAviso[];
    },

    async podeConfigurar(timeId) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_pode_configurar', { p_time_id: timeId });
      if (error) return false;
      return data === true;
    },
  };
}
