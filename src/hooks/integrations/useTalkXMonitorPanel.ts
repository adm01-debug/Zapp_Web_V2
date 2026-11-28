// X140/X144 — painel do monitor numa consulta só.
//
// Antes: a tela lia 2.000 destinatários a cada 5 s e somava no navegador
// (`useTalkXMonitor.buildRateByMinute`), o que não escala e deixa a conta exposta
// ao que coube na página. A RPC `talkx_monitor_panel` (20261011003003) já devolve
// KPIs, comparativos, spark, série com zeros, pico de respostas e a saúde do motor
// — pronta, agregada no banco e escopada por campanha/dono.
//
// Aqui só se lê e se tipa. A tela consome `panel`; quando a RPC falha, `isError`
// fica verdadeiro (o kit mostra o estado de erro com "Tentar de novo").
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseHelpers';

export interface TalkXMonitorPanelKpis {
  sent: number;
  delivered: number;
  replied: number;
  failed: number;
  optouts: number;
  to_confirm: number;
  skipped: number;
  remaining: number;
  total: number;
  delivery_rate_pct: number | null;
  optout_rate_pct: number | null;
}

export interface TalkXMonitorPanelSeriesPoint {
  t: string;
  sent: number;
  delivered: number;
  replied: number;
  failed: number;
}

export interface TalkXMonitorPanelSpark {
  sent?: number[];
  delivered?: number[];
  replied?: number[];
  failed?: number[];
}

export interface TalkXMonitorPanelMotor {
  [key: string]: unknown;
}

export interface TalkXMonitorPanelHealth {
  worker_state: string;
  pause_reason: string | null;
  last_activity_at: string | null;
  rate_per_minute: number | null;
  recommendation_code: string;
  motor?: TalkXMonitorPanelMotor | null;
}

export interface TalkXMonitorPanelPayload {
  kpis: TalkXMonitorPanelKpis;
  vs_yesterday: {
    replied?: { today: number; yesterday: number };
    failed?: { today: number; yesterday: number };
  } | null;
  forecast: {
    per_minute: number | null;
    pct_vs_forecast: number | null;
    estimated_end: string | null;
  } | null;
  spark: TalkXMonitorPanelSpark | null;
  series: TalkXMonitorPanelSeriesPoint[];
  reply_peak: { last_10_min: number; previous_10_min: number };
  health: TalkXMonitorPanelHealth;
}

export interface UseTalkXMonitorPanelOptions {
  /** Janela da série em minutos (RPC: `p_window_minutes`). */
  windowMinutes?: number;
  /** Granularidade da série (RPC: `p_bucket`). */
  bucket?: 'minute' | 'hour' | 'day';
  /** Dia específico (`p_day`) — o filtro de data do cabeçalho. */
  day?: string | null;
  /** Segmentação (`p_segment_id`) — o filtro de público do cabeçalho. */
  segmentId?: string | null;
  /** Intervalo de atualização; `false` desliga (canal ao vivo). */
  refetchInterval?: number | false;
}

export interface UseTalkXMonitorPanelResult {
  panel: TalkXMonitorPanelPayload | undefined;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

/** Nome estável do erro: a tela não precisa saber se veio da RPC ou da rede. */
const PANEL_ERROR = 'talkx-monitor-panel: falha ao consultar talkx_monitor_panel';

export function useTalkXMonitorPanel(
  campaignId: string | null | undefined,
  options: UseTalkXMonitorPanelOptions = {},
): UseTalkXMonitorPanelResult {
  const {
    windowMinutes = 60,
    bucket = 'minute',
    day = null,
    segmentId = null,
    refetchInterval = 10_000,
  } = options;

  const query = useQuery({
    queryKey: ['talkx-monitor-panel', campaignId, windowMinutes, bucket, day, segmentId],
    queryFn: async (): Promise<TalkXMonitorPanelPayload> => {
      const { data, error } = await supabase.rpc('talkx_monitor_panel', {
        p_campaign_id: campaignId ?? '',
        p_window_minutes: windowMinutes,
        p_bucket: bucket,
        // A RPC aceita NULL em p_day/p_segment_id; `undefined` deixaria o
        // parâmetro de fora e o default do banco valeria — o que não é o mesmo
        // que "sem filtro" quando o default é outro dia.
        p_day: day ?? undefined,
        p_segment_id: segmentId ?? undefined,
      });
      if (error) throw new Error(PANEL_ERROR);
      // Shape inesperado (ex.: jsonb nulo) não pode derrubar a tela.
      if (!data || typeof data !== 'object') throw new Error(PANEL_ERROR);
      return data as unknown as TalkXMonitorPanelPayload;
    },
    enabled: !!campaignId,
    staleTime: 5_000,
    refetchInterval: refetchInterval === false ? false : refetchInterval,
    retry: 1,
  });

  return {
    panel: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: (query.error as Error | null) ?? null,
    refetch: () => void query.refetch(),
  };
}