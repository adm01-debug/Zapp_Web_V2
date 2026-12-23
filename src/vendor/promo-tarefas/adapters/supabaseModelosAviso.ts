/**
 * Adaptador de `tarefa_modelos_aviso` (RG-04, `sql/promo_tarefas_modelo.sql`,
 * seção 8). É o único arquivo do pacote que conhece PostgREST para esta tabela.
 *
 * Por que é uma capacidade separada de `robos`, e não um método a mais:
 *
 * - O modelo de aviso é por SISTEMA, não por quadro nem por time, e tem um ciclo
 *   próprio (rascunho → aprovado → desligado). Quem gere modelo não é
 *   necessariamente quem mexe em robô.
 * - `robos.modelosAviso()` devolve só o que a ação `avisar` pode usar (ativo E
 *   aprovado): é lista de ESCOLHA. Aqui `listar()` devolve tudo, inclusive o que
 *   está esperando aprovação, porque é lista de GESTÃO. Contratos diferentes de
 *   propósito.
 *
 * Duas permissões, também de propósito (ver o comentário das RPCs no modelo):
 * escrever o texto é de quem configura robô; APROVAR é do dono, porque o texto
 * aprovado sai da empresa por WhatsApp ou e-mail.
 */
import type { ClienteSupabase } from './supabaseConversationTasks';

const TABELA = 'tarefa_modelos_aviso';
const COLUNAS = 'id,sistema,nome,canal,texto,ativo,aprovado_por_id,aprovado_em,criado_em';

/** Os três canais do check `tarefa_modelos_aviso_canal`. */
export const CANAIS_AVISO = ['interno', 'whatsapp', 'email'] as const;
export type CanalAviso = (typeof CANAIS_AVISO)[number];

/** Limite do check `length(btrim(texto)) between 1 and 2000`. */
export const MAX_TEXTO_AVISO = 2000;

export interface LinhaModeloAviso {
  id: string;
  sistema: string;
  nome: string;
  canal: CanalAviso;
  texto: string;
  ativo: boolean;
  aprovado_por_id: string | null;
  aprovado_em: string | null;
  criado_em: string;
}

/** O que a tela manda para gravar. Sem `id` = criar; com `id` = alterar. */
export interface RascunhoModeloAviso {
  id?: string;
  sistema: string;
  nome: string;
  canal: CanalAviso;
  texto: string;
  ativo?: boolean;
}

export const MOTIVOS_AVISO = {
  sem_permissao: 'Você não configura os modelos de aviso.',
  sem_permissao_aprovar: 'Aprovar texto de aviso é do dono: nenhum papel seu aprova.',
  modelo_nao_encontrado: 'Este modelo não existe mais.',
  campo_obrigatorio_vazio: 'Preencha sistema, nome e texto.',
  canal_invalido: 'Canal inválido.',
  texto_longo_demais: `O texto do aviso vai até ${MAX_TEXTO_AVISO} caracteres.`,
} as const;
export type MotivoAviso = keyof typeof MOTIVOS_AVISO;

export interface ResultadoAviso {
  ok: boolean;
  id?: string;
  error?: string;
  /** `true` quando mexer no texto derrubou a aprovação que existia. */
  aprovacao_caiu?: boolean;
  aprovado?: boolean;
  ativo?: boolean;
}

export interface FonteDeAvisos {
  /** TODOS os modelos, inclusive os que esperam aprovação: é lista de gestão. */
  listar(filtro?: { sistema?: string }): Promise<LinhaModeloAviso[]>;
  salvar(rascunho: RascunhoModeloAviso): Promise<ResultadoAviso>;
  /** Aprova ou tira a aprovação. Só quem o dono autorizou. */
  aprovar(id: string, aprovar: boolean): Promise<ResultadoAviso>;
  /** Liga/desliga sem mexer no texto; não derruba a aprovação. */
  ligar(id: string, ativo: boolean): Promise<ResultadoAviso>;
  /** Se o usuário de agora pode criar e alterar modelo. */
  podeConfigurar(): Promise<boolean>;
  /** Se o usuário de agora pode APROVAR. Quase sempre `false`: é do dono. */
  podeAprovar(): Promise<boolean>;
}

export function mensagemDoMotivoAviso(motivo: string | undefined): string {
  if (!motivo) return 'Não foi possível salvar o modelo de aviso.';
  return (MOTIVOS_AVISO as Record<string, string>)[motivo] ?? motivo;
}

function exigirRpc(supabase: ClienteSupabase): NonNullable<ClienteSupabase['rpc']> {
  if (!supabase.rpc) {
    throw new Error('O cliente do hospedeiro precisa expor `rpc` para configurar avisos.');
  }
  return supabase.rpc.bind(supabase);
}

function lerResultado(data: unknown): ResultadoAviso {
  if (data && typeof data === 'object') return data as ResultadoAviso;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as ResultadoAviso;
    } catch {
      return { ok: false, error: data };
    }
  }
  return { ok: false, error: 'resposta_vazia' };
}

export function criarFonteDeAvisos(supabase: ClienteSupabase): FonteDeAvisos {
  return {
    async listar(filtro) {
      let q = supabase.from(TABELA).select(COLUNAS);
      if (filtro?.sistema) q = q.eq('sistema', filtro.sistema);
      // Pendentes de aprovação primeiro: é o que trava a ação "avisar" do robô.
      const { data, error } = await q.order('aprovado_em', { ascending: true }).order('nome');
      if (error) throw error;
      return (data ?? []) as LinhaModeloAviso[];
    },

    async salvar(rascunho) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_modelo_aviso_salvar', { p_modelo: rascunho });
      if (error) return { ok: false, error: error.message ?? String(error) };
      return lerResultado(data);
    },

    async aprovar(id, aprovar) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_modelo_aviso_aprovar', { p_id: id, p_aprovar: aprovar });
      if (error) return { ok: false, error: error.message ?? String(error) };
      return lerResultado(data);
    },

    async ligar(id, ativo) {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_modelo_aviso_ligar', { p_id: id, p_ativo: ativo });
      if (error) return { ok: false, error: error.message ?? String(error) };
      return lerResultado(data);
    },

    async podeConfigurar() {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_pode_configurar_algum', {});
      if (error) return false;
      return data === true;
    },

    async podeAprovar() {
      const rpc = exigirRpc(supabase);
      const { data, error } = await rpc('tarefas_pode_aprovar_aviso', {});
      if (error) return false;
      return data === true;
    },
  };
}
