// X074 — mapa de calor agregado no servidor (RPC `talkx_campaign_heatmap`).
// O relatório (tela 14) montava a grade de Envios sobre uma amostra de até
// REPORT_SAMPLE_LIMIT destinatários; a RPC conta a campanha inteira.
//
// Atenção ao significado: `dow`/`hour` agrupam por hora de ENVIO (`sent_at`) e
// `sent`/`delivered`/`replied` contam dentro desse balde. A métrica `responded`
// usa `responded_dow`/`responded_hour` (hora da resposta, `replied_at`), que é o
// que a aba "Respostas" do relatório mostra.
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseHelpers';

export type TalkXHeatmapRpcMetric = 'sent' | 'delivered' | 'replied' | 'responded';

export interface TalkXHeatmapRpcCell {
  dow: number;
  hour: number;
  sent?: number | null;
  delivered?: number | null;
  replied?: number | null;
  responded_dow?: number | null;
  responded_hour?: number | null;
  responded?: number | null;
}

export interface TalkXHeatmapRpcPayload {
  campaign_id?: string;
  tz?: string;
  cells?: TalkXHeatmapRpcCell[];
}

export interface TalkXHeatmapGrid {
  /** Grade 7x24, linha 0 = segunda (mesma convenção de talkxReportHeatmapFromTimestamps). */
  grid: number[][];
  /** Fuso em que a RPC agrupou (hoje fixo America/Sao_Paulo no banco). */
  tz: string | null;
}

/**
 * Converte as células da RPC (dow 0 = domingo, convenção do Postgres) numa grade
 * 7x24 com a linha 0 = segunda. Payload sem `cells` (ex.: mock de outra RPC) dá
 * null para quem chama cair na amostra do cliente em vez de mostrar tudo zerado.
 */
export function talkxHeatmapCellsToGrid(
  payload: TalkXHeatmapRpcPayload | null | undefined,
  metric: TalkXHeatmapRpcMetric,
): TalkXHeatmapGrid | null {
  if (!payload || !Array.isArray(payload.cells)) return null;
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const byRespondedAt = metric === 'responded';
  for (const cell of payload.cells) {
    const dow = Number(byRespondedAt ? cell?.responded_dow : cell?.dow);
    const hour = Number(byRespondedAt ? cell?.responded_hour : cell?.hour);
    if (!Number.isInteger(dow) || dow < 0 || dow > 6) continue;
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    grid[(dow + 6) % 7][hour] += Number(cell[metric]) || 0;
  }
  return { grid, tz: typeof payload.tz === 'string' ? payload.tz : null };
}

/**
 * A RPC anterior à X074 só devolve dow/hour/sent/delivered/replied. Sem
 * `responded`, a grade de respostas do servidor ficaria zerada e esconderia a
 * amostra do cliente — então quem chama deve ignorá-la.
 */
export function talkxHeatmapHasRespondedBuckets(payload: TalkXHeatmapRpcPayload | null | undefined): boolean {
  if (!payload || !Array.isArray(payload.cells)) return false;
  return payload.cells.some((cell) => cell?.responded !== null && cell?.responded !== undefined);
}

export function useTalkXCampaignHeatmap(campaignId: string | null | undefined) {
  return useQuery({
    queryKey: ['talkx-campaign-heatmap', campaignId],
    queryFn: async (): Promise<TalkXHeatmapRpcPayload | null> => {
      const { data, error } = await supabase.rpc('talkx_campaign_heatmap', { p_campaign_id: campaignId ?? '' });
      if (error) throw error;
      return (data ?? null) as unknown as TalkXHeatmapRpcPayload | null;
    },
    enabled: !!campaignId,
    staleTime: 60_000,
    // 42501 (sem permissão) não melhora com retry; o relatório cai na amostra.
    retry: false,
  });
}
