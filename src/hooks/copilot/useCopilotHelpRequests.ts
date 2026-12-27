/**
 * CV-123 — Pedido de ajuda ao supervisor (`copilot_help_requests`).
 *
 * Vendedor: `useRequestHelp(contactId)` abre um pedido na conversa (um aberto por conversa,
 * garantido por índice único parcial). Supervisor: `useHelpRequestQueue()` lê a fila inteira
 * (RLS), marca como atendido (`resolved_at/resolved_by`) e o tempo de resposta é
 * `resolved_at - created_at`.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';

export const helpRequestKey = (contactId: string) => ['copilot-help-request', contactId] as const;
export const HELP_QUEUE_KEY = ['copilot-help-queue'] as const;

/** Postgres: violação de unicidade (já existe pedido aberto desta conversa). */
const UNIQUE_VIOLATION = '23505';

/** `enabled: false` enquanto o botão "Chamar gestor" não está na tela. */
export function useRequestHelp(contactId: string, enabled = true) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const aberto = useQuery({
    queryKey: helpRequestKey(contactId),
    enabled: !!contactId && !!user?.id && enabled,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from('copilot_help_requests')
        .select('id')
        .eq('conversation_id', contactId)
        .is('resolved_at', null)
        .limit(1);
      if (error) throw error;
      return (data ?? []).length > 0;
    },
  });

  const pedir = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Sem sessão autenticada.');
      const { error } = await supabase.from('copilot_help_requests').insert({
        conversation_id: contactId,
        contact_id: contactId,
        seller_id: user.id,
      });
      if (error && error.code !== UNIQUE_VIOLATION) throw error;
    },
    onSuccess: () => {
      toast.success('Gestor chamado. Ele vê o briefing do RADAR desta conversa.');
      void queryClient.invalidateQueries({ queryKey: helpRequestKey(contactId) });
      void queryClient.invalidateQueries({ queryKey: HELP_QUEUE_KEY });
    },
    onError: () => {
      toast.error('Não foi possível chamar o gestor. Tente novamente.');
    },
  });

  return {
    pedidoAberto: aberto.data ?? false,
    isLoading: aberto.isLoading,
    enviando: pedir.isPending,
    chamarGestor: pedir.mutate,
  };
}

export interface HelpRequestRow {
  id: string;
  conversationId: string;
  contactId: string;
  contactName: string | null;
  sellerName: string | null;
  createdAt: string;
  resolvedAt: string | null;
  /** Tempo de resposta do supervisor em minutos (só quando atendido). */
  respostaMin: number | null;
  /** Briefing do RADAR da conversa (RLS devolve a sessão ao supervisor). */
  etapa: string | null;
  temperatura: number | null;
}

/** Minutos entre dois instantes ISO; `null` se algum for inválido. */
export function minutosEntre(inicio: string, fim: string): number | null {
  const a = Date.parse(inicio);
  const b = Date.parse(fim);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return Math.round((b - a) / 60_000);
}

export function useHelpRequestQueue() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: HELP_QUEUE_KEY,
    refetchInterval: 60_000,
    queryFn: async (): Promise<HelpRequestRow[]> => {
      const { data, error } = await supabase
        .from('copilot_help_requests')
        .select('id, conversation_id, contact_id, seller_id, created_at, resolved_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      const linhas = data ?? [];
      if (linhas.length === 0) return [];

      const sellerIds = [...new Set(linhas.map((l) => l.seller_id))];
      const contactIds = [...new Set(linhas.map((l) => l.contact_id))];
      const [perfis, contatos, sessoes] = await Promise.all([
        supabase.from('profiles').select('user_id, name').in('user_id', sellerIds),
        supabase.from('contacts').select('id, name').in('id', contactIds),
        supabase.from('copilot_sessions').select('conversation_id, sale_stage, temperature').in('conversation_id', contactIds),
      ]);
      // Nome e briefing são complemento: se a leitura falhar a fila continua útil.
      const vendedores = new Map((perfis.data ?? []).map((p) => [p.user_id, p.name] as const));
      const nomesContato = new Map((contatos.data ?? []).map((c) => [c.id, c.name] as const));
      const porConversa = new Map((sessoes.data ?? []).map((s) => [s.conversation_id, s] as const));

      return linhas.map((l) => {
        const sessao = porConversa.get(l.conversation_id);
        return {
          id: l.id,
          conversationId: l.conversation_id,
          contactId: l.contact_id,
          contactName: nomesContato.get(l.contact_id) ?? null,
          sellerName: vendedores.get(l.seller_id) ?? null,
          createdAt: l.created_at,
          resolvedAt: l.resolved_at,
          respostaMin: l.resolved_at ? minutosEntre(l.created_at, l.resolved_at) : null,
          etapa: sessao?.sale_stage ?? null,
          temperatura: sessao?.temperature ?? null,
        };
      });
    },
  });

  const atender = useMutation({
    mutationFn: async (id: string) => {
      if (!user?.id) throw new Error('Sem sessão autenticada.');
      const { error } = await supabase
        .from('copilot_help_requests')
        .update({ resolved_at: new Date().toISOString(), resolved_by: user.id })
        .eq('id', id)
        .is('resolved_at', null);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Pedido marcado como atendido.');
      void queryClient.invalidateQueries({ queryKey: HELP_QUEUE_KEY });
    },
    onError: () => {
      toast.error('Não foi possível marcar como atendido. Só supervisor ou admin pode atender.');
    },
  });

  const todos = query.data ?? [];
  return {
    abertos: todos.filter((r) => !r.resolvedAt),
    atendidos: todos.filter((r) => r.resolvedAt),
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    atendendo: atender.isPending,
    marcarAtendido: atender.mutate,
  };
}
