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
  /** `talkx_engine_health.kind = 'stalled_campaign'` para esta campanha. */
  stalled_campaign?: boolean;
  /** `kind = 'stale_lease'`: destinatário com reserva vencida (worker morreu no meio). */
  stale_lease?: boolean;
  outcome_unknown_24h?: number;
  failure_rate_15m?: number;
  /** `kind = 'cron_run'` (global, só admin/supervisor enxerga; senão `unknown`). */
  cron_status?: string;
}

export interface TalkXMonitorPanelHealth {
  worker_state: string;
  pause_reason: string | null;
  last_activity_at: string | null;
  rate_per_minute: number | null;
  recommendation_code: string;
  /** X033 — espelho de `talkx_engine_health` (cron do motor). `null` = sem sinal. */
  motor?: TalkXMonitorPanelMotor | null;
}

/**
 * X148 — o que o bloco `motor` de `talkx_engine_health` diz sobre o envio desta
 * campanha. `talkx_engine_health` (X033) é escrita pelo cron do motor e não tinha
 * leitor: o card de saúde deduzia "Envio parado" só pelas datas dos destinatários.
 * Sinais ausentes/estranhos viram `null` (o card então usa a dedução local).
 */
export interface TalkXMotorHealthSignal {
  /**
   * `running` = o motor se declarou vivo na última rodada;
   * `stalled` = a última rodada do motor acusou a campanha parada;
   * `paused` = o motor parou a campanha de propósito (pausa automática);
   * `error` = a última rodada do motor falhou (ou o cron não rodou).
   */
  state: 'running' | 'stalled' | 'paused' | 'error';
  /** Linha crua do motor que gerou a leitura (auditoria/ajuda). */
  motor: TalkXMonitorPanelMotor;
}

/**
 * Lê o bloco `motor` de `talkx_monitor_panel` (espelho de `talkx_engine_health`, X033).
 * `null` quando não há sinal nenhum para a campanha — aí o card usa a dedução local
 * pelas datas dos destinatários, que continua valendo.
 */
export function parseTalkXMotorHealth(motor: unknown): TalkXMotorHealthSignal | null {
  if (!motor || typeof motor !== 'object') return null;
  const row = motor as TalkXMonitorPanelMotor;
  const cron = String(row.cron_status ?? '').toLowerCase();
  let state: TalkXMotorHealthSignal['state'];
  if (row.stalled_campaign === true || row.stale_lease === true) state = 'stalled';
  else if (cron === 'error' || cron === 'failed') state = 'error';
  else if (row.stalled_campaign === false) state = 'running';
  else if (cron === 'ok' || cron === 'running' || cron === 'stalled' || cron === 'degraded') state = 'running';
  else return null;
  return { state, motor: row };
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