import type { QueryClient } from '@tanstack/react-query';

/**
 * DASH-047 — mapa evento → query do "Atualizar" do dashboard.
 *
 * Cada indicador da Visão Geral e das abas lê a mesma fonte por um hook próprio,
 * com chave própria. Antes o botão invalidava só 3 chaves: a saudação, o painel
 * "Agora", o gráfico de volume e os cards de SLA/CSAT/sentimento/metas seguiam
 * com o número do carregamento anterior até o F5. Aqui a lista é a fonte única
 * do refresh: acrescentou indicador, acrescenta a chave aqui (e o teste
 * `refreshIndicators.test.ts` cobre a matriz).
 *
 * Chaves com prefixo (ex.: `['goals-messages', ...]`) casam por prefixo, então
 * invalidadas por família cobrem a Visão Geral e a aba de Metas da mesma pessoa.
 */
export const DASHBOARD_INDICATOR_QUERY_KEYS: readonly (readonly string[])[] = [
  // Visão Geral — cabeçalho, saudação, "Agora", volume e saúde de filas.
  ['dashboard'],
  ['dashboard-kpi'],
  ['dashboard-agents'],
  ['dashboard-contact-counts'],
  ['dashboard-queues'],
  ['today-hourly-volume'],
  ['recent-conversation-events'],
  ['system-health-signals'],
  ['my-profile'],
  // SLA, CSAT e sentimento.
  ['sla-metrics'],
  ['sla-history'],
  ['sla-alert-events'],
  ['csat-breakdown'],
  ['sentiment-trend'],
  ['sentiment-recent-alerts'],
  // Metas e gamificação.
  ['goals-messages'],
  ['goals-handled'],
  ['goals-closures'],
  ['goals-config'],
  // IA, previsão de demanda e heatmaps.
  ['ai-stats-widget'],
  ['ai-budget-summary'],
  ['ai-usage-summary'],
  ['ai-usage-cost'],
  ['ai-insights'],
  ['demand-prediction-hourly'],
] as const;

/** Invalida todos os indicadores do dashboard; devolve a promise para o botão
 * só encerrar o giro quando as releituras foram disparadas. */
export function invalidateDashboardIndicators(queryClient: Pick<QueryClient, 'invalidateQueries'>) {
  return Promise.all(
    DASHBOARD_INDICATOR_QUERY_KEYS.map((queryKey) =>
      queryClient.invalidateQueries({ queryKey: [...queryKey] })
    )
  );
}
