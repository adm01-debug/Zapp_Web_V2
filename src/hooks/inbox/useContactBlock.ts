import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { daFicha } from '@/lib/fichaDaConversa';

/**
 * Estado REAL de bloqueio do contato — o que está no banco, não a etiqueta.
 *
 * A migration `20261012213900_contacts_blocked_at` criou o estado de verdade
 * (`contacts.blocked_at` + `contacts.blocked_by`), a RPC
 * `public.set_contact_blocked(contato, bloqueado)` com a MESMA permissão de
 * escrita do contato (a policy de UPDATE de `contacts`, via `can_edit_contact`)
 * e a trilha append-only `public.contact_block_audit` (autor, papel, instante).
 * Nenhuma tela chamava: medido em produção, `count(blocked_at) = 0` em 5.479
 * contatos, e a trilha de bloqueio do painel de segurança nasceu vazia.
 *
 * A RPC é idempotente: rebloquear mantém instante e autor originais e não gera
 * linha nova na trilha; desbloquear limpa os dois campos.
 */
export const contactBlockKey = (contactId: string) => ['contact-block', contactId] as const;

export function useContactBlock(contactId: string | undefined) {
  const queryClient = useQueryClient();
  const chave = contactBlockKey(contactId ?? '');

  const query = useQuery({
    queryKey: chave,
    queryFn: async (): Promise<string | null> => {
      // Contato fora do escopo do usuário (ou inexistente) volta sem linha: o
      // chamador trata como "não bloqueado", sem distinguir os dois casos.
      const ficha = await daFicha(contactId as string, ['contacts'], chave, (f) => f.blocked_at);
      if (ficha) return ficha.valor ?? null;
      const { data, error } = await supabase
        .from('contacts')
        .select('blocked_at')
        .eq('id', contactId as string)
        .maybeSingle();
      if (error) throw error;
      return data?.blocked_at ?? null;
    },
    enabled: !!contactId,
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: async (bloquear: boolean): Promise<string | null> => {
      const { data, error } = await supabase.rpc('set_contact_blocked', {
        p_contact_id: contactId as string,
        p_blocked: bloquear,
      });
      if (error) throw error;
      return (data ?? null) as string | null;
    },
    // A RPC devolve o `blocked_at` resultante: o estado da tela vem da resposta
    // do servidor, não de um palpite otimista do navegador.
    onSuccess: (blockedAt) => {
      queryClient.setQueryData(chave, blockedAt ?? null);
    },
  });

  return {
    blockedAt: query.data ?? null,
    isBlocked: !!query.data,
    isLoading: query.isLoading,
    /** Grava o estado no banco; devolve o instante (null ao desbloquear). Lança em erro. */
    registrarBloqueio: mutation.mutateAsync,
    isSaving: mutation.isPending,
  };
}
