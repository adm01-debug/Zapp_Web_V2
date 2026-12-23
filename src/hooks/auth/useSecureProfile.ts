<<<<<<< HEAD
import { useMutation } from '@tanstack/react-query';
=======
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
>>>>>>> origin/main
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface UpdateProfileParams {
  display_name?: string;
  avatar_url?: string;
  phone?: string;
  signature?: string;
  birthday?: string;
}

export const OWN_PROFILE_QUERY_KEY = ['profile'] as const;

export interface OwnProfile {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  birthday: string | null;
  signature: string | null;
  nickname: string | null;
  job_title: string | null;
}

/**
 * Perfil do próprio usuário, para a tela de "Meu perfil".
 *
 * A policy `Users can view own profile` (SELECT onde `user_id = auth.uid()`) já escopa
 * a leitura ao dono — não há filtro por id vindo da tela.
 */
export function useOwnProfile() {
  return useQuery({
    queryKey: OWN_PROFILE_QUERY_KEY,
    queryFn: async (): Promise<OwnProfile | null> => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth?.user?.id;
      if (!userId) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, email, phone, birthday, signature, nickname, job_title')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return (data as OwnProfile | null) ?? null;
    },
    staleTime: 60_000,
  });
}

/**
 * Uses update_own_profile RPC (SECURITY DEFINER) instead of direct table update.
 * Prevents privilege escalation by only allowing safe field updates.
 * E-mail de login NAO e aceito aqui: so muda pelo fluxo do Auth (confirmacao por e-mail).
 */
export function useSecureProfileUpdate() {
  return useMutation({
    mutationFn: async (params: UpdateProfileParams) => {
      const { data, error } = await supabase.rpc('update_own_profile', {
        p_display_name: params.display_name,
        p_avatar_url: params.avatar_url,
        p_phone: params.phone,
        p_signature: params.signature,
        p_birthday: params.birthday,
      });
      if (error) throw error;
      // A RPC devolve FALSE quando não existe perfil para `auth.uid()` — nada foi
      // gravado. Sem esta recusa a tela anunciava "atualizado com sucesso" sobre
      // um UPDATE que não aconteceu.
      if (data === false) throw new Error('perfil não encontrado para este usuário');
      return data;
    },
    onSuccess: () => {
<<<<<<< HEAD
=======
      queryClient.invalidateQueries({ queryKey: OWN_PROFILE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['team-profiles-rpc'] });
>>>>>>> origin/main
      toast.success('Perfil atualizado com sucesso');
    },
    onError: (err) => {
      toast.error(`Erro ao atualizar perfil: ${err.message}`);
    },
  });
}
