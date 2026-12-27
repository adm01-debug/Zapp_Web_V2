import type { AuthError, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import { queryClient } from '@/lib/queryClient';
import { AuthService } from '@/services/auth.service';
import type { Profile } from '@/types';

/**
 * Quem está logado, sem ir à rede: lê a sessão que o supabase-js já guarda.
 *
 * Mesmo formato de `supabase.auth.getUser()`, que faz um GET em `/auth/v1/user` a CADA
 * chamada (120 em 100 s por um único login em 22/12/2026). Serve a quem só quer o id: a
 * autorização de verdade é da RLS, com o mesmo token. Onde a confirmação do servidor
 * importa (troca de senha, 2º fator, reautenticação) continue com `getUser()`.
 */
export async function obterUsuarioDaSessao(): Promise<{ data: { user: User | null }; error: AuthError | null }> {
  try {
    const { data, error } = await supabase.auth.getSession();
    return { data: { user: data?.session?.user ?? null }, error: error ?? null };
  } catch (falha) {
    // Quem chama costuma ser efeito de tela, sem quem trate a rejeição: sessão ilegível = sem usuário.
    log.warn('Sessão local ilegível:', falha);
    return { data: { user: null }, error: falha as AuthError };
  }
}

/** Perfil do usuário logado: uma leitura para o app inteiro (AuthProvider e hooks sem contexto). */
export function perfilDaSessaoQuery(userId: string) {
  return {
    queryKey: ['session-profile', userId] as const,
    queryFn: async (): Promise<Profile> => {
      const perfil = await AuthService.fetchProfile(userId);
      // `fetchProfile` devolve null também na falha: não pode ficar guardado como resposta.
      if (!perfil) throw new Error('perfil da sessão indisponível');
      return perfil;
    },
    staleTime: 5 * 60 * 1000,
    // `AuthService.fetchProfile` já renova a sessão e tenta de novo; quem falhou aqui falha na hora.
    retry: false,
  };
}

/** Perfil do usuário logado quando o id já é conhecido (`useAuth`); `null` se a leitura falhar. */
export function lerPerfilDaSessao(userId: string): Promise<Profile | null> {
  return queryClient.fetchQuery(perfilDaSessaoQuery(userId)).catch(() => null);
}

/** Perfil do usuário logado, ou `null` sem sessão/sem leitura. */
export async function obterPerfilDaSessao(): Promise<Profile | null> {
  const { data: { user } } = await obterUsuarioDaSessao();
  return user ? lerPerfilDaSessao(user.id) : null;
}
