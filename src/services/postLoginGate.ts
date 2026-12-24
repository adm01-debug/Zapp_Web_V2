import { SUPABASE_URL, SUPABASE_ANON_KEY, supabase } from '@/integrations/supabase/client';

/** Recusa genérica: rede negada, conta inativa e perfil ausente têm o MESMO texto. */
export const POST_LOGIN_GATE_DENIED =
  'Não foi possível concluir o acesso com esta conta. Verifique com o administrador.';
export const POST_LOGIN_GATE_UNAVAILABLE =
  'Não foi possível validar o acesso agora. Tente novamente em instantes.';

export type PostLoginGateResult =
  | { ok: true }
  | { ok: false; kind: 'denied'; message: string }
  | { ok: false; kind: 'unavailable'; message: string };

const GATE_TIMEOUT_MS = 10_000;

/**
 * Porteiro pós-login por Google/OAuth e por código (E022 / ADR-012).
 *
 * O login por senha e por passkey passa pelas edges `auth-login`/`webauthn`, que
 * aplicam política de rede e conta ativa antes de entregar a sessão. A sessão do
 * OAuth/OTP nasce direto do GoTrue no navegador — sem este passo, usuário de IP
 * bloqueado ou conta desativada entrava pela porta do Google.
 *
 * Em qualquer recusa a sessão local É ENCERRADA (a edge já revogou no servidor);
 * a tela mostra `message` e manda para `/auth`.
 */
export async function runPostLoginGate(accessToken: string): Promise<PostLoginGateResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GATE_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/post-login-gate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({}),
      signal: controller.signal,
    });
  } catch {
    encerrarSessaoLocal();
    return { ok: false, kind: 'unavailable', message: POST_LOGIN_GATE_UNAVAILABLE };
  } finally {
    clearTimeout(timer);
  }

  if (response.ok) return { ok: true };

  // Encerrar só depois da decisão de status: o signOut do supabase-js devolve
  // promessa que engole a rejeição, e um `void` solto não é observável.
  const resultado: PostLoginGateResult =
    response.status === 403
      ? { ok: false, kind: 'denied', message: POST_LOGIN_GATE_DENIED }
      : { ok: false, kind: 'unavailable', message: POST_LOGIN_GATE_UNAVAILABLE };
  await encerrarSessaoLocal();
  return resultado;
}

/**
 * Encerra a sessão no navegador. `scope: 'local'` é o suficiente e é o único que
 * não depende da rede: a revogação no servidor já foi feita pela edge. Best-effort
 * — a tela de recusa não pode depender de logout remoto para aparecer.
 */
async function encerrarSessaoLocal(): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    /* sessão já inválida ou sem rede: a edge revogou no servidor */
  }
}
