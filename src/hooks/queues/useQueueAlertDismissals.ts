import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import { describeAccessError } from '@/lib/rlsError';
import type { QueueAlert } from '@/hooks/business/useQueueGoals';

/**
 * FILA-PER — o "dispensar" do alerta de fila era `useState<Set>` na tela: sumia
 * ao recarregar e não deixava rastro de quem dispensou o quê, com que valor.
 *
 * A tabela `public.queue_alert_dismissals` já existia em produção (criada por
 * outro agente, sem consumidor). Cada dispensa é um registro com a medição do
 * momento; o alerta volta por um registro `restore`. O que vale é o registro
 * MAIS RECENTE de (fila, tipo de alerta) do próprio usuário — o histórico fica
 * na tabela.
 */

/** Chave da tela: a mesma que o alerta usa (fila + tipo). */
export function alertDismissKey(queueId: string, alertType: string): string {
  return `${queueId}-${alertType}`;
}

/** Linha crua da tabela (o que a leitura pede). */
interface DismissalRow {
  queue_id: string;
  alert_type: string;
  kind: string;
  created_at: string;
}

/** Par (fila, tipo) de uma chave — a chave é string `fila-tipo`, e fila é UUID. */
export interface AlertaDispensado {
  queueId: string;
  alertType: string;
}

/**
 * Converte as linhas (mais recentes primeiro) no conjunto de alertas hoje
 * dispensados: a PRIMEIRA linha de cada (fila, tipo) é a que vale. O par
 * original fica guardado porque a chave (`fila-tipo`) não é reversível: o id
 * da fila também tem hífen.
 */
export function mapDismissals(rows: DismissalRow[] | null): {
  dispensados: Set<string>;
  porChave: Record<string, AlertaDispensado>;
} {
  const dispensados = new Set<string>();
  const porChave: Record<string, AlertaDispensado> = {};
  const vistos = new Set<string>();
  for (const row of rows ?? []) {
    const chave = alertDismissKey(row.queue_id, row.alert_type);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    porChave[chave] = { queueId: row.queue_id, alertType: row.alert_type };
    if (row.kind === 'dismiss') dispensados.add(chave);
  }
  return { dispensados, porChave };
}

/** Teto de linhas lidas: o histórico é append-only, ler tudo não escala. */
const LIMITE_LEITURA = 300;

/**
 * Leitura tolerante: a dispensa é conforto, não requisito da tela. Falha de
 * rede (ou base sem a migration) devolve erro em vez de derrubar a lista de filas.
 */
async function lerDispensas(): Promise<{ data: unknown; error: unknown }> {
  try {
    return await supabase
      .from('queue_alert_dismissals')
      .select('queue_id, alert_type, kind, created_at')
      .order('created_at', { ascending: false })
      .limit(LIMITE_LEITURA);
  } catch (e) {
    return { data: null, error: e };
  }
}

export function useQueueAlertDismissals() {
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(new Set());
  const [porChave, setPorChave] = useState<Record<string, AlertaDispensado>>({});
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  const aplicar = useCallback((data: unknown, error: unknown) => {
    if (error) {
      // Base sem a migration: a tela continua funcionando, mas diz que não leu.
      log.error('Failed to load queue alert dismissals:', error);
      setErro(describeAccessError(error));
      setDismissedKeys(new Set());
      setLoading(false);
      return;
    }
    setErro(null);
    const mapeado = mapDismissals((data ?? null) as DismissalRow[] | null);
    setDismissedKeys(mapeado.dispensados);
    setPorChave(mapeado.porChave);
    setLoading(false);
  }, []);

  const recarregar = useCallback(async () => {
    const { data, error } = await lerDispensas();
    if (!montadoRef.current) return;
    aplicar(data, error);
  }, [aplicar]);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data, error } = await lerDispensas();
      if (!ativo || !montadoRef.current) return;
      aplicar(data, error);
    })();
    return () => { ativo = false; };
  }, [aplicar]);

  /** Dispensa com a medição do momento: é isso que dá histórico ao alerta. */
  const dismiss = useCallback(async (alert: QueueAlert) => {
    // Otimista: o botão responde na hora; a leitura seguinte confirma no banco.
    const chave = alertDismissKey(alert.queueId, alert.type);
    setDismissedKeys(prev => new Set([...prev, chave]));
    setPorChave(prev => ({ ...prev, [chave]: { queueId: alert.queueId, alertType: alert.type } }));
    let error: unknown = null;
    try {
      const resposta = await supabase.from('queue_alert_dismissals').insert({
        queue_id: alert.queueId,
        alert_type: alert.type,
        kind: 'dismiss',
        severity: alert.severity,
        metric_value: alert.currentValue,
        threshold_value: alert.threshold,
      });
      error = resposta?.error ?? null;
    } catch (e) {
      error = e;
    }
    if (error) {
      log.error('Failed to persist queue alert dismissal:', error);
      setErro(describeAccessError(error));
      // Não persistiu: o alerta volta, em vez de fingir que sumiu.
      setDismissedKeys(prev => {
        const next = new Set(prev);
        next.delete(chave);
        return next;
      });
      return;
    }
    setErro(null);
  }, []);

  /** Devolve TODOS os alertas dispensados (registro `restore`, sem apagar histórico). */
  const restoreAll = useCallback(async () => {
    const dispensados = [...dismissedKeys];
    if (dispensados.length === 0) return;
    setDismissedKeys(new Set());
    const linhas = dispensados
      .map(chave => porChave[chave])
      .filter((par): par is AlertaDispensado => Boolean(par))
      .map(par => ({ queue_id: par.queueId, alert_type: par.alertType, kind: 'restore' }));
    if (linhas.length === 0) return;
    let error: unknown = null;
    try {
      const resposta = await supabase.from('queue_alert_dismissals').insert(linhas);
      error = resposta?.error ?? null;
    } catch (e) {
      error = e;
    }
    if (error) {
      log.error('Failed to restore queue alerts:', error);
      setErro(describeAccessError(error));
      await recarregar();
      return;
    }
    setErro(null);
  }, [dismissedKeys, porChave, recarregar]);

  return { dismissedKeys, dispensados: dismissedKeys.size, loading, erro, dismiss, restoreAll, recarregar };
}
