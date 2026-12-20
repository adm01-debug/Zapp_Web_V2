/**
 * Configuração do módulo Tarefas (tabela `tarefa_config`) pela tela de admin.
 *
 * Por que RPC e não `from('tarefa_config')`: a tabela só tem policy de SELECT
 * (`tarefa_config_ler`, condicionada a `tarefas_meu_colaborador_id()`), e
 * `authenticated` não tem INSERT nem UPDATE nela. Quem decide é o banco, em
 * `tarefas_admin_config_listar` / `tarefas_admin_config_salvar`
 * (`supabase/migrations/20261219236000_tarefas_config_admin.sql`), as duas
 * com gate `is_admin(auth.uid())` e `security definer`.
 *
 * As RPCs devolvem `{ok: true, ...}` ou `{ok: false, error: '<motivo>'}` — não
 * lançam por regra de negócio; `error` é chave estável para a tela traduzir.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Uma linha de `tarefa_config` como a RPC de leitura devolve. */
export interface ItemConfigTarefas {
  chave: string;
  valor: unknown;
  descricao: string | null;
  atualizado_em: string | null;
}

export type MotivoConfigTarefas =
  | 'sem_permissao'
  | 'chave_desconhecida'
  | 'valor_invalido'
  | 'papel_invalido'
  | 'sem_item'
  | 'item_incompleto'
  | 'chave_nao_encontrada'
  | 'payload_invalido';

/** Mensagem para o dono; chave nova do banco cai no `??` de quem chama. */
export const MOTIVOS_CONFIG_TAREFAS: Record<MotivoConfigTarefas, string> = {
  sem_permissao: 'Só um administrador pode ver ou mudar a configuração do módulo Tarefas.',
  chave_desconhecida: 'Essa chave não está na lista que o banco aceita editar pela tela.',
  valor_invalido: 'O valor não tem o formato que essa chave exige.',
  papel_invalido: 'Papel vazio na lista — remova a linha em branco.',
  sem_item: 'Nada para salvar.',
  item_incompleto: 'Item sem chave ou sem valor.',
  chave_nao_encontrada: 'Essa chave não existe mais em tarefa_config.',
  payload_invalido: 'Formato de envio inválido.',
};

export const QUERY_KEY_CONFIG_TAREFAS = ['tarefas-admin-config'] as const;

/**
 * `types.ts` (gerado) ainda não cobre nenhuma função do módulo Tarefas — as 69
 * existem em produção e nenhuma está lá. Até a próxima regeneração, um cast
 * estreito aqui, num lugar só, em vez de `as never` espalhado pela tela.
 */
type ClienteRpc = {
  rpc: (
    funcao: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

async function chamar(funcao: string, args?: Record<string, unknown>) {
  const { data, error } = await (supabase as unknown as ClienteRpc).rpc(funcao, args);
  if (error) throw new Error(error.message);
  return (data ?? {}) as { ok?: boolean; error?: string; itens?: ItemConfigTarefas[]; salvos?: number };
}

export interface ResultadoConfigTarefas {
  /** `false` só quando o banco recusou por regra de negócio (ex.: não é admin). */
  ok: boolean;
  motivo?: string;
  itens: ItemConfigTarefas[];
}

export function useTarefasConfigAdmin() {
  const queryClient = useQueryClient();

  const consulta = useQuery<ResultadoConfigTarefas>({
    queryKey: QUERY_KEY_CONFIG_TAREFAS,
    queryFn: async () => {
      const resposta = await chamar('tarefas_admin_config_listar');
      if (resposta.ok !== true) return { ok: false, motivo: resposta.error ?? 'desconhecido', itens: [] };
      return { ok: true, itens: Array.isArray(resposta.itens) ? resposta.itens : [] };
    },
  });

  const salvar = useMutation({
    mutationFn: async (itens: { chave: string; valor: unknown }[]) => {
      const resposta = await chamar('tarefas_admin_config_salvar', { p_itens: itens });
      if (resposta.ok !== true) throw new Error(resposta.error ?? 'desconhecido');
      return resposta.salvos ?? itens.length;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY_CONFIG_TAREFAS });
    },
  });

  return { consulta, salvar };
}
