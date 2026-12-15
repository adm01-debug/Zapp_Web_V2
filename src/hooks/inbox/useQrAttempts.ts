import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Histórico de tentativas de pareamento por QR de UMA conexão (só leitura).
 *
 * Vive em public.qr_attempts: as edges (evolution-api / evolution-webhook)
 * gravam pending / connected / expired / error e o cron `purge-qr-attempts`
 * apaga o que passa de 30 dias. A RLS libera SELECT para quem enxerga a
 * conexão (admin/supervisor), então o front lê direto, sem Edge Function.
 * `error_message` já é uma frase fixa sanitizada (sem token, telefone ou PII).
 */

export const QR_ATTEMPTS_PAGE_SIZE = 20;

const QR_ATTEMPTS_COLUMNS = 'id, status, error_message, created_at';

export type QrAttemptStatus = 'pending' | 'connected' | 'expired' | 'error';

export interface QrAttemptEntry {
  id: string;
  status: string;
  error_message: string | null;
  created_at: string;
}

export interface QrAttemptsPage {
  entries: QrAttemptEntry[];
  /** Total de tentativas retidas (30 dias). */
  total: number;
  /** Tentativas que não pararam em pareamento: expirou ou erro do provedor. */
  failed: number;
}

const QR_ATTEMPT_STATUS_LABELS: Record<QrAttemptStatus, string> = {
  pending: 'Aguardando leitura',
  connected: 'Pareada',
  expired: 'Expirou',
  error: 'Erro',
};

/** Rótulo pt-BR; status desconhecido cai no texto cru (a tela não esconde evento). */
export function qrAttemptStatusLabel(status: string): string {
  return QR_ATTEMPT_STATUS_LABELS[status as QrAttemptStatus] ?? status;
}

export async function fetchQrAttemptsPage(connectionId: string, page: number): Promise<QrAttemptsPage> {
  const from = page * QR_ATTEMPTS_PAGE_SIZE;
  const to = from + QR_ATTEMPTS_PAGE_SIZE - 1;

  const [list, failedRes] = await Promise.all([
    supabase
      .from('qr_attempts')
      .select(QR_ATTEMPTS_COLUMNS, { count: 'exact' })
      .eq('connection_id', connectionId)
      .order('created_at', { ascending: false })
      .range(from, to),
    supabase
      .from('qr_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('connection_id', connectionId)
      .in('status', ['expired', 'error']),
  ]);
  if (list.error) throw list.error;
  if (failedRes.error) throw failedRes.error;

  return {
    entries: (list.data ?? []) as QrAttemptEntry[],
    total: list.count ?? 0,
    failed: failedRes.count ?? 0,
  };
}

export interface QrAttemptsState extends QrAttemptsPage {
  page: number;
  pageCount: number;
  loading: boolean;
  error: string | null;
  setPage: (page: number) => void;
}

/** Carrega sob demanda — só busca quando `enabled` (aba aberta) e há conexão. */
export function useQrAttempts(connectionId: string | null, enabled: boolean): QrAttemptsState {
  const [data, setData] = useState<QrAttemptsPage>({ entries: [], total: 0, failed: 0 });
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Descarta resposta de uma página/conexão que já foi trocada.
  const requestRef = useRef(0);

  const load = useCallback(
    async (targetPage: number) => {
      if (!enabled || !connectionId) return;
      const requestId = ++requestRef.current;
      setLoading(true);
      setError(null);
      try {
        const result = await fetchQrAttemptsPage(connectionId, targetPage);
        if (requestRef.current !== requestId) return;
        setData(result);
      } catch {
        if (requestRef.current !== requestId) return;
        setData({ entries: [], total: 0, failed: 0 });
        setError('Não foi possível carregar as tentativas de QR.');
      } finally {
        if (requestRef.current === requestId) setLoading(false);
      }
    },
    [connectionId, enabled],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-demand padrão (mesmo de useConnectionAuditLogs); sem estado derivado de props.
    if (enabled) void load(page);
  }, [enabled, page, load]);

  return {
    ...data,
    page,
    pageCount: Math.max(1, Math.ceil(data.total / QR_ATTEMPTS_PAGE_SIZE)),
    loading,
    error,
    setPage: (next: number) => setPage(Math.max(0, next)),
  };
}
