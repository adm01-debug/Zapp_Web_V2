import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/** Janelas oferecidas na tela: 24 h e 7 dias (o banco aceita 1..168 horas). */
export type WebhookAuthWindow = 24 | 168;

export interface WebhookAuthMotivoCount {
  motivo: string;
  total: number;
}

export interface WebhookAuthInstanciaCount {
  instance: string;
  total: number;
}

/** Resposta de `webhook_auth_event_series(p_horas)`. */
export interface WebhookAuthSeries {
  total: number;
  por_hora: Array<{ bucket: string; total: number }>;
  por_motivo: WebhookAuthMotivoCount[];
  por_instancia: WebhookAuthInstanciaCount[];
  limiar: number;
}

/** RPC que ainda não está em `types.ts`. */
type WebhookAuthSeriesRpc = (
  name: string,
  args: Record<string, unknown>
) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;

export const WEBHOOK_AUTH_EVENTS_KEY = 'webhook-auth-events';

function normalizar(bruto: unknown): WebhookAuthSeries {
  const serie = (bruto ?? {}) as Partial<WebhookAuthSeries>;
  return {
    total: Number(serie.total ?? 0),
    por_hora: Array.isArray(serie.por_hora) ? serie.por_hora : [],
    por_motivo: Array.isArray(serie.por_motivo) ? serie.por_motivo : [],
    por_instancia: Array.isArray(serie.por_instancia) ? serie.por_instancia : [],
    limiar: Number(serie.limiar ?? 0),
  };
}

/**
 * Falhas de autenticação que o webhook da Evolution registrou, contadas NO BANCO.
 *
 * `webhook_auth_event_series(p_horas)` (STABLE SECURITY DEFINER, exige
 * admin/supervisor) devolve o total da janela, a série por hora, o motivo e a
 * instância. Antes da E021 a rejeição morria no `console.log` e ninguém
 * descobria que uma instância estava mandando credencial errada.
 */
export function useWebhookAuthEvents(janelaInicial: WebhookAuthWindow = 24) {
  const [janela, setJanela] = useState<WebhookAuthWindow>(janelaInicial);

  const { data, isLoading, isFetching, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: [WEBHOOK_AUTH_EVENTS_KEY, janela],
    queryFn: async (): Promise<WebhookAuthSeries> => {
      const rpc = (supabase as unknown as { rpc: WebhookAuthSeriesRpc }).rpc.bind(supabase);
      const { data: bruto, error: erroRpc } = await rpc('webhook_auth_event_series', {
        p_horas: janela,
      });
      if (erroRpc) throw erroRpc;
      return normalizar(bruto);
    },
    staleTime: 60_000,
  });

  const serie = useMemo(() => data ?? normalizar(null), [data]);
  const motivos = useMemo(
    () => [...serie.por_motivo].sort((a, b) => b.total - a.total),
    [serie.por_motivo],
  );
  const instancias = useMemo(
    () => [...serie.por_instancia].sort((a, b) => b.total - a.total),
    [serie.por_instancia],
  );

  return {
    serie,
    motivos,
    instancias,
    janela,
    setJanela,
    isLoading,
    isFetching,
    vazio: serie.total === 0,
    /** Mensagem pronta para a tela; erro de RLS não vaza texto cru do Postgres. */
    errorMessage: error
      ? isAccessDeniedError(error)
        ? describeAccessError(error)
        : 'Não foi possível ler as falhas de autenticação do webhook. Tente novamente.'
      : null,
    lastUpdated: dataUpdatedAt ? new Date(dataUpdatedAt) : null,
    refetch,
  };
}