 import { useState, useEffect, useCallback, useRef, createContext, useContext, ReactNode } from 'react';
 import { useQueryClient, type Query } from '@tanstack/react-query';
import { clearOfflineCache } from '@/hooks/system/useOfflineCache';
 import { User, Session } from '@supabase/supabase-js';
 import { AuthService, type SignInResult } from '@/services/auth.service';
 import { notificarDispositivoNovo } from '@/lib/avisoDispositivo';
 import { Profile } from '@/types';
import { log } from '@/lib/logger';
import { clearEmailDraftSessions } from '@/lib/emailDraftSession';
import { clearInboxDraftSessions } from '@/lib/inboxDraftSession';
import { clearTeamChatDraftSessions } from '@/lib/teamChatDraftSession';
import { offlineSendQueue } from '@/lib/offlineQueue';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  /**
   * E003: sess?o Auth de conta DESATIVADA n?o vale como autentica??o. Publica
   * `false` enquanto o perfil n?o confirma `is_active` e `true` s? com perfil ativo.
   */
  isAuthenticated: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signUp: (email: string, password: string, name: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

/** Falha ao esvaziar a fila não pode quebrar o logout: só registra. */
async function esvaziarFilaDeEnvioOffline(): Promise<void> {
  try {
    await offlineSendQueue.clear();
  } catch (err) {
    log.error('[AUTH] falha ao esvaziar a fila de envio offline no logout', err);
  }
}

/**
 * Dados locais do usuário que saiu (ou foi trocado): cache offline, rascunhos e
 * fila de envio. Mesma limpeza do logout, em um ponto só.
 */
function limparDadosLocaisDoUsuario(): void {
  clearOfflineCache();
  clearEmailDraftSessions();
  // SEC-FRONTEND-03: o rascunho de conversa do Inbox também é do usuário que
  // saiu — nenhum texto dele pode esperar o próximo login na mesma máquina.
  clearInboxDraftSessions();
  // HZ2-016: idem para o rascunho do Chat de Equipe (`zapp.teamchat.draft:<uid>:*`).
  clearTeamChatDraftSessions();
  // SEC-FRONTEND-04: a fila de envio offline é do usuário que saiu — esvazia antes
  // que o próximo atendente logue na mesma máquina e drene itens alheios.
  void esvaziarFilaDeEnvioOffline();
}

/** Consultas que sobrevivem à troca de papel: os próprios papéis e o boot. */
function sobreviveTrocaDePapel(query: Query): boolean {
  const raiz = query.queryKey[0];
  return raiz === 'user-roles' || raiz === 'app-bootstrap';
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

 export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const fetchingRef = useRef(false);
  /**
   * R2-AUTH-005 (item 239): a resposta de uma busca de perfil nao pode repor
   * identidade antiga depois de logout ou troca de usuario. Guardamos a
   * identidade vigente e a geracao da busca vigente; uma resposta so entra no
   * estado se ainda pertencer as duas. Consultas que resolvem depois da
   * transicao sao descartadas, em qualquer ordem de resolucao A/B.
   */
  const identidadeRef = useRef<string | null>(null);
  const geracaoPerfilRef = useRef(0);
  // E003: "autenticado" s? com perfil ATIVO. come?a falso e s? liga por perfil
  // lido com is_active === true; perfil inativo derruba a sess?o.
  const [perfilAtivo, setPerfilAtivo] = useState(false);
  /** IA-020: último conjunto de papéis visto (ordenado) da identidade vigente. */
  const assinaturaPapeisRef = useRef<{ userId: string; assinatura: string } | null>(null);
  const queryClient = useQueryClient();

  /**
   * Inicia/limpa a identidade vigente e invalida as buscas de perfil em voo.
   * Repete a mesma identidade (ex.: TOKEN_REFRESHED) nao mexe em nada.
   */
  const definirIdentidade = useCallback((userId: string | null) => {
    if (identidadeRef.current === userId) return;
    identidadeRef.current = userId;
    assinaturaPapeisRef.current = null;
    geracaoPerfilRef.current += 1;
    // Identidade diferente: o perfil anterior nao pode continuar na tela e so a
    // resposta da nova geracao pode repor um perfil.
    setProfile(null);
    // E003: sem identidade (ou troca de identidade) a autorizacao volta a fechar.
    setPerfilAtivo(false);
  }, []);

  /**
   * BUG-6 FIX: wrap fetchProfile in try/catch so errors don't leave
   * fetchingRef.current stuck at `true` (causing all subsequent fetches to
   * silently no-op, leaving profile as null indefinitely).
   */
   const fetchProfile = useCallback(async (userId: string) => {
     if (fetchingRef.current) return;
     fetchingRef.current = true;
     const geracao = ++geracaoPerfilRef.current;
     try {
       const data = await AuthService.fetchProfile(userId);
       // Descarta resposta de geracao encerrada ou de identidade que mudou
       // enquanto a consulta estava em voo (logout / troca de usuario).
       const respostaVigente =
         geracaoPerfilRef.current === geracao && identidadeRef.current === userId;
       if (!respostaVigente) return;
       if (data) setProfile(data);
       // E003: o perfil e a fonte da verdade de "conta ativa". Perfil inativo
       // derruba a sess?o; perfil ausente (ex.: erro de rede) tambem n?o
       // autoriza ? o app fica pedindo nova leitura.
       if (data && data.is_active !== false) {
         setPerfilAtivo(true);
       } else {
         setPerfilAtivo(false);
         if (data) {
           log.warn('[AUTH] perfil desativado; encerrando a sess?o');
           void AuthService.signOut().catch((err) => {
             log.error('[AUTH] signOut da conta desativada falhou', err);
           });
         }
       }
     } catch (err) {
       log.error('[AuthProvider] Failed to fetch profile:', err);
     } finally {
       fetchingRef.current = false;
     }
   }, []);

  useEffect(() => {
    let mounted = true;
    log.info('[BOOT] AuthProvider initialized, starting session check');

    // Safety timeout to prevent infinite loading if Supabase doesn't respond
    const safetyTimeout = setTimeout(() => {
      if (mounted) {
        log.warn('[BOOT] Auth session check timed out, forcing loading to false');
        setLoading(false);
      }
    }, 10000);

    // Initial fetch
    const initSession = async () => {
      try {
        const session = await AuthService.getSession();
        if (!mounted) return;

        log.info('[BOOT] Initial session retrieved:', session ? 'User Found' : 'No User');
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          definirIdentidade(session.user.id);
          void fetchProfile(session.user.id);
          // Aviso de novo dispositivo (uma vez por sessão Auth): o e-mail tem de
          // sair no login/boot, não só quando a vítima abre a tela de Segurança.
          void notificarDispositivoNovo(session.access_token);
        } else {
          definirIdentidade(null);
        }
      } catch (err) {
        log.error('[BOOT] Error fetching session:', err);
      } finally {
        if (mounted) {
          setLoading(false);
          clearTimeout(safetyTimeout);
          log.info('[BOOT] Auth initial load finished');
        }
      }
    };

    void initSession();

    const subscription = AuthService.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      log.info('[BOOT] Auth state change:', event, session ? 'Authenticated' : 'Unauthenticated');

      setSession(session);
      setUser(session?.user ?? null);

      if (session?.user) {
        /**
         * BUG-7 FIX: Reset the guard when auth state changes so a new user
         * session always triggers a fresh profile fetch.
         */
        fetchingRef.current = false;
        // IA-020: SIGNED_IN de OUTRO usuário na mesma aba (sem SIGNED_OUT) troca a
        // identidade; o cache e os dados locais do anterior não podem ficar. As
        // consultas inativas saem e as ativas voltam ao estado inicial e são
        // refeitas com o acesso novo (a tela não fica com o dado antigo).
        if (identidadeRef.current && identidadeRef.current !== session.user.id) {
          queryClient.removeQueries({ type: 'inactive' });
          void queryClient.resetQueries({ type: 'active' });
          limparDadosLocaisDoUsuario();
        }
        // R2-AUTH-005: zera o perfil da identidade anterior antes de buscar a nova.
        definirIdentidade(session.user.id);
        void fetchProfile(session.user.id);
        // Aviso de novo dispositivo no login (uma vez por sessão Auth).
        if (event === 'SIGNED_IN') {
          void notificarDispositivoNovo(session.access_token);
        }
      } else {
        definirIdentidade(null);
      }

      if (event === 'SIGNED_IN') {
        log.info('[AUTH] User signed in');
      } else if (event === 'SIGNED_OUT') {
        log.info('[AUTH] User signed out');
        // O QueryClient e singleton e o app roda com refetchOnMount desligado:
        // sem limpar, o proximo login na mesma aba le dados em cache do usuario
        // anterior (contatos, mensagens, galeria) antes de qualquer consulta nova.
        queryClient.clear();
        limparDadosLocaisDoUsuario();
      }
    });

    const recoverAfterSuspension = async () => {
      if (!mounted || (typeof document !== 'undefined' && document.visibilityState !== 'visible')) return;
      try {
        const current = await AuthService.getSession();
        if (!current?.expires_at) return;
        const expiresWithinOneMinute = current.expires_at * 1000 <= Date.now() + 60_000;
        if (expiresWithinOneMinute) await AuthService.refreshSession();
      } catch (err) {
        // Auth's own state listener will reconcile a terminal refresh failure.
        // This guard only prevents requests and Realtime channels from racing a
        // stale token when a suspended tab becomes active again.
        log.warn('[AuthProvider] Session recovery after suspension failed', err);
      }
    };
    const handleVisibility = () => { if (document.visibilityState === 'visible') void recoverAfterSuspension(); };
    const handleOnline = () => { void recoverAfterSuspension(); };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      mounted = false;
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [definirIdentidade, fetchProfile, queryClient]);

  /**
   * IA-020: troca de PAPEL do mesmo usuário (perdeu/ganhou papel). Um só ponto
   * observa a chave ['user-roles', userId] no cache — não cada uma das dezenas
   * de instâncias de useUserRole. Quando o conjunto (ordenado) muda em relação a
   * um valor JÁ conhecido da mesma identidade, os resultados lidos com o acesso
   * anterior saem: inativas removidas, ativas resetadas (a tela recarrega com o
   * acesso novo). Papéis e boot ficam; o boot só é revalidado quando a mudança
   * não veio dele mesmo (evita laço boot → papéis → boot).
   */
  useEffect(() => {
    return queryClient.getQueryCache().subscribe((evento) => {
      if (evento.type !== 'updated' || evento.action.type !== 'success') return;
      const [raiz, userId] = evento.query.queryKey;
      if (raiz !== 'user-roles' || typeof userId !== 'string' || userId !== identidadeRef.current) return;
      const papeis = evento.query.state.data;
      if (!Array.isArray(papeis)) return;
      const assinatura = papeis.map(String).sort().join(',');
      const anterior = assinaturaPapeisRef.current;
      assinaturaPapeisRef.current = { userId, assinatura };
      if (!anterior || anterior.userId !== userId || anterior.assinatura === assinatura) return;
      log.info('[AUTH] Papéis do usuário mudaram; descartando resultados lidos com o acesso anterior');
      queryClient.removeQueries({ type: 'inactive', predicate: (q) => !sobreviveTrocaDePapel(q) });
      void queryClient.resetQueries({ type: 'active', predicate: (q) => !sobreviveTrocaDePapel(q) });
      if (!evento.action.manual) void queryClient.invalidateQueries({ queryKey: ['app-bootstrap'] });
    });
  }, [queryClient]);

  const refreshProfile = useCallback(async () => {
    if (user) {
      fetchingRef.current = false; // Reset guard to allow re-fetch
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

   const signIn = async (email: string, password: string) => AuthService.signIn(email, password);

   const signUp = async (email: string, password: string, name: string) => {
     const { error } = await AuthService.signUp(email, password, name);
     return { error };
   };

   const signOut = async () => {
     try {
       await AuthService.signOut();
     } catch (err) {
       // BUG-F1 FIX: log but do not rethrow — ensure local state is always
       // cleared so the UI never shows a stale profile after a sign-out
       // attempt (e.g. network failure). The next onAuthStateChange will
       // reconcile if the server-side sign-out actually succeeded.
       log.error('[AuthProvider] signOut failed, clearing local state anyway:', err);
     } finally {
       // R2-AUTH-005: invalida consulta de perfil em voo para que a resposta
       // atrasada nao reponha a identidade que acabou de sair.
       definirIdentidade(null);
       setProfile(null);
       setPerfilAtivo(false);
       setSession(null);
       setUser(null);
       // Quando o sign-out do Supabase falha ele nao emite SIGNED_OUT, entao a
       // limpeza do listener nunca roda — repetida aqui para que nenhum caminho
       // deixe dados do usuario anterior para tras.
       // O sign-out do Supabase pode falhar e não emitir SIGNED_OUT — a limpeza
       // (rascunhos, fila offline) não pode depender dele.
       queryClient.clear();
       limparDadosLocaisDoUsuario();
     }
   };

  return (
    <AuthContext.Provider value={{ user, session, profile, isAuthenticated: !!user && perfilAtivo, loading, signIn, signUp, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
