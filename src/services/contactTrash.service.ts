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
  /** NULL = não existe prazo: o expurgo está desligado por decisão do dono. */
  purge_after: string | null;
  days_left: number | null;
}

export type TrashStatus = 'Aguardando' | 'Expurgavel';

/** Expurgável = já cumpriu os 30 dias (o servidor é quem manda no número de dias). */
export function classificarPrazo(daysLeft: number | null): TrashStatus {
  // Depois de o expurgo ser desligado, o servidor manda days_left NULL: nada é "Expurgável".
  if (daysLeft === null) return 'Aguardando';
  return daysLeft <= 0 ? 'Expurgavel' : 'Aguardando';
}

export function mensagemDeErro(erro: unknown): string {
  const texto = erro && typeof erro === 'object' && 'message' in erro ? String((erro as { message: unknown }).message) : '';
  if (/expurgo definitivo .{0,40}desligado|desligado por decis/i.test(texto)) {
    return 'Apagar de vez está desligado: os contatos excluídos ficam guardados e podem ser restaurados.';
  }
  if (/admin ou supervisor/i.test(texto)) return 'Só admin ou supervisor pode apagar de vez.';
  if (/30 dias/i.test(texto)) return 'Ainda não dá para apagar de vez: o contato não cumpriu os 30 dias na lixeira.';
  if (/vinculos|vínculos/i.test(texto)) return 'Apagar de vez está bloqueado: o contato ainda tem conversas ou mensagens vinculadas.';
  if (/Nenhum contato restaurado/i.test(texto)) return 'Nada foi restaurado: o contato saiu da lixeira ou está fora do seu alcance.';
  return texto || 'Não foi possível concluir a ação na lixeira.';
}

export async function fetchContactsTrash(search: string): Promise<ContactTrashRow[]> {
  const limpo = search.trim();
  // `p_search` tem default no banco (`NULL::text`), entao o gerador de tipos o
  // emite como opcional. O `types.ts` regenerado tipa `p_search?: string`, sem
  // `null` — passar `null` virava `TS2322` e travava o Gate 1 do `types-sync`.
  // `undefined` serve aos dois tipos e cai no mesmo default do banco.
  const { data, error } = await supabase.rpc('contacts_trash', {
    p_search: limpo || undefined,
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