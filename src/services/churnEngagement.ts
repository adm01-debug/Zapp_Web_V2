/**
 * IA-111 — medição de engajamento do contato pelas MENSAGENS.
 *
 * Defeito: o índice de risco de churn da tela (`ChurnPredictionDashboard`) contava
 * inatividade por `contacts.updated_at` — campo mutado por QUALQUER edição de
 * cadastro. Editar o contato "reiniciava" a inatividade e o risco despencava sem
 * nenhuma interação nova. O servidor (`ai-churn-analysis`) já usa só a última
 * mensagem; o cálculo local do navegador não, e como ele preenche a primeira
 * leitura da tela os dois lados divergiam.
 *
 * Aqui a referência de inatividade vem da mesma fonte do servidor: a última
 * mensagem. A RPC `get_last_message_dates` (GROUP BY contact_id, MAX created_at)
 * já existe, filtra por `is_contact_visible_to_user` e é a mesma usada na lista de
 * contatos — nenhuma função nova no banco.
 *
 * Mora em `src/services` porque componente não importa o client do Supabase
 * (regra `no-restricted-imports` do repo).
 */
import { supabase } from '@/integrations/supabase/client';

export interface ContactEngagement {
  /** `created_at` da última mensagem; `null` = nenhuma interação registrada. */
  lastMessageAt: string | null;
}

/**
 * Lê a última mensagem de cada contato visível ao usuário. Falha de leitura NÃO
 * derruba a tela: devolve `{}` e quem chama preserva o cálculo anterior — melhor
 * um número rotulado como leitura de cadastro do que uma tela vazia.
 */
export async function fetchContactEngagement(
  contactIds: readonly string[],
): Promise<Record<string, ContactEngagement>> {
  const ids = Array.from(new Set(contactIds.filter(Boolean)));
  if (ids.length === 0) return {};

  const { data, error } = await supabase.rpc('get_last_message_dates', {
    contact_ids: ids,
  });

  if (error) throw error;

  const porContato: Record<string, ContactEngagement> = {};
  for (const linha of (data ?? []) as Array<{ contact_id: string; last_message_at: string | null }>) {
    if (!linha?.contact_id) continue;
    porContato[linha.contact_id] = { lastMessageAt: linha.last_message_at ?? null };
  }
  return porContato;
}