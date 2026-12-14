import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import type { QueueAlert } from '@/hooks/business/useQueueGoals';

/**
 * FILA-PER: dispensa de alerta de fila PERSISTIDA.
 *
 * Antes, `QueuesView` guardava a dispensa num `Set` de estado local: recarregar a tela
 * trazia o mesmo alerta de volta e nao ficava registro de quem dispensou. Aqui a dispensa
 * vai para `public.queue_alert_dismissals` com o valor medido no momento.
 *
 * Guardar o valor e regra de negocio: se o alerta voltasse a ser escondido apenas pela
 * chave `fila + tipo`, uma fila que piorasse depois continuaria silenciada para todo mundo.
 * A dispensa vale enquanto o valor nao piorar; quando piora, o alerta reaparece.
 */
export interface QueueAlertDismissal {
  id: string;
  queue_id: string;
  alert_type: QueueAlert['type'];
  /** Valor medido no momento da dispensa (numeric pode chegar como texto pelo PostgREST). */
  dismissed_value: number;
  threshold_value: number;
  severity: QueueAlert['severity'];
  dismissed_profile_id: string;
  dismissed_at: string;
  profile_name: string | null;
}

interface DismissalRow {
  id: string;
  queue_id: string;
  alert_type: QueueAlert['type'];
  dismissed_value: number | string;
  threshold_value: number | string;
  severity: QueueAlert['severity'];
  dismissed_profile_id: string;
  dismissed_at: string;
  profiles?: { name: string | null } | null;
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

export function mapDismissalRows(rows: DismissalRow[] | null): QueueAlertDismissal[] {
  return (rows ?? []).map((row) => ({
    id: row.id,
    queue_id: row.queue_id,
    alert_type: row.alert_type,
    dismissed_value: numero(row.dismissed_value),
    threshold_value: numero(row.threshold_value),
    severity: row.severity,
    dismissed_profile_id: row.dismissed_profile_id,
    dismissed_at: row.dismissed_at,
    profile_name: row.profiles?.name ?? null,
  }));
}

/**
 * A dispensa esconde o alerta enquanto a fila nao piora.
 * - `waiting_contacts` / `wait_time` / `messages_pending` sobem: piorou se `atual > dispensado`.
 * - `assignment_rate` cai: piorou se `atual < dispensado`.
 */
export function dispensaCobreAlerta(
  dismissal: Pick<QueueAlertDismissal, 'dismissed_value'>,
  alertType: QueueAlert['type'],
  currentValue: number,
): boolean {
  if (!Number.isFinite(currentValue)) return false;
  return alertType === 'assignment_rate'
    ? currentValue >= dismissal.dismissed_value
    : currentValue <= dismissal.dismissed_value;
}

const SELECT =
  'id, queue_id, alert_type, dismissed_value, threshold_value, severity, dismissed_profile_id, dismissed_at, profiles!queue_alert_dismissals_profile_fk(name)';

export function useQueueAlertDismissals() {
  const [dismissals, setDismissals] = useState<QueueAlertDismissal[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  const ler = useCallback(async () => {
    const { data, error } = await supabase
      .from('queue_alert_dismissals')
      .select(SELECT)
      .order('dismissed_at', { ascending: false })
      .limit(200);
    return { data: data as unknown as DismissalRow[] | null, error };
  }, []);

  const aplicar = useCallback((data: DismissalRow[] | null, error: { message?: string } | null) => {
    if (error) {
      // Sem leitura o alerta aparece (fail-open para alertar, nunca silenciar fila).
      log.error('Failed to load queue alert dismissals:', error);
      setErro(error.message ?? 'Falha ao carregar dispensas de alerta');
      setDismissals([]);
    } else {
      setErro(null);
      setDismissals(mapDismissalRows(data));
    }
  }, []);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    const { data, error } = await ler();
    if (!montadoRef.current) return;
    aplicar(data, error);
    setCarregando(false);
  }, [ler, aplicar]);

  // A leitura vive DENTRO do efeito e so escreve estado depois do `await`: setState
  // sincrono em corpo de efeito encadeia renders (react-hooks/set-state-in-effect).
  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data, error } = await ler();
      if (!ativo || !montadoRef.current) return;
      aplicar(data, error);
      setCarregando(false);
    })();
    return () => { ativo = false; };
  }, [ler, aplicar]);

  /** Dispensa persistida; devolve a dispensa gravada (o chamador so esconde apos o banco confirmar). */
  const dispensar = useCallback(async (alert: QueueAlert): Promise<QueueAlertDismissal | null> => {
    const { data, error } = await supabase
      .from('queue_alert_dismissals')
      .select(SELECT)
      .eq('queue_id', alert.queueId)
      .eq('alert_type', alert.type)
      .limit(1)
      .maybeSingle();

    if (error) {
      log.error('Failed to read previous queue alert dismissal:', error);
    }

    if (data) {
      // Ja havia dispensa: atualiza o valor medido sem criar linha nova (a policy nao da UPDATE).
      const { error: erroApagar } = await supabase
        .from('queue_alert_dismissals')
        .delete()
        .eq('id', (data as unknown as DismissalRow).id);
      if (erroApagar) {
        log.error('Failed to replace queue alert dismissal:', erroApagar);
        return null;
      }
    }

    const { data: criada, error: erroCriar } = await supabase
      .from('queue_alert_dismissals')
      .insert({
        queue_id: alert.queueId,
        alert_type: alert.type,
        dismissed_value: alert.currentValue,
        threshold_value: alert.threshold,
        severity: alert.severity,
      })
      .select(SELECT)
      .maybeSingle();

    if (erroCriar || !criada) {
      log.error('Failed to persist queue alert dismissal:', erroCriar);
      if (montadoRef.current) setErro(erroCriar?.message ?? 'Falha ao salvar dispensa de alerta');
      return null;
    }

    const nova = mapDismissalRows([criada as unknown as DismissalRow])[0];
    if (montadoRef.current) {
      setErro(null);
      setDismissals((prev) => [nova, ...prev.filter((d) => d.id !== nova.id)]);
    }
    return nova;
  }, []);

  /** Reexibe o alerta: apaga a dispensa do proprio autor. */
  const reexibir = useCallback(async (dismissalId: string): Promise<boolean> => {
    const { error } = await supabase.from('queue_alert_dismissals').delete().eq('id', dismissalId);
    if (error) {
      log.error('Failed to remove queue alert dismissal:', error);
      if (montadoRef.current) setErro(error.message ?? 'Falha ao reexibir alerta');
      return false;
    }
    if (montadoRef.current) {
      setErro(null);
      setDismissals((prev) => prev.filter((d) => d.id !== dismissalId));
    }
    return true;
  }, []);

  /** Ultima dispensa de cada chave `fila-tipo`. */
  const porChave = useMemo(() => {
    const mapa: Record<string, QueueAlertDismissal> = {};
    for (const d of dismissals) {
      const chave = `${d.queue_id}-${d.alert_type}`;
      if (!mapa[chave]) mapa[chave] = d;
    }
    return mapa;
  }, [dismissals]);

  return { dismissals, porChave, carregando, erro, dispensar, reexibir, recarregar };
}