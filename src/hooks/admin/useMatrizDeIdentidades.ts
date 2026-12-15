/**
 * Matriz de identidades — `public.get_identity_matrix()`.
 *
 * A RPC existia no banco oficial e NENHUMA tela a chamava: a única resposta para
 * "quem tem acesso a quê, quem está banido, quem nunca entrou" era SQL manual. Ela
 * cruza `auth.users` (e-mail, último login, banimento) com `profiles`, `user_roles`,
 * `role_permissions` e `permissions` — nada disso vem junto na aba Usuários, que lê
 * só `profiles` e o papel em cache.
 *
 * Visibilidade: quem barra é a própria RPC — `is_admin_or_supervisor(auth.uid())`,
 * senão 42501. O hook não acrescenta nem contorna recorte de papel.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

export interface Identidade {
  auth_user_id: string;
  email: string | null;
  last_sign_in_at: string | null;
  is_banned: boolean | null;
  profile_id: string | null;
  display_name: string | null;
  is_active: boolean | null;
  /** `profiles.role` — cache; a verdade são os papéis de `user_roles`. */
  profile_role_cached: string | null;
  access_level: string | null;
  /** Papéis reais, separados por vírgula (vem de `user_roles`). */
  user_roles_list: string | null;
  /** Permissões efetivas, separadas por vírgula (via `role_permissions`). */
  effective_permissions: string | null;
  created_at: string | null;
}

export interface ResumoDeIdentidades {
  total: number;
  banidos: number;
  semPapel: number;
  nuncaEntraram: number;
  perfilInativo: number;
  papelDivergente: number;
}

export const CHAVE_MATRIZ_DE_IDENTIDADES = ['admin-identity-matrix'] as const;

/** Lista separada por vírgula → itens limpos, sem vazio. */
export function separarLista(valor: string | null): string[] {
  if (!valor) return [];
  return valor.split(',').map((item) => item.trim()).filter((item) => item.length > 0);
}

/** `true` quando a linha pede ação do administrador. */
export function precisaDeAtencao(identidade: Identidade): boolean {
  return (
    identidade.is_banned === true ||
    identidade.is_active !== true ||
    separarLista(identidade.user_roles_list).length === 0 ||
    papelEstaDivergente(identidade)
  );
}

/**
 * `profiles.role` (cache usado em telas antigas) não está entre os papéis reais de
 * `user_roles` — a tela mostra um papel e as policies aplicam outro.
 */
export function papelEstaDivergente(identidade: Identidade): boolean {
  const cache = identidade.profile_role_cached;
  if (!cache) return false;
  const papeis = separarLista(identidade.user_roles_list);
  if (papeis.length === 0) return false;
  return !papeis.includes(cache);
}

export function resumirIdentidades(identidades: Identidade[]): ResumoDeIdentidades {
  return {
    total: identidades.length,
    banidos: identidades.filter((i) => i.is_banned === true).length,
    semPapel: identidades.filter((i) => separarLista(i.user_roles_list).length === 0).length,
    nuncaEntraram: identidades.filter((i) => !i.last_sign_in_at).length,
    perfilInativo: identidades.filter((i) => i.is_active !== true).length,
    papelDivergente: identidades.filter((i) => papelEstaDivergente(i)).length,
  };
}

const FORMATO_DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function formatarDataHora(valor: string | null): string {
  if (!valor) return '—';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '—';
  return FORMATO_DATA_HORA.format(data);
}

export function useMatrizDeIdentidades(habilitado: boolean) {
  const consulta = useQuery({
    queryKey: CHAVE_MATRIZ_DE_IDENTIDADES,
    queryFn: async (): Promise<Identidade[]> => {
      const { data, error } = await supabase.rpc('get_identity_matrix');
      if (error) throw error;
      return (data ?? []) as unknown as Identidade[];
    },
    enabled: habilitado,
    staleTime: 60_000,
  });

  const identidades = consulta.data ?? [];

  return {
    identidades,
    resumo: resumirIdentidades(identidades),
    carregando: consulta.isLoading,
    erro: consulta.error ? describeAccessError(consulta.error) : null,
    recarregar: async () => {
      if (!habilitado) return;
      await consulta.refetch();
    },
  };
}
