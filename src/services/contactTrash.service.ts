import { supabase } from '@/integrations/supabase/client';

/**
 * CT-086 — Lixeira de contatos (retenção de 30 dias).
 *
 * O prazo NÃO é recalculado aqui: `purge_after` e `days_left` vêm do servidor
 * (`contacts_trash`), que lê a única fonte da regra (`contact_trash_purge_after`).
 * O hook só orquestra as três RPCs e invalida o cache do módulo Contatos nas duas
 * pontas — restaurar tira da lixeira e devolve à lista; expurgar apaga de vez.
 */
export interface ContactTrashRow {
  id: string;
  name: string;
  phone: string | null;
  company: string | null;
  deleted_at: string;
  purge_after: string;
  days_left: number;
}

export type TrashStatus = 'Aguardando' | 'Expurgavel';

/** Expurgável = já cumpriu os 30 dias (o servidor é quem manda no número de dias). */
export function classificarPrazo(daysLeft: number): TrashStatus {
  return daysLeft <= 0 ? 'Expurgavel' : 'Aguardando';
}

export function mensagemDeErro(erro: unknown): string {
  const texto = erro && typeof erro === 'object' && 'message' in erro ? String((erro as { message: unknown }).message) : '';
  if (/admin ou supervisor/i.test(texto)) return 'Só admin ou supervisor pode apagar de vez.';
  if (/30 dias/i.test(texto)) return 'Ainda não dá para apagar de vez: o contato não cumpriu os 30 dias na lixeira.';
  if (/vinculos|vínculos/i.test(texto)) return 'Apagar de vez está bloqueado: o contato ainda tem conversas ou mensagens vinculadas.';
  if (/Nenhum contato restaurado/i.test(texto)) return 'Nada foi restaurado: o contato saiu da lixeira ou está fora do seu alcance.';
  return texto || 'Não foi possível concluir a ação na lixeira.';
}

export async function fetchContactsTrash(search: string): Promise<ContactTrashRow[]> {
  const limpo = search.trim();
  const { data, error } = await supabase.rpc('contacts_trash', {
    p_search: limpo || null,
    p_limit: 200,
    p_offset: 0,
  });
  if (error) throw error;
  return (data ?? []) as ContactTrashRow[];
}

export async function restoreContacts(ids: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('restore_contacts', { p_ids: ids });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function purgeContacts(ids: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('purge_contacts', { p_ids: ids });
  if (error) throw error;
  return Number(data ?? 0);
}