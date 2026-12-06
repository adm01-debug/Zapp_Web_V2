/**
 * X120 — checagens de lançamento feitas pelo SERVIDOR.
 *
 * A prontidão do passo 3 do wizard era calculada só no navegador (conexão, público,
 * mensagem). A RPC `talkx_campaign_launch_checks(p_campaign_id)` confere no servidor
 * conexão, público, mensagem, template aprovado e alcançabilidade do agendamento, e
 * devolve `[{ code, severity: 'ok'|'warn'|'block', step, count, message }]`.
 *
 * A RPC exige campanha já gravada (rascunho) e o usuário dono/admin. Sem campanha
 * gravada o hook não chama nada; erro de permissão ou rede devolve `checks = null` e
 * a tela segue com a checagem local — o servidor continua sendo a barreira no launch.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseHelpers';

export type TalkXLaunchCheckSeverity = 'ok' | 'warn' | 'block';

export interface TalkXLaunchCheck {
  code: string;
  severity: TalkXLaunchCheckSeverity;
  step: number;
  count: number;
  message: string;
}

type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
};

/** Valida o jsonb da RPC; qualquer forma inesperada vira `null`. */
export function parseLaunchChecks(raw: unknown): TalkXLaunchCheck[] | null {
  if (!Array.isArray(raw)) return null;
  const checks: TalkXLaunchCheck[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') return null;
    const row = entry as Record<string, unknown>;
    const severity = row.severity;
    if (typeof row.code !== 'string') return null;
    if (severity !== 'ok' && severity !== 'warn' && severity !== 'block') return null;
    checks.push({
      code: row.code,
      severity,
      step: typeof row.step === 'number' ? row.step : 0,
      count: typeof row.count === 'number' ? row.count : 0,
      message: typeof row.message === 'string' ? row.message : '',
    });
  }
  return checks;
}

/** Bloqueios do servidor impedem o lançamento; avisos não. */
export function launchBlockers(checks: TalkXLaunchCheck[] | null): TalkXLaunchCheck[] {
  return (checks ?? []).filter((check) => check.severity === 'block');
}

export function useTalkXLaunchChecks(
  campaignId: string | null | undefined,
): { checks: TalkXLaunchCheck[] | null; blockers: TalkXLaunchCheck[]; isLoading: boolean } {
  const enabled = !!campaignId;

  const query = useQuery({
    queryKey: ['talkx-launch-checks', campaignId],
    enabled,
    staleTime: 15_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await (supabase as unknown as RpcClient).rpc(
        'talkx_campaign_launch_checks',
        { p_campaign_id: campaignId },
      );
      if (error) throw error;
      return parseLaunchChecks(data);
    },
  });

  const checks = enabled ? (query.data ?? null) : null;
  return { checks, blockers: launchBlockers(checks), isLoading: enabled && query.isLoading };
}