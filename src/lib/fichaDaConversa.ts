import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { criarLeituraConjunta } from '@/lib/leituraConjunta';

/**
 * Tudo o que a conversa aberta lê do contato, num pedido só.
 *
 * Abrir uma conversa disparava ~15 consultas pelo mesmo `contact_id` (contato 5 vezes, SLA,
 * memória, CSAT, negócios, eventos, tarefas, análise, conexão, última mensagem). O PostgREST
 * traz as tabelas ligadas ao contato junto com ele.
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
  ultima_mensagem?: Pick<Linha<'messages'>, 'created_at' | 'sender'>[];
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
  'ultima_mensagem:messages(created_at, sender)',
  'conexao:whatsapp_connections!contacts_whatsapp_connection_id_fkey(instance_id, status, name, health_status, health_reason)',
].join(', ');

/** Lista cheia até aqui pode ter ficado cortada: nesse caso a consulta própria decide. */
export const LIMITE_POR_LISTA = 200;
const TAREFAS_ABERTAS = ['backlog', 'todo', 'doing', 'waiting'];

const ficha = criarLeituraConjunta<Ficha>('ficha-da-conversa', (contactId) => supabase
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
  .order('created_at', { referencedTable: 'ultima_mensagem', ascending: false })
  .limit(1, { referencedTable: 'ultima_mensagem' })
  .maybeSingle());

/** Chamado quando a conversa é escolhida. */
export const abrirFicha = ficha.abrir;
/** Chegou mensagem nova (muda SLA, eventos e a última mensagem) ou mudança do contato pelo tempo real. */
export const descartarFicha = ficha.descartar;
export const daFicha = ficha.parte;

/** Lista da ficha, ou `undefined` quando ela pode ter vindo cortada. */
export function listaInteira<T>(lista: T[] | undefined): T[] | undefined {
  return lista && lista.length < LIMITE_POR_LISTA ? lista : undefined;
}
