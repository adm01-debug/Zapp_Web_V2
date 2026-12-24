import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import type { QueueAlert } from '@/hooks/business/useQueueGoals';

/**
 * FILA-PER: a dispensa do alerta de fila vira registro no banco.
 *
 * Antes a dispensa morava em `useState<Set<string>>` dentro de `QueuesView`: recarregar a tela
 * devolvia o alerta e não existia histórico de quem dispensou, quando, nem qual valor foi medido.
 * A tabela `public.queue_alert_dismissals` é append-only — cada dispensa e cada reexibição é uma
 * linha —, então o histórico inteiro do alerta fica guardado.
 */
export type QueueAlertKind = 'dismiss' | 'restore';

/** Registro mais recente de uma fila/tipo para o usuário logado. */
export interface QueueAlertDismissalState {
  kind: QueueAlertKind;
  severity: QueueAlert['severity'];
  createdAt: string;
}

export interface QueueAlertDismissalRow {
  id: string;
  queue_id: string;
  alert_type: QueueAlert['type'];
  kind: QueueAlertKind;
  severity: QueueAlert['severity'];
  metric_value: number | null;
  created_at: string;
}

const PESO_SEVERIDADE: Record<QueueAlert['severity'], number> = { warning: 1, critical: 2 };

/** Chave estável do alerta — mesma usada em `QueueAlertsDisplay` como `key`. */
export function chaveDoAlerta(queueId: string, alertType: QueueAlert['type']): string {
  return `${queueId}-${alertType}`;
}

/**
 * O alerta escondido só continua escondido enquanto o porte atual não passar o porte dispensado:
 * um alerta que era "atenção" e virou "crítico" reaparece sozinho. `restore` sempre mostra.
 */
export function alertaDispensado(
  registro: QueueAlertDismissalState | undefined,
  severityAtual: QueueAlert['severity'],
): boolean {
  if (!registro) return false;
  if (registro.kind === 'restore') return false;
  return PESO_SEVERIDADE[severityAtual] <= PESO_SEVERIDADE[registro.severity];
}

export function useQueueAlertDismissals() {
  const [registros, setRegistros] = useState<QueueAlertDismissalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      // RLS já limita ao usuário logado; o `order desc` garante que o primeiro de cada chave seja
      // o registro mais recente.
      const { data, error } = await supabase
        .from('queue_alert_dismissals')
        .select('id, queue_id, alert_type, kind, severity, metric_value, created_at')
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) {
        log.error('Error fetching queue alert dismissals:', error);
        setErro(error.message);
        setRegistros([]);
      } else {
        setErro(null);
        setRegistros((data ?? []) as QueueAlertDismissalRow[]);
      }
    } catch (e) {
      // Tabela ainda não existe no ambiente (migration não aplicada) ou cliente indisponível:
      // a tela de filas não pode quebrar por causa da dispensa, então segue sem histórico.
      log.error('Error fetching queue alert dismissals:', e);
      setErro(e instanceof Error ? e.message : 'Falha ao carregar as dispensas');
      setRegistros([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount padrão do repo (mesmo de useQueueGoals/useInboxWaitSummary), sem estado derivado de props para sincronizar.
    void carregar();
  }, [carregar]);

  /** Primeiro registro de cada chave = o mais recente (a lista vem ordenada desc). */
  const maisRecente = useMemo(() => {
    const mapa = new Map<string, QueueAlertDismissalState>();
    registros.forEach((r) => {
      const chave = chaveDoAlerta(r.queue_id, r.alert_type);
      if (!mapa.has(chave)) {
        mapa.set(chave, { kind: r.kind, severity: r.severity, createdAt: r.created_at });
      }
    });
    return mapa;
  }, [registros]);

  const registrar = useCallback(
    async (alert: QueueAlert, kind: QueueAlertKind) => {
      try {
        const { data: sessao } = await supabase.auth.getUser();
        const profileId = sessao?.user?.id;
        if (!profileId) {
          setErro('Sessão expirada: entre novamente para registrar a dispensa.');
          return false;
        }

        const resposta = await supabase.from('queue_alert_dismissals').insert({
          queue_id: alert.queueId,
          alert_type: alert.type,
          kind,
          severity: alert.severity,
          metric_value: alert.currentValue,
          threshold_value: alert.threshold,
          profile_id: profileId,
        });

        if (resposta?.error) {
          log.error('Error saving queue alert dismissal:', resposta.error);
          setErro(resposta.error.message);
          return false;
        }
      } catch (e) {
        log.error('Error saving queue alert dismissal:', e);
        setErro(e instanceof Error ? e.message : 'Falha ao registrar a dispensa');
        return false;
      }
      await carregar();
      return true;
    },
    [carregar],
  );

  const dismiss = useCallback((alert: QueueAlert) => registrar(alert, 'dismiss'), [registrar]);
  const restore = useCallback((alert: QueueAlert) => registrar(alert, 'restore'), [registrar]);

  return { maisRecente, loading, erro, dismiss, restore, recarregar: carregar };
}