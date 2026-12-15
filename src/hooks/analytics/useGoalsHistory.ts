import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Histórico de alteração das metas do agente (`goals_configuration_history`).
 *
 * A tabela já existia e é preenchida pelo trigger `goals_configurations_historico`
 * em `goals_configurations`: toda mudança de alvo ou de `is_active` fecha a
 * vigência anterior (`valid_to = now()`) e abre uma linha nova. Nenhuma tela lia
 * essas linhas — quem mexeu na meta, quando e de qual valor para qual só dava
 * para saber consultando o banco.
 *
 * `changed_by` é `profiles.id` (o trigger resolve `auth.uid()` antes de gravar),
 * então o autor vem pelo embed da FK `goals_configuration_history_changed_by_fkey`.
 * A RLS de `profiles` pode esconder o autor (um supervisor que não seja o próprio
 * usuário): nesse caso o nome vem nulo e a tela diz que não foi identificado, em
 * vez de inventar um nome.
 */

export interface GoalHistoryEntry {
  id: string;
  goal_type: string;
  daily_target: number;
  weekly_target: number;
  monthly_target: number;
  is_active: boolean;
  /** Início da vigência desta versão da meta. */
  valid_from: string;
  /** `null` = versão vigente hoje. */
  valid_to: string | null;
  /** Nome de quem alterou; `null` quando a RLS de `profiles` não deixa ler o autor. */
  author_name: string | null;
}

const SELECT =
  'id, goal_type, daily_target, weekly_target, monthly_target, is_active, valid_from, valid_to, ' +
  'profiles!goals_configuration_history_changed_by_fkey(name)';

/** A lista é um histórico recente dentro de um diálogo, não um relatório paginado. */
export const GOALS_HISTORY_LIMIT = 20;

type AutorEmbed = { name: string | null } | Array<{ name: string | null }> | null;

/**
 * `goals_configuration_history` existe em produção mas AINDA NÃO está em
 * `src/integrations/supabase/types.ts` (a automação `automation/types-sync`
 * regenera esse arquivo). Sem este acesso tipado à parte, o cliente gerado
 * recusa a tabela com `never` e nem o `.eq` compila. Só o que esta leitura usa
 * está descrito aqui — quando os tipos chegarem, é só apagar o cast.
 */
type LeituraHistorico = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        order: (col: string, opts: { ascending: boolean }) => {
          limit: (n: number) => PromiseLike<{
            data: Array<Record<string, unknown>> | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };
};

/** O PostgREST devolve o embed como objeto ou como array de um item, conforme o tipo gerado. */
function autorName(autor: AutorEmbed): string | null {
  if (!autor) return null;
  const row = Array.isArray(autor) ? autor[0] : autor;
  return row?.name ?? null;
}

export function useGoalsHistory(profileId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['goals-history', profileId],
    queryFn: async (): Promise<GoalHistoryEntry[]> => {
      if (!profileId) return [];

      const db = supabase as unknown as LeituraHistorico;
      const { data, error } = await db
        .from('goals_configuration_history')
        .select(SELECT)
        .eq('profile_id', profileId)
        .order('valid_from', { ascending: false })
        .limit(GOALS_HISTORY_LIMIT);

      if (error) throw error;

      return (data ?? []).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        goal_type: String(row.goal_type),
        daily_target: Number(row.daily_target),
        weekly_target: Number(row.weekly_target),
        monthly_target: Number(row.monthly_target),
        is_active: row.is_active !== false,
        valid_from: String(row.valid_from),
        valid_to: (row.valid_to as string | null) ?? null,
        author_name: autorName(row.profiles as AutorEmbed),
      }));
    },
    enabled: !!profileId && enabled,
  });
}
