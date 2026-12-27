import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * F75 — públicos salvos do Multiplix que o operador pode APLICAR.
 *
 * A policy SELECT de `multiplix_audiences` também devolve públicos compartilhados
 * por papel, mas o `audience.apply` da edge só carrega os do PRÓPRIO dono
 * (`owner_id = profiles.id` do JWT) e responde 404 no resto. Por isso a lista é
 * filtrada pelo dono: público que aparece aqui é público que aplica.
 *
 * `canSave`: o `audience.save` só aceita staff (`is_admin_or_supervisor`); para os
 * demais o botão nem aparece (senão seria um 403 garantido).
 */
export interface MultiplixSavedAudience {
  id: string;
  name: string;
  kind: 'rule' | 'static_list';
  updated_at: string;
}

export interface MultiplixSavedAudiencesData {
  audiences: MultiplixSavedAudience[];
  canSave: boolean;
}

export const MULTIPLIX_SAVED_AUDIENCES_KEY = ['multiplix-saved-audiences'] as const;

export async function fetchMultiplixSavedAudiences(): Promise<MultiplixSavedAudiencesData> {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) return { audiences: [], canSave: false };

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile?.id) return { audiences: [], canSave: false };

  const [{ data: rows, error }, { data: isStaff, error: staffError }] = await Promise.all([
    supabase
      .from('multiplix_audiences')
      .select('id, name, kind, updated_at')
      .eq('owner_id', profile.id)
      .order('updated_at', { ascending: false }),
    supabase.rpc('is_admin_or_supervisor', { _user_id: user.id }),
  ]);
  if (error) throw error;
  if (staffError) throw staffError;

  const audiences = (rows ?? [])
    .filter((r) => r.kind === 'rule' || r.kind === 'static_list')
    .map((r) => ({ id: r.id, name: r.name, kind: r.kind as MultiplixSavedAudience['kind'], updated_at: r.updated_at }));
  return { audiences, canSave: isStaff === true };
}

export function useMultiplixSavedAudiences() {
  return useQuery({
    queryKey: MULTIPLIX_SAVED_AUDIENCES_KEY,
    queryFn: fetchMultiplixSavedAudiences,
    staleTime: 30_000,
  });
}

/** A RLS filtra sem erro: 0 linhas afetadas precisa virar falha visível. */
export const MULTIPLIX_AUDIENCE_UNCHANGED = 'multiplix_audience_unchanged';

export async function renameMultiplixAudience({ id, name }: { id: string; name: string }): Promise<void> {
  const { data, error } = await supabase.from('multiplix_audiences').update({ name }).eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error(MULTIPLIX_AUDIENCE_UNCHANGED);
}

/** Os membros caem junto (FK `ON DELETE CASCADE` em `multiplix_audience_members`). */
export async function deleteMultiplixAudience(id: string): Promise<void> {
  const { data, error } = await supabase.from('multiplix_audiences').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error(MULTIPLIX_AUDIENCE_UNCHANGED);
}

export function useMultiplixAudienceRename() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: renameMultiplixAudience,
    onSettled: () => queryClient.invalidateQueries({ queryKey: MULTIPLIX_SAVED_AUDIENCES_KEY }),
  });
}

export function useMultiplixAudienceDelete() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteMultiplixAudience,
    onSettled: () => queryClient.invalidateQueries({ queryKey: MULTIPLIX_SAVED_AUDIENCES_KEY }),
  });
}
