/**
 * Tempo até a resposta de uma campanha do Talk X (RPC `talkx_campaign_reply_stats`).
 *
 * Por que RPC e não cálculo no navegador: o relatório lê uma AMOSTRA de
 * `talkx_recipients` (REPORT_SAMPLE_LIMIT envios mais antigos) para montar série e
 * mapa de calor. Média e MEDIANA de tempo de resposta sobre amostra enviesam — a
 * RPC calcula `avg` e `percentile_cont(0.5)` sobre a campanha inteira, no banco.
 *
 * A função é `stable security definer` com gate próprio: fora de `service_role`,
 * exige `is_admin_or_supervisor(auth.uid())` e **lança** `42501`
 * (`talkx_reply_stats_role_required`) — não devolve `{ok:false}`. Por isso quem
 * chama precisa checar o papel antes (a tela não monta o card para agente) e
 * ainda assim tratar o erro.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseHelpers';

export interface TalkXCampaignReplyStats {
  campaign_id: string;
  /** Quantos destinatários responderam (com `sent_at` e `replied_at` preenchidos). */
  replied: number;
  /** Média em segundos; `null` quando ninguém respondeu. */
  avg_reply_seconds: number | null;
  /** Mediana em segundos; `null` quando ninguém respondeu. */
  median_reply_seconds: number | null;
}

export function useTalkXCampaignReplyStats(campaignId: string | null, enabled = true) {
  return useQuery<TalkXCampaignReplyStats | null>({
    queryKey: ['talkx-campaign-reply-stats', campaignId],
    enabled: Boolean(campaignId) && enabled,
    staleTime: 60_000,
    retry: false, // 42501 (sem papel) não melhora com nova tentativa
    queryFn: async () => {
      const { data, error } = await supabase.rpc('talkx_campaign_reply_stats', {
        p_campaign_id: campaignId as string,
      });
      if (error) throw error;
      return (data ?? null) as unknown as TalkXCampaignReplyStats | null;
    },
  });
}
