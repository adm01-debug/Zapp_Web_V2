/**
 * CV-116 — Opt-in do vendedor ao Copiloto RADAR (`copilot_seller_settings`).
 *
 * Sem linha = ligado (default da tabela é `opted_in = true`). Desligado: o gatilho
 * `enqueue_copilot_tick_on_contact_message` não agenda mais tick de IA para os
 * contatos do vendedor e a Inbox esconde o painel RADAR. RLS: só a própria linha
 * (`seller_id = auth.uid()`); nem o admin liga ou desliga pelo vendedor.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';

export const copilotSellerSettingsKey = (userId: string | undefined) =>
  ['copilot-seller-settings', userId] as const;

/** `enabled: false` enquanto não há painel para a preferência esconder. */
export function useCopilotSellerSettings(enabled = true) {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: copilotSellerSettingsKey(userId),
    enabled: !!userId && enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from('copilot_seller_settings')
        .select('opted_in')
        .eq('seller_id', userId as string)
        .maybeSingle();
      if (error) throw error;
      return data?.opted_in ?? true;
    },
  });

  const mutation = useMutation({
    mutationFn: async (optedIn: boolean) => {
      if (!userId) throw new Error('Sem sessão autenticada.');
      const { error } = await supabase
        .from('copilot_seller_settings')
        .upsert(
          { seller_id: userId, opted_in: optedIn, updated_at: new Date().toISOString() },
          { onConflict: 'seller_id' },
        );
      if (error) throw error;
      return optedIn;
    },
    // Otimista: o switch responde na hora; erro devolve o valor anterior.
    onMutate: async (optedIn) => {
      await queryClient.cancelQueries({ queryKey: copilotSellerSettingsKey(userId) });
      const anterior = queryClient.getQueryData<boolean>(copilotSellerSettingsKey(userId));
      queryClient.setQueryData(copilotSellerSettingsKey(userId), optedIn);
      return { anterior };
    },
    onError: (_erro, _optedIn, contexto) => {
      queryClient.setQueryData(copilotSellerSettingsKey(userId), contexto?.anterior ?? true);
      toast.error('Não foi possível salvar sua preferência do copiloto. Tente novamente.');
    },
    onSuccess: (optedIn) => {
      toast.success(optedIn ? 'Copiloto RADAR ligado.' : 'Copiloto RADAR desligado.');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: copilotSellerSettingsKey(userId) });
    },
  });

  return {
    /** `true` enquanto carrega ou sem linha: o padrão do produto é ligado. */
    optedIn: query.data ?? true,
    isLoading: query.isLoading,
    isError: query.isError,
    isSaving: mutation.isPending,
    setOptedIn: mutation.mutate,
  };
}
