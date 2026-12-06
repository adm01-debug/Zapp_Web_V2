import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Tempo de espera por fila, medido pelo servidor.
 *
 * A RPC `inbox_wait_summary` existe no banco e NENHUMA tela a chamava. Ela é a única
 * medição de espera que funciona hoje: a métrica `avg_wait_minutes` de
 * `rpc_queue_goal_metrics` depende de `queue_positions`, que está vazia em produção
 * (reconhecimento de 06/12/2026), então a tela de Filas nunca mostrou espera nenhuma.
 *
 * O que a RPC devolve, por fila visível ao usuário (ela mesma aplica
 * `is_contact_visible_to_user`): quantas conversas estão em `waiting`, há quanto tempo
 * espera a mais antiga e a idade média das conversas abertas.
 */
export interface QueueWaitSummary {
  /** `null` = conversas sem fila atribuída. */
  queueId: string | null;
  waitingCount: number;
  /** Segundos da espera mais longa; `null` quando ninguém está em espera. */
  maxWaitSeconds: number | null;
  /** Segundos de idade média das conversas abertas (inclui as já atribuídas). */
  avgOpenSeconds: number | null;
}

/** Linha crua da RPC — `bigint` pode chegar como número ou texto pelo PostgREST. */
interface WaitSummaryRow {
  queue_id: string | null;
  waiting_count: number | string | null;
  max_wait_seconds: number | string | null;
  avg_open_seconds: number | string | null;
}

/** Número finito ou `null`: o que não é medida não pode virar 0 na tela. */
function numeroOuNulo(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

export function mapWaitSummaryRows(rows: WaitSummaryRow[] | null): {
  porFila: Record<string, QueueWaitSummary>;
  semFila: QueueWaitSummary | null;
} {
  const porFila: Record<string, QueueWaitSummary> = {};
  let semFila: QueueWaitSummary | null = null;
  for (const row of rows ?? []) {
    const resumo: QueueWaitSummary = {
      queueId: row.queue_id ?? null,
      waitingCount: numeroOuNulo(row.waiting_count) ?? 0,
      maxWaitSeconds: numeroOuNulo(row.max_wait_seconds),
      avgOpenSeconds: numeroOuNulo(row.avg_open_seconds),
    };
    if (resumo.queueId) porFila[resumo.queueId] = resumo;
    else semFila = resumo;
  }
  return { porFila, semFila };
}

export function useInboxWaitSummary() {
  const [porFila, setPorFila] = useState<Record<string, QueueWaitSummary>>({});
  const [semFila, setSemFila] = useState<QueueWaitSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const montadoRef = useRef(true);

  useEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  // Aplica a resposta da RPC. Fica fora do efeito para o recarregar manual reusar.
  const aplicar = useCallback((data: unknown, error: unknown) => {
    if (error) {
      // Recusa do servidor não pode virar "0 em espera": a tela diz que não mediu.
      log.error('Failed to load inbox wait summary:', error);
      setErro(describeAccessError(error));
      setPorFila({});
      setSemFila(null);
      setLoading(false);
      return;
    }
    const mapeado = mapWaitSummaryRows((data ?? null) as WaitSummaryRow[] | null);
    setErro(null);
    setPorFila(mapeado.porFila);
    setSemFila(mapeado.semFila);
    setLoading(false);
  }, []);

  const recarregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('inbox_wait_summary');
    if (!montadoRef.current) return;
    aplicar(data, error);
  }, [aplicar]);

  // A leitura vive DENTRO do efeito e só escreve estado depois do `await`: setState
  // síncrono em corpo de efeito encadeia renders (react-hooks/set-state-in-effect).
  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data, error } = await supabase.rpc('inbox_wait_summary');
      if (!ativo || !montadoRef.current) return;
      aplicar(data, error);
    })();
    return () => { ativo = false; };
  }, [aplicar]);

  return { porFila, semFila, loading, erro, recarregar };
}
