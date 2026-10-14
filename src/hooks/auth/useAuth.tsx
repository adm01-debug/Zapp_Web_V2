 import { useState, useEffect, useCallback, useRef, createContext, useContext, ReactNode } from 'react';
 import { useQueryClient } from '@tanstack/react-query';
import { clearOfflineCache } from '@/hooks/system/useOfflineCache';
 import { User, Session } from '@supabase/supabase-js';
 import { AuthService, type SignInResult } from '@/services/auth.service';
 import { supabase } from '@/integrations/supabase/client';
 import { Profile } from '@/types';
import { log } from '@/lib/logger';
import { clearEmailDraftSessions } from '@/lib/emailDraftSession';
import { clearInboxDraftSessions } from '@/lib/inboxDraftSession';

/**
 * Aviso de "novo dispositivo" no login (correção 14/10/2026).
 *
 * Antes, `detect-new-device` só era chamado quando o usuário abria a tela de
 * Segurança (useDeviceDetection): o e-mail de alerta nunca saía no caso de roubo
 * de credencial, quando ele mais importa. Agora o provider de autenticação
 * dispara o aviso no boot (sessão já aberta) e no SIGNED_IN, uma única vez por
 * sessão Auth.
 *
 * A guarda usa o `session_id` do JWT de acesso — a mesma sessão que o servidor
 * deriva do token (nunca do corpo da requisição). O marcador e o `device_id`
 * devolvido ficam em sessionStorage, que sobrevive a recarregamentos da aba; o
 * useDeviceDetection reaproveita esse resultado para não existir uma segunda
 * chamada na mesma sessão.
 */
const CHAVE_AVISO_DISPOSITIVO = 'zapp:aviso-dispositivo:';

interface AvisoDispositivo {
  deviceId: string | null;
}

/** Lê o claim `session_id` do JWT de acesso (a assinatura é validada no servidor). */
export function extrairSessionIdDoToken(accessToken: string | null | undefined): string | null {
  if (!accessToken) return null;
  try {
    const partes = accessToken.split('.');
    if (partes.length !== 3) return null;
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const completado = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const claims = JSON.parse(atob(completado)) as { session_id?: unknown };
    return typeof claims.session_id === 'string' && claims.session_id.length > 0
      ? claims.session_id
      : null;
  } catch {
    return null;
  }
}

/** Impressão digital do dispositivo (canvas + agente + tela), como o servidor espera. */
export function gerarImpressaoDispositivo(): string {
  let impressaoCanvas = '';
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillText('fingerprint', 2, 2);
    }
    impressaoCanvas = canvas.toDataURL();
  } catch {
    // Ambiente sem canvas: os demais componentes ainda identificam o dispositivo.
    impressaoCanvas = '';
  }

  const componentes = [
    navigator.userAgent,
    navigator.language,
    screen.colorDepth,
    `${screen.width}x${screen.height}`,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency || 'unknown',
    impressaoCanvas,
  ];

  const hash = componentes.join('|').split('').reduce((a, b) => {
    a = ((a << 5) - a) + b.charCodeAt(0);
    return a & a;
  }, 0);

  return Math.abs(hash).toString(36);
}

/** Navegador, sistema e nome amigável do dispositivo a partir do agente. */
export function infoDoNavegador(): { browser: string; os: string; deviceName: string } {
  const ua = navigator.userAgent;
  let browser = 'Unknown';
  let os = 'Unknown';

  if (ua.includes('Chrome')) browser = 'Chrome';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Safari')) browser = 'Safari';
  else if (ua.includes('Edge')) browser = 'Edge';
  else if (ua.includes('Opera')) browser = 'Opera';

  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

  const isMobile = /Mobile|Android|iPhone|iPad/.test(ua);
  const deviceName = isMobile ? 'Dispositivo Móvel' : 'Desktop';

  return { browser, os, deviceName };
}

function lerAvisoDeDispositivo(sessionId: string): AvisoDispositivo | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const bruto = sessionStorage.getItem(CHAVE_AVISO_DISPOSITIVO + sessionId);
    if (!bruto) return null;
    const dados = JSON.parse(bruto) as { deviceId?: unknown };
    return { deviceId: typeof dados.deviceId === 'string' ? dados.deviceId : null };
  } catch {
    return null;
  }
}

function gravarAvisoDeDispositivo(sessionId: string, deviceId: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(CHAVE_AVISO_DISPOSITIVO + sessionId, JSON.stringify({ deviceId }));
  } catch {
    // sessionStorage indisponível: a guarda em memória desta carga já basta.
  }
}

/** Promessas do aviso por sessão Auth — duas chamadas concorrentes não duplicam o e-mail. */
const avisoDeDispositivoEmVoo = new Map<string, Promise<string | null>>();

async function executarAvisoDeDispositivo(sessionId: string): Promise<string | null> {
  // Marca ANTES do await: boot + SIGNED_IN (ou StrictMode) não podem gerar dois
  // alertas. Falha também é definitiva nesta sessão — o aviso nunca bloqueia o login.
  gravarAvisoDeDispositivo(sessionId, null);
  try {
    const { data, error } = await supabase.functions.invoke('detect-new-device', {
      body: {
        device_fingerprint: gerarImpressaoDispositivo(),
        browser: infoDoNavegador().browser,
        os: infoDoNavegador().os,
        device_name: infoDoNavegador().deviceName,
      },
    });
    if (error) throw error;
    const deviceId = typeof data?.device_id === 'string' ? data.device_id : null;
    gravarAvisoDeDispositivo(sessionId, deviceId);
    return deviceId;
  } catch (err) {
    log.warn('[AuthProvider] Aviso de novo dispositivo falhou (login segue normalmente):', err);
    return null;
  }
}

/**
 * Dispara o aviso de novo dispositivo UMA vez por sessão Auth e devolve o
 * `device_id` (ou null). Falha silenciosa: o login nunca é bloqueado por isso.
 */
export function notificarDispositivoNovo(accessToken: string | null | undefined): Promise<string | null> {
  const sessionId = extrairSessionIdDoToken(accessToken);
  if (!sessionId) return Promise.resolve(null);

  const emMemoria = avisoDeDispositivoEmVoo.get(sessionId);
  if (emMemoria) return emMemoria;

  const jaAvisado = lerAvisoDeDispositivo(sessionId);
  if (jaAvisado) {
    const concluido = Promise.resolve(jaAvisado.deviceId);
    avisoDeDispositivoEmVoo.set(sessionId, concluido);
    return concluido;
  }

  const promessa = executarAvisoDeDispositivo(sessionId);
  avisoDeDispositivoEmVoo.set(sessionId, promessa);
  return promessa;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signUp: (email: string, password: string, name: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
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
  const queryClient = useQueryClient();

  /**
   * Inicia/limpa a identidade vigente e invalida as buscas de perfil em voo.
   * Repete a mesma identidade (ex.: TOKEN_REFRESHED) nao mexe em nada.
   */
  const definirIdentidade = useCallback((userId: string | null) => {
    if (identidadeRef.current === userId) return;
    identidadeRef.current = userId;
    geracaoPerfilRef.current += 1;
    // Identidade diferente: o perfil anterior nao pode continuar na tela e so a
    // resposta da nova geracao pode repor um perfil.
    setProfile(null);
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
        clearOfflineCache();
        clearEmailDraftSessions();
        // SEC-FRONTEND-03: o rascunho de conversa do Inbox também é do usuário que
        // saiu — nenhum texto dele pode esperar o próximo login na mesma máquina.
        clearInboxDraftSessions();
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
       setSession(null);
       setUser(null);
       // Quando o sign-out do Supabase falha ele nao emite SIGNED_OUT, entao a
       // limpeza do listener nunca roda — repetida aqui para que nenhum caminho
       // deixe dados do usuario anterior para tras.
       queryClient.clear();
       clearOfflineCache();
       clearEmailDraftSessions();
       // SEC-FRONTEND-03: idem para o rascunho de conversa do Inbox (o sign-out do
       // Supabase pode falhar e não emitir SIGNED_OUT — a limpeza não pode depender dele).
       clearInboxDraftSessions();
     }
   };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signIn, signUp, signOut, refreshProfile }}>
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
