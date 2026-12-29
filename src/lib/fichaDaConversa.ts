import type { QueryKey } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { gravouDesde } from '@/lib/escritasRecentes';
import { log } from '@/lib/logger';
import { queryClient } from '@/lib/queryClient';
import { isPermanentQueryError } from '@/lib/queryRetry';

/**
 * Tudo o que a conversa aberta lê do contato, num pedido só.
 *
 * Abrir uma conversa disparava ~15 consultas pelo mesmo `contact_id` (contato 5 vezes, SLA,
 * memória, CSAT, negócios, eventos, tarefas, análise, conexão). O PostgREST traz as tabelas
 * ligadas ao contato junto com ele.
 *
 * É só um ADIANTAMENTO da primeira leitura: cada consulta mantém a própria chave e o próprio
 * caminho direto. A ficha responde quando foi pedida há poucos segundos e nada que ela carrega
 * foi gravado nesta aba desde então; fora disso, ou se a leitura conjunta falhar, a consulta
 * vai ao banco como antes.
 */
type Linha<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

export type Ficha = Linha<'contacts'> & {
  conversation_sla?: Pick<Linha<'conversation_sla'>, 'id' | 'created_at' | 'first_message_at' | 'first_response_at' | 'first_response_breached' | 'resolution_breached' | 'resolved_at'>[];
  conversation_memory?: Pick<Linha<'conversation_memory'>, 'pending_items' | 'promises_made'> | null;
  csat_surveys?: Pick<Linha<'csat_surveys'>, 'rating'>[];
  sales_deals?: Pick<Linha<'sales_deals'>, 'id' | 'title' | 'value' | 'status' | 'stage_id' | 'expected_close_date' | 'updated_at'>[];
  conversation_events?: Pick<Linha<'conversation_events'>, 'id' | 'event_type' | 'created_at'>[];
  conversation_analyses?: Pick<Linha<'conversation_analyses'>, 'id' | 'summary' | 'status' | 'sentiment' | 'sentiment_score' | 'urgency' | 'department' | 'customer_satisfaction' | 'key_points' | 'topics' | 'created_at'>[];
  conversation_tasks?: Pick<Linha<'conversation_tasks'>, 'id'>[];
  conexao?: Pick<Linha<'whatsapp_connections'>, 'instance_id' | 'status' | 'name' | 'health_status' | 'health_reason'> | null;
};

const COLUNAS = [
  '*',
  'conversation_sla(id, created_at, first_message_at, first_response_at, first_response_breached, resolution_breached, resolved_at)',
  'conversation_memory(pending_items, promises_made)',
  'csat_surveys(rating)',
  'sales_deals(id, title, value, status, stage_id, expected_close_date, updated_at)',
  'conversation_events(id, event_type, created_at)',
  'conversation_analyses(id, summary, status, sentiment, sentiment_score, urgency, department, customer_satisfaction, key_points, topics, created_at)',
  'conversation_tasks(id)',
  'conexao:whatsapp_connections!contacts_whatsapp_connection_id_fkey(instance_id, status, name, health_status, health_reason)',
].join(', ');

/** Lista cheia até aqui pode ter ficado cortada: nesse caso a consulta própria decide. */
export const LIMITE_POR_LISTA = 200;
const TAREFAS_ABERTAS = ['backlog', 'todo', 'doing', 'waiting'];
const VALIDADE_MS = 10_000;

const chaveDaFicha = (contactId: string) => ['ficha-da-conversa', contactId] as const;
/** A leitura conjunta foi recusada de forma permanente (permissão, coluna): não insiste nesta sessão. */
let indisponivel = false;

interface FichaLida { inicio: number; linha: Ficha | null }

function buscar(contactId: string): Promise<FichaLida> {
  return queryClient.fetchQuery({
    queryKey: chaveDaFicha(contactId),
    queryFn: async (): Promise<FichaLida> => {
      const inicio = Date.now();
      const { data, error } = await supabase
        .from('contacts')
        .select(COLUNAS)
        .eq('id', contactId)
        .order('first_message_at', { referencedTable: 'conversation_sla', ascending: false, nullsFirst: false })
        .limit(LIMITE_POR_LISTA, { referencedTable: 'conversation_sla' })
        .limit(LIMITE_POR_LISTA, { referencedTable: 'csat_surveys' })
        .limit(LIMITE_POR_LISTA, { referencedTable: 'sales_deals' })
        .in('conversation_events.event_type', ['transfer', 'close', 'reopen'])
        .order('created_at', { referencedTable: 'conversation_events', ascending: false })
        .limit(20, { referencedTable: 'conversation_events' })
        .order('created_at', { referencedTable: 'conversation_analyses', ascending: false })
        .limit(1, { referencedTable: 'conversation_analyses' })
        .in('conversation_tasks.status', TAREFAS_ABERTAS)
        .limit(LIMITE_POR_LISTA, { referencedTable: 'conversation_tasks' })
        .maybeSingle();
      if (error) throw error;
      return { inicio, linha: data as unknown as Ficha | null };
    },
    staleTime: VALIDADE_MS,
    gcTime: 60_000,
    retry: false,
  });
}

/** Chamado quando a conversa é escolhida: as consultas do painel encontram a ficha a caminho. */
export function abrirFicha(contactId: string): void {
  if (indisponivel) return;
  void buscar(contactId).catch((falha: unknown) => {
    if (isPermanentQueryError(falha)) indisponivel = true;
    log.warn('Leitura conjunta da conversa falhou; cada consulta segue sozinha:', falha);
  });
}

/**
 * Valor da ficha para a PRIMEIRA leitura de uma consulta, ou `null` quando ela deve ir ao banco.
 *
 * @param tabelas o que a parte pedida lê; gravação em qualquer uma delas descarta a ficha.
 * @param chave chave da consulta que está lendo: se ela já leu antes, isto é uma releitura.
 * @param pegar devolve `undefined` quando a ficha não traz a parte pedida.
 */
export async function daFicha<T>(
  contactId: string,
  tabelas: readonly string[],
  chave: QueryKey,
  pegar: (ficha: Ficha) => T | undefined,
): Promise<{ valor: T } | null> {
  const consulta = queryClient.getQueryState(chave);
  if (consulta && (consulta.dataUpdateCount > 0 || consulta.errorUpdateCount > 0 || consulta.isInvalidated)) return null;
  const guardada = queryClient.getQueryState<FichaLida>(chaveDaFicha(contactId));
  // Sem ficha recente nem a caminho, não vale abrir uma só para uma parte dela.
  if (!guardada || (guardada.fetchStatus === 'idle' && Date.now() - guardada.dataUpdatedAt > VALIDADE_MS)) return null;
  const lida = await buscar(contactId).catch(() => null);
  if (!lida?.linha || gravouDesde(lida.inicio, tabelas)) return null;
  const valor = pegar(lida.linha);
  return valor === undefined ? null : { valor };
}

/** Lista da ficha, ou `undefined` quando ela pode ter vindo cortada. */
export function listaInteira<T>(lista: T[] | undefined): T[] | undefined {
  return lista && lista.length < LIMITE_POR_LISTA ? lista : undefined;
}
