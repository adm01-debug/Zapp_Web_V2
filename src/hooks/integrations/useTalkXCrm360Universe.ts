// C8 / X125 — prévia do universo CRM 360° no passo "Público" do wizard.
//
// `talkx_crm360_contact_ids` lista, em keyset por id, os contatos ZAPP vinculados ao CRM
// (não apagados, não LID legado, telefone de 10 a 15 dígitos). Só admin/supervisor leem
// (42501 para os demais). A lista NÃO aplica supressão nem bloqueio: o total elegível sai
// do resumo do servidor ao congelar o público. Aqui só se lê e se resolve nome/telefone/
// empresa dos ids de cada página.
import { useInfiniteQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const CRM360_UNIVERSE_PAGE_SIZE = 25;

export interface Crm360UniverseContact {
  id: string;
  name: string | null;
  phone: string | null;
  company: string | null;
}

export interface Crm360UniversePage {
  contacts: Crm360UniverseContact[];
  hasMore: boolean;
  nextAfter: string | null;
}

/** Esconde o miolo do telefone: a prévia mostra quem é, não entrega o número inteiro. */
export function maskPhone(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 8) return '—';
  return `${digits.slice(0, 4)}•••••${digits.slice(-4)}`;
}

type IdsRpc = (
  fn: 'talkx_crm360_contact_ids',
  args: { p_limit: number; p_after?: string },
) => PromiseLike<{ data: unknown; error: ({ message?: string; code?: string } & Record<string, unknown>) | null }>;

/** Preserva o `code` do Postgres (42501 = sem permissão) para a tela distinguir de falha. */
function toError(error: { message?: string; code?: string }): Error & { code?: string } {
  const e = new Error(error.message || 'Falha ao ler o universo CRM 360°') as Error & { code?: string };
  if (error.code) e.code = error.code;
  return e;
}

async function fetchPage(after: string | undefined): Promise<Crm360UniversePage> {
  const rpc = (supabase as unknown as { rpc: IdsRpc }).rpc.bind(supabase);
  const { data, error } = await rpc('talkx_crm360_contact_ids', {
    p_limit: CRM360_UNIVERSE_PAGE_SIZE,
    ...(after ? { p_after: after } : {}),
  });
  if (error) throw toError(error);

  const r = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const ids = Array.isArray(r.ids) ? r.ids.filter((v): v is string => typeof v === 'string') : [];
  const nextAfter = typeof r.next_after === 'string' ? r.next_after : null;
  const hasMore = r.has_more === true && nextAfter !== null;
  if (ids.length === 0) return { contacts: [], hasMore: false, nextAfter: null };

  const { data: rows, error: contactsError } = await supabase
    .from('contacts')
    .select('id,name,phone,company')
    .in('id', ids);
  if (contactsError) throw toError(contactsError);

  // `.in()` não garante ordem: reaplica a ordem dos ids do RPC (keyset por id).
  const byId = new Map<string, Crm360UniverseContact>();
  for (const row of rows ?? []) byId.set(row.id, row);
  const contacts = ids.map((id) => byId.get(id)).filter((c): c is Crm360UniverseContact => !!c);
  return { contacts, hasMore, nextAfter };
}

export function useTalkXCrm360Universe(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['talkx-crm360-universe', CRM360_UNIVERSE_PAGE_SIZE],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    getNextPageParam: (last) => (last.hasMore ? last.nextAfter ?? undefined : undefined),
    retry: (count, error) => (error as { code?: string }).code !== '42501' && count < 1,
  });
}
