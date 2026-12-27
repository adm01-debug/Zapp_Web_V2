import { AuthService } from '@/services/auth.service';
import type { Profile } from '@/types';

/** Perfil do usuário logado: uma leitura para todos os eventos de sessão, que se repetem. */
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
  };
}
