import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/**
 * Números de operação — as RPCs `public.ops_metrics` e `public.get_send_metrics`.
 *
 * As duas existem no banco oficial e NENHUMA tela as chamava: volume por conexão,
 * espera por fila e saúde do envio (falhas, tentativas, latência, erros do provedor) só
 * saíam por SQL. As duas são SECURITY DEFINER e exigem admin ou supervisor
 * (`staff_required` / `forbidden`, SQLSTATE 42501).
 *
 * Limites que o banco impõe e a tela respeita:
 *  - `ops_metrics` aceita APENAS 24, 168 ou 720 horas (`invalid_window_hours`, 22023);
 *  - `get_send_metrics` recusa `p_since` com mais de 30 dias (`period_too_wide`, 22023) —
 *    por isso a janela de 720h manda um minuto de folga, senão o próprio relógio da
 *    requisição já estouraria o piso.
 *
 * Nenhuma coluna, migration ou Edge Function nova.
 */

/** As três janelas que `ops_metrics` aceita. */
export const JANELAS = [
  { horas: 24, label: '24 horas' },
  { horas: 168, label: '7 dias' },
  { horas: 720, label: '30 dias' },
] as const;

export type JanelaHoras = (typeof JANELAS)[number]['horas'];

export interface VolumePorConexao {
  connection_id: string | null;
  connection_name: string | null;
  incoming: number;
  outgoing: number;
  failed: number;
}

export interface EsperaPorFila {
  queue_id: string;
  queue_name: string | null;
  answered: number;
  avg_wait_seconds: number | null;
  p95_wait_seconds: number | null;
}

export interface OpsMetrics {
  window_hours: number;
  since: string;
  connections: VolumePorConexao[];
  queues: EsperaPorFila[];
}

export interface TotaisDeEnvio {
  sending: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  total: number;
}

export interface ErroDoProvedor {
  error_code: string;
  count: number;
}

export interface EnvioPorConexao {
  connection_id: string | null;
  connection_name: string | null;
  total: number;
  failed: number;
}

export interface SendMetrics {
  since: string;
  until: string;
  totals: TotaisDeEnvio;
  failure_rate: number;
  avg_attempts: number;
  latency_p95_ms: number | null;
  top_errors: ErroDoProvedor[];
  by_connection: EnvioPorConexao[];
}

export const chaveOpsMetrics = (horas: JanelaHoras) => ['ops-metrics', horas] as const;
export const chaveSendMetrics = (horas: JanelaHoras) => ['send-metrics', horas] as const;

// Erro cru (nome de tabela, policy ou função) nunca vai para a tela.
function mensagemDeErro(error: unknown, assunto: string): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  return `Não foi possível carregar ${assunto}. Tente novamente.`;
}

/** Segundos em texto curto: `2m 05s`, `1h 12m`, `3d 4h`. */
export function formatarDuracao(segundos: number | null | undefined): string {
  if (segundos === null || segundos === undefined || !Number.isFinite(segundos)) return '—';
  const total = Math.max(0, Math.round(segundos));
  if (total < 60) return `${total}s`;
  if (total < 3600) {
    const m = Math.floor(total / 60);
    return `${m}m ${String(total % 60).padStart(2, '0')}s`;
  }
  if (total < 86400) {
    const h = Math.floor(total / 3600);
    return `${h}h ${String(Math.floor((total % 3600) / 60)).padStart(2, '0')}m`;
  }
  const d = Math.floor(total / 86400);
  return `${d}d ${Math.floor((total % 86400) / 3600)}h`;
}

/** Taxa 0..1 em porcentagem com duas casas. */
export function formatarTaxa(taxa: number | null | undefined): string {
  if (taxa === null || taxa === undefined || !Number.isFinite(taxa)) return '—';
  return `${(taxa * 100).toFixed(2).replace('.', ',')}%`;
}

/** Latência em milissegundos vinda da RPC, em segundos legíveis. */
export function formatarLatencia(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

const formatadorNumero = new Intl.NumberFormat('pt-BR');

export function formatarNumero(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—';
  return formatadorNumero.format(valor);
}

/**
 * @param habilitado so dispara as consultas quando o papel ja carregou E e de
 * admin/supervisor: sem isso a tela gastaria duas requisicoes para receber 42501.
 */
export function useOperacaoMetricas(habilitado: boolean) {
  const [janela, setJanela] = useState<JanelaHoras>(24);

  const ops = useQuery({
    queryKey: chaveOpsMetrics(janela),
    queryFn: async (): Promise<OpsMetrics> => {
      const { data, error } = await supabase.rpc('ops_metrics', { p_window_hours: janela });
      if (error) throw error;
      return data as unknown as OpsMetrics;
    },
    enabled: habilitado,
    staleTime: 60_000,
  });

  const envio = useQuery({
    queryKey: chaveSendMetrics(janela),
    queryFn: async (): Promise<SendMetrics> => {
      // Um minuto de folga: na janela de 30 dias o piso da RPC é `now() - 30 days`.
      const desde = new Date(Date.now() - janela * 3_600_000 + 60_000).toISOString();
      const { data, error } = await supabase.rpc('get_send_metrics', { p_since: desde });
      if (error) throw error;
      return data as unknown as SendMetrics;
    },
    enabled: habilitado,
    staleTime: 60_000,
  });

  const recarregar = async () => {
    if (!habilitado) return;
    await Promise.all([ops.refetch(), envio.refetch()]);
  };

  return {
    janela,
    setJanela,
    ops: ops.data ?? null,
    opsCarregando: ops.isLoading,
    opsErro: ops.error ? mensagemDeErro(ops.error, 'os números de operação') : null,
    envio: envio.data ?? null,
    envioCarregando: envio.isLoading,
    envioErro: envio.error ? mensagemDeErro(envio.error, 'a saúde do envio') : null,
    recarregar,
  };
}
