/**
 * Carga da equipe numa única leitura: conversas em atendimento, conversas
 * aguardando e último envio de cada atendente, agregados NO BANCO pela RPC
 * `agent_workload()` (STABLE SECURITY DEFINER, restrita a admin/supervisor).
 *
 * Réguas (as canônicas, não novas — são as mesmas que o front aplicava em duas
 * leituras paginadas de `contacts` e `messages`, agora dentro da função):
 *  - aguardando: `contacts.conversation_status = 'waiting'`, com responsável
 *    (`assigned_to`) e não excluído (`deleted_at is null`);
 *  - em atendimento: o mesmo com `conversation_status = 'open'` (a régua de
 *    `useAgents.activeChats`);
 *  - último envio: `max(messages.created_at)` de `sender = 'agent'` com dono em
 *    `agent_id`, dentro da janela de 30 dias.
 *
 * O que muda é ONDE a contagem acontece: o banco devolve uma linha por atendente
 * em vez de o navegador baixar milhares de contatos e mensagens para contar na
 * memória — e uma leitura paginada pela metade deixa de ser um risco.
 *
 * Quem não é admin nem supervisor recebe `42501` da própria função; o erro chega à
 * tela pelo texto único de `describeAccessError`, nunca pela mensagem do Postgres.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Uma linha de `agent_workload()` — uma por perfil da equipe, inclusive quem está
 * sem carga (`0`/`null`), porque a função faz LEFT JOIN em `profiles`.
 */
export interface AgentWorkloadRow {
  profile_id: string;
  /** Conversas em atendimento. Mesma régua de `useAgents.activeChats`. */
  open_chats: number;
  /** Conversas aguardando atendente. */
  waiting_chats: number;
  /** ISO do último envio dentro da janela; `null` = nada enviado na janela. */
  last_send_at: string | null;
}

/** Mapa `profile_id -> carga`. Atendente sem linha é ausência de dado, não zero. */
export type AgentWorkloadMap = Record<string, AgentWorkloadRow>;

export const AGENT_WORKLOAD_KEY = ['agents-workload'] as const;

export function useAgentWorkload() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: AGENT_WORKLOAD_KEY,
    queryFn: async (): Promise<AgentWorkloadMap> => {
      const { data: rows, error: rpcError } = await supabase.rpc('agent_workload');
      if (rpcError) throw rpcError;

      const porPerfil: AgentWorkloadMap = {};
      ((rows ?? []) as AgentWorkloadRow[]).forEach((row) => {
        if (!row.profile_id) return;
        porPerfil[row.profile_id] = {
          profile_id: row.profile_id,
          open_chats: row.open_chats ?? 0,
          waiting_chats: row.waiting_chats ?? 0,
          last_send_at: row.last_send_at ?? null,
        };
      });
      return porPerfil;
    },
  });

  const workload = useMemo<AgentWorkloadMap>(() => data ?? {}, [data]);

  return { workload, isLoading, error, refetch };
}
