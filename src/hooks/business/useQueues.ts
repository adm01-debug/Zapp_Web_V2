 import { useState, useEffect, useCallback, useRef } from 'react';
 import { supabase } from '@/integrations/supabase/client';
  import { QueueService } from '@/services/queue.service';
 import { useSupabaseRealtime } from '@/hooks/realtime/useSupabaseRealtime';
 import { useToast } from '@/hooks/ui/use-toast';
 import { log } from '@/lib/logger';
 
  import type { Queue } from '@/services/queue.service';
  export type { Queue };

export interface QueueMember {
  id: string;
  queue_id: string;
  profile_id: string;
  is_active: boolean;
  created_at: string;
  profile?: {
    id: string;
    name: string;
    avatar_url: string | null;
    is_active: boolean;
  };
}

export interface QueueWithMembers extends Queue {
  members: QueueMember[];
  waiting_count: number;
}

export function useQueues() {
  const [queues, setQueues] = useState<QueueWithMembers[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { toast } = useToast();
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

   const fetchQueues = useCallback(async () => {
     try {
       setLoading(true);
       const [{ data: queuesData, error: queuesError }, { data: membersData, error: membersError }] = await Promise.all([
         QueueService.fetchQueues(),
         QueueService.fetchMembers()
       ]);

       if (queuesError) throw queuesError;
       if (membersError) throw membersError;

       const queueList = queuesData || [];
       // R2-QUE-002: a contagem de espera tem que ser real; zerada aqui, os alertas
       // configurados de fila (QueuesView) nunca disparam.
       const waitingCounts = await QueueService.fetchWaitingCounts(queueList.map(queue => queue.id));

       const queuesWithMembers: QueueWithMembers[] = queueList.map(queue => ({
         ...queue,
         members: (membersData || []).filter(m => m.queue_id === queue.id) as QueueMember[],
         waiting_count: waitingCounts.get(queue.id) ?? 0
       }));

       if (isMountedRef.current) {
         setQueues(queuesWithMembers);
         setError(null);
       }
     } catch (err) {
       log.error('Error fetching queues:', err);
       if (isMountedRef.current) {
         setError(err as Error);
       }
     } finally {
       if (isMountedRef.current) {
         setLoading(false);
       }
     }
   }, []);

   const createQueue = async (queue: Partial<Queue>) => {
     try {
       const { data, error } = await QueueService.createQueue({
         name: queue.name!,
         description: queue.description,
         color: queue.color || '#3B82F6',
         max_wait_time_minutes: queue.max_wait_time_minutes || 30,
         priority: queue.priority || 0,
         // DIST-CFG: sem valor, o PostgREST omite a coluna e vale o default do banco.
         distribution: queue.distribution,
       });
       if (error) throw error;

      toast({
        title: 'Fila criada',
        description: `A fila "${queue.name}" foi criada com sucesso.`
      });

      await fetchQueues();
      return data;
    } catch (err) {
      log.error('Error creating queue:', err);
      toast({
        title: 'Erro ao criar fila',
        description: 'Não foi possível criar a fila.',
        variant: 'destructive'
      });
      throw err;
    }
  };

   const updateQueue = async (id: string, updates: Partial<Queue>) => {
     try {
       const { error } = await QueueService.updateQueue(id, updates);
       if (error) throw error;

      toast({
        title: 'Fila atualizada',
        description: 'A fila foi atualizada com sucesso.'
      });

      await fetchQueues();
    } catch (err) {
      log.error('Error updating queue:', err);
      // PAR-077: o trigger queues_prevent_overflow_cycle recusa ciclo de transbordo com 23514.
      const overflowCycle = (err as { code?: string } | null)?.code === '23514';
      toast({
        title: overflowCycle ? 'Transbordo em ciclo' : 'Erro ao atualizar fila',
        description: overflowCycle
          ? 'A fila de transbordo escolhida leva de volta a esta fila. Escolha outra.'
          : 'Não foi possível atualizar a fila.',
        variant: 'destructive'
      });
      throw err;
    }
  };

   const deleteQueue = async (id: string) => {
     try {
       const { error } = await QueueService.deleteQueue(id);
       if (error) throw error;

      toast({
        title: 'Fila excluída',
        description: 'A fila foi excluída com sucesso.'
      });

      await fetchQueues();
    } catch (err) {
      log.error('Error deleting queue:', err);
      // 23503: FK sem cascata (histórico de atendimentos, regra de roteamento) segura a fila.
      // A mensagem do PostgREST só escolhe o texto; nunca é exibida.
      const pgError = err as { code?: string; message?: string } | null;
      const inUse = pgError?.code === '23503';
      const inRouting = inUse && !!pgError?.message?.includes('channel_routing_rules');
      toast({
        title: inRouting ? 'Fila em uso no roteamento' : inUse ? 'Fila com histórico' : 'Erro ao excluir fila',
        description: inRouting
          ? 'Há regras de roteamento apontando para esta fila. Remova-as em Canais Omnichannel e tente de novo.'
          : inUse
            ? 'Esta fila tem histórico de atendimentos e não pode ser excluída. Para parar a distribuição automática, pause-a em Editar.'
            : 'Não foi possível excluir a fila.',
        variant: 'destructive'
      });
      throw err;
    }
  };

  const addMember = async (queueId: string, profileId: string) => {
    try {
      const { error } = await supabase
        .from('queue_members')
        .insert({
          queue_id: queueId,
          profile_id: profileId
        });

      if (error) throw error;

      toast({
        title: 'Membro adicionado',
        description: 'O atendente foi adicionado à fila.'
      });

      await fetchQueues();
    } catch (err) {
      log.error('Error adding member:', err);
      toast({
        title: 'Erro ao adicionar membro',
        description: 'Não foi possível adicionar o atendente.',
        variant: 'destructive'
      });
      throw err;
    }
  };

   const removeMember = async (queueId: string, profileId: string) => {
     try {
       const { error } = await supabase
         .from('queue_members')
         .delete()
         .match({ queue_id: queueId, profile_id: profileId });

      if (error) throw error;

      toast({
        title: 'Membro removido',
        description: 'O atendente foi removido da fila.'
      });

      await fetchQueues();
    } catch (err) {
      log.error('Error removing member:', err);
      toast({
        title: 'Erro ao remover membro',
        description: 'Não foi possível remover o atendente.',
        variant: 'destructive'
      });
      throw err;
    }
  };

   const assignContactToQueue = async (contactId: string, queueId: string | null) => {
     try {
       const { error } = await supabase
         .from('contacts')
         .update({ queue_id: queueId, assigned_to: null })
         .match({ id: contactId });

      if (error) throw error;

      toast({
        title: queueId ? 'Contato atribuído' : 'Contato removido da fila',
        description: queueId 
          ? 'O contato foi atribuído à fila e será distribuído automaticamente.'
          : 'O contato foi removido da fila.'
      });
    } catch (err) {
      log.error('Error assigning contact:', err);
      toast({
        title: 'Erro ao atribuir contato',
        description: 'Não foi possível atribuir o contato à fila.',
        variant: 'destructive'
      });
      throw err;
    }
  };

   useEffect(() => {
     fetchQueues();
   }, [fetchQueues]);
 
   useSupabaseRealtime({
     channelName: 'queues-changes',
     table: 'queues',
     onAll: fetchQueues,
   });
 
   useSupabaseRealtime({
     channelName: 'queue-members-changes',
     table: 'queue_members',
     onAll: fetchQueues,
   });

  return {
    queues,
    loading,
    error,
    createQueue,
    updateQueue,
    deleteQueue,
    addMember,
    removeMember,
    assignContactToQueue,
    refetch: fetchQueues
  };
}
