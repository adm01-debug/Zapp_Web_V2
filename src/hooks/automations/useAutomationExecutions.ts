import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

/**
 * Histórico de execução das automações (`public.automation_executions`).
 *
 * A tabela existia sem leitor nenhum no repositório: `run_automations`
 * (SECURITY DEFINER) grava uma linha por disparo e nada mostrava o resultado.
 * A policy `Authenticated can view automation executions` restringe o SELECT a
 * `is_admin_or_supervisor(auth.uid())`, então para quem não é admin nem
 * supervisor a consulta volta vazia — não é erro, é a RLS fazendo o trabalho.
 */
export interface AutomationExecutionRow {
  id: string;
  automation_id: string;
  contact_id: string | null;
  trigger_type: string;
  event_key: string;
  matched_keyword: string | null;
  actions_planned: Json;
  actions_applied: Json;
  actions_skipped: Json;
  error: string | null;
  created_at: string;
  /** Vem do embed de `contacts`; fica `null` quando a RLS esconde o contato. */
  contact?: { name: string | null; phone: string | null } | null;
}

/** Teto de linhas por consulta: o histórico é trilha, não relatório. */
export const AUTOMATION_EXECUTIONS_LIMIT = 50;

/** Nome usado pelo dialogo de historico (mesmo teto do painel). */
export const LIMITE_DE_EXECUCOES = AUTOMATION_EXECUTIONS_LIMIT;

export function contarAcoes(valor: Json): number {
  return Array.isArray(valor) ? valor.length : 0;
}

/**
 * `actions_applied` e `actions_skipped` sao `to_jsonb(text[])` no
 * `run_automations`: array de strings como `send_message:<id>` ou
 * `add_tag: tag nao informada`. Qualquer outro formato vira lista vazia em vez
 * de quebrar a tela.
 */
export function listaDeAcoes(valor: Json): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((item): item is string => typeof item === 'string');
}

export function useAutomationExecutions(automationId?: string) {
  const { data = [], isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['automation-executions', automationId ?? 'todas'],
    queryFn: async () => {
      let consulta = supabase
        .from('automation_executions')
        .select('id, automation_id, contact_id, trigger_type, event_key, matched_keyword, actions_planned, actions_applied, actions_skipped, error, created_at')
        .order('created_at', { ascending: false })
        .limit(AUTOMATION_EXECUTIONS_LIMIT);

      if (automationId) consulta = consulta.eq('automation_id', automationId);

      const { data: linhas, error: erro } = await consulta;
      if (erro) throw erro;
      return (linhas ?? []) as unknown as AutomationExecutionRow[];
    },
  });

  return {
    /** Alias de `execucoes` consumido pelo dialogo de historico. */
    data,
    execucoes: data,
    isLoading,
    isError,
    error: error as Error | null,
    refetch,
    isFetching,
    /** Quantas execuções falharam — o número que o supervisor procura primeiro. */
    comErro: data.filter((e) => e.error !== null).length,
  };
}
