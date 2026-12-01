import { supabase } from '@/integrations/supabase/client';

/**
 * Contagens das metas "Contatos Atendidos" e "Taxa de Resolução", compartilhadas pelo painel
 * (useGoalsDashboard) e pelo aviso de conquista (useGoalNotifications): as duas telas não
 * podem medir a mesma meta com regras diferentes.
 */

/**
 * DASH-054: atendimento no período, não contato CRIADO no período. É o mesmo número do KPI do
 * Dashboard (`answeredTodayCount` da RPC `dashboard_kpi`): conversas cuja 1ª mensagem do cliente
 * caiu no período e que tiveram resposta, dos contatos atribuídos ao perfil. Cliente antigo que
 * volta abre uma conversa nova e passa a contar. Para quem não é staff o banco trava
 * `p_agent` no próprio perfil.
 */
export async function contarAtendidosNoPeriodo(profileId: string, from: Date, to: Date): Promise<number> {
  const { data, error } = await supabase.rpc('dashboard_kpi', {
    p_from: from.toISOString(),
    p_until: to.toISOString(),
    p_agent: profileId,
  });
  if (error) throw error;
  const atendidos = Number((data as { answeredTodayCount?: unknown } | null)?.answeredTodayCount ?? 0);
  return Number.isFinite(atendidos) ? atendidos : 0;
}

/**
 * DASH-053: encerramentos feitos pelo perfil no período (`conversation_closures.closed_by`),
 * em vez do estado atual `contacts.conversation_status` de contatos criados no período. Conta
 * linhas no servidor (`head: true`, sem o corte de 1.000 linhas): o banco recusa um segundo
 * encerramento sem reabertura, então cada linha é uma resolução real.
 */
export async function contarEncerramentosNoPeriodo(profileId: string, from: Date, to: Date): Promise<number> {
  const { count, error } = await supabase
    .from('conversation_closures')
    .select('id', { count: 'exact', head: true })
    .eq('closed_by', profileId)
    .gte('created_at', from.toISOString())
    .lte('created_at', to.toISOString());
  if (error) throw error;
  return count ?? 0;
}

/**
 * Encerramentos sobre atendimentos do período, em %. Sem atendimento não há taxa (`null`, não
 * 0%). Teto de 100%: o numerador inclui conversas abertas antes do período e encerradas nele,
 * então pode passar do denominador.
 */
export function taxaDeResolucao(encerramentos: number, atendidos: number): number | null {
  if (!atendidos) return null;
  return Math.min(100, Math.round((encerramentos / atendidos) * 100));
}
