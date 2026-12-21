import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { ACTION_TYPES } from '@/components/automations/automationConstants';

/** Quantas execuções a tela mostra — índice `(automation_id, created_at DESC)`. */
export const LIMITE_DE_EXECUCOES = 50;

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
  contact: { name: string | null; phone: string | null } | null;
}

/**
 * `actions_applied` e `actions_skipped` são `to_jsonb(text[])` no
 * `run_automations`: array de strings como `send_message:<id da mensagem>` ou
 * `add_tag: tag nao informada`. Qualquer outro formato vira lista vazia em vez
 * de quebrar a tela.
 */
export function listaDeAcoes(valor: Json): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((item): item is string => typeof item === 'string');
}

/**
 * Separa `send_message:<uuid>` em rótulo em pt-BR ("Enviar Mensagem") e o
 * detalhe que veio do banco. Tipo desconhecido mantém o texto cru: o histórico
 * não pode esconder uma ação que a automação registrou.
 */
export function descreverAcao(entrada: string): { rotulo: string; detalhe: string } {
  const separador = entrada.indexOf(':');
  const tipo = separador === -1 ? entrada : entrada.slice(0, separador);
  const detalhe = separador === -1 ? '' : entrada.slice(separador + 1).trim();
  const conhecida = ACTION_TYPES.find((acao) => acao.type === tipo);
  return { rotulo: conhecida?.label ?? tipo, detalhe };
}

/**
 * Histórico de `automation_executions` de UMA automação.
 *
 * A tabela só tem SELECT para admin/supervisor
 * (policy "Authenticated can view automation executions", migration
 * 20261205170000). Para um agente a RLS devolve zero linhas, não erro — por
 * isso quem chama só abre esta tela para admin/supervisor.
 */
export function useAutomationExecutions(automationId: string | null) {
  return useQuery({
    queryKey: ['automation-executions', automationId],
    enabled: !!automationId,
    queryFn: async (): Promise<AutomationExecutionRow[]> => {
      const { data, error } = await supabase
        .from('automation_executions')
        .select('*, contact:contacts(name, phone)')
        .eq('automation_id', automationId as string)
        .order('created_at', { ascending: false })
        .limit(LIMITE_DE_EXECUCOES);
      if (error) throw error;
      return (data ?? []) as unknown as AutomationExecutionRow[];
    },
  });
}
