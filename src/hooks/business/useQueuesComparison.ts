import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { subDays } from 'date-fns';
import { log } from '@/lib/logger';

interface QueuePerformance {
  id: string;
  name: string;
  color: string;
  totalContacts: number;
  assignedContacts: number;
  waitingContacts: number;
  totalMessages: number;
  avgMessagesPerContact: number;
  agentsCount: number;
}

interface DateRange {
  from: Date;
  to: Date;
}

export function useQueuesComparison(dateRange: DateRange) {
  const [queuesPerformance, setQueuesPerformance] = useState<QueuePerformance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const isMountedRef = useRef(true);
  // Número da consulta em andamento: trocar o período começa outra comparação e só a última
  // pode publicar resultado (ou liberar o carregamento). Sem isso, a resposta de um período
  // antigo que chega atrasada sobrescrevia a comparação mais recente.
  const requestIdRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchComparison = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    const isCurrent = () => isMountedRef.current && requestIdRef.current === requestId;

    try {
      setLoading(true);
      setError(false);

      // Fetch all queues
      const { data: queues, error: queuesError } = await supabase
        .from('queues')
        .select('id, name, color')
        .eq('is_active', true);

      if (queuesError) throw queuesError;
      // Consulta já substituída por outra troca de período: não segue consultando o banco nem
      // mexe no carregamento (a consulta mais nova é quem manda no loading).
      if (!isCurrent()) return;
      if (!queues || queues.length === 0) {
        if (isCurrent()) {
          setQueuesPerformance([]);
          setLoading(false);
        }
        return;
      }

      const { data: members, error: membersError } = await supabase
        .from('queue_members')
        .select('queue_id, profile_id')
        .eq('is_active', true);

      if (membersError) throw membersError;

      // Contagem no banco: baixar contatos e mensagens parava nas primeiras 1.000 linhas e a
      // comparação saía menor que o real.
      const performance: QueuePerformance[] = await Promise.all(queues.map(async (queue) => {
        const [contatos, atribuidos, mensagens] = await Promise.all([
          supabase
            .from('contacts')
            .select('id', { count: 'exact', head: true })
            .eq('queue_id', queue.id),
          supabase
            .from('contacts')
            .select('id', { count: 'exact', head: true })
            .eq('queue_id', queue.id)
            .not('assigned_to', 'is', null),
          supabase
            .from('messages')
            .select('id, contacts!inner(queue_id)', { count: 'exact', head: true })
            .eq('contacts.queue_id', queue.id)
            .gte('created_at', dateRange.from.toISOString())
            .lte('created_at', dateRange.to.toISOString()),
        ]);
        const falha = contatos.error ?? atribuidos.error ?? mensagens.error;
        if (falha) throw falha;

        const totalContacts = contatos.count ?? 0;
        const assignedContacts = atribuidos.count ?? 0;
        const totalMessages = mensagens.count ?? 0;

        return {
          id: queue.id,
          name: queue.name,
          color: queue.color,
          totalContacts,
          assignedContacts,
          waitingContacts: totalContacts - assignedContacts,
          totalMessages,
          avgMessagesPerContact: totalContacts > 0
            ? Math.round(totalMessages / totalContacts * 10) / 10
            : 0,
          agentsCount: members?.filter(m => m.queue_id === queue.id).length ?? 0,
        };
      }));

      // Sort by total contacts descending
      performance.sort((a, b) => b.totalContacts - a.totalContacts);

      // Revalida antes de publicar: a comparação de um período já substituído não sobrescreve
      // o resultado mais recente.
      if (!isCurrent()) return;
      setQueuesPerformance(performance);
    } catch (error) {
      log.error('Error fetching queues comparison:', error);
      if (isCurrent()) setError(true);
    } finally {
      // Só a consulta mais recente libera o carregamento; uma resposta obsoleta sai sem mexer
      // nele (a consulta que a substituiu é quem o libera).
      if (isCurrent()) {
        setLoading(false);
      }
    }
  }, [dateRange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount/troca-de-período padrão, sem estado derivado de props para sincronizar.
    fetchComparison();
  }, [fetchComparison]);

  return {
    queuesPerformance,
    loading,
    error,
    refetch: fetchComparison,
  };
}
