import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, errorResponse, jsonResponse, requireEnv, Logger, enforceRateLimit, getClientIP, requireAuth } from "../_shared/validation.ts";

// T15: o front não conhece mais a linha — host/usuário/porta vêm daqui.
// Onda 0-T do PLANO_REMOCAO_BITRIX24 (2026-11-28): o default apontava para a
// central do Bitrix, que sai do contrato. Agora a linha é obrigatoriamente do
// ambiente (SIP_SERVER/SIP_USER); sem ela o handler responde 503
// SIP_NOT_CONFIGURED em vez de 200 com `server: undefined`.
// `Number(...) || 8089` cobre env ausente, vazia ou não-numérica. Exportada
// para o teste travar o contrato dos 5 campos.
export function provisionamentoSip(
  getEnv: (key: string) => string | undefined = (k) => Deno.env.get(k),
): { server: string | undefined; user: string | undefined; wsPort: number } {
  const texto = (v: string | undefined) => (v && v !== 'undefined' ? v : undefined);
  return {
    server: texto(getEnv('SIP_SERVER')),
    user: texto(getEnv('SIP_USER')),
    wsPort: Number(getEnv('SIP_WS_PORT')) || 8089,
  };
}

/** Seams de injecao do handler. `client` substitui o client do chamador para o
 *  teste exercitar o gate de rate limit sem tocar rede.
 *  Z017: `requireAuthFn` substitui `requireAuth` nos testes. */
export interface GetSipCallerClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => PromiseLike<{ data: { id: string } | null; error: unknown }>;
      };
    };
  };
}

/** Credencial SIP própria do atendente (RPC `get_voip_profile_credentials`, só service_role). */
export interface SipCredential { ramal: string; sip_password: string }

export interface GetSipPasswordDeps {
  enforceRateLimit?: (key: string, maxRequests: number, windowMs: number) => PromiseLike<{ allowed: boolean }>;
  client?: GetSipCallerClient;
  requireAuthFn?: (req: Request) => Promise<{ userId: string } | Response>;
  /** Busca a credencial do atendente no Vault. 0 linhas = sem credencial (usa a linha compartilhada).
   *  Lança em erro da RPC. Padrão: client service_role + `get_voip_profile_credentials`. */
  credentialsFn?: (profileId: string) => Promise<SipCredential | null>;
}

// Lê public.voip_profile_credentials pela RPC (a tabela não tem grant: só as RPCs SECURITY DEFINER a alcançam).
async function fetchProfileCredential(profileId: string): Promise<SipCredential | null> {
  const admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'));
  const { data, error } = await admin.rpc('get_voip_profile_credentials', { p_profile_id: profileId });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as Partial<SipCredential> | null | undefined;
  if (!row || typeof row.ramal !== 'string' || typeof row.sip_password !== 'string' || !row.ramal || !row.sip_password) return null;
  return { ramal: row.ramal, sip_password: row.sip_password };
}

export async function handleGetSipPassword(req: Request, deps: GetSipPasswordDeps = {}): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const log = new Logger("get-sip-password");
  const rateLimit = deps.enforceRateLimit ?? enforceRateLimit;

  // Sem central SIP configurada não há ramal a entregar (linha própria ou
  // compartilhada): 503 com código estável, antes de gastar rate limit ou
  // consultar o Vault. O E2E e o front já tratam SIP_NOT_CONFIGURED.
  const { server, user, wsPort } = provisionamentoSip();
  if (!server || !user) {
    log.error('SIP_SERVER/SIP_USER is not configured');
    log.done(503);
    return jsonResponse({ error: 'SIP não configurado', code: 'SIP_NOT_CONFIGURED' }, 503, req);
  }

  try {
    // Pre-auth: chave por IP, contador persistente (nao zera a cada isolate).
    const ip = getClientIP(req);
    const rl = await rateLimit(`sip-pwd:${ip}`, 10, 60_000);
    if (!rl.allowed) return errorResponse("Rate limit exceeded", 429, req);

    // Z017: JWT válido + perfil ativo + política de rede (requireAuth cobre os três).
    const _auth = await (deps.requireAuthFn ?? requireAuth)(req);
    if (_auth instanceof Response) return _auth;
    const userId = _auth.userId;

    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase: GetSipCallerClient = deps.client ??
      (createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
        global: { headers: { Authorization: authHeader } },
      }) as unknown as GetSipCallerClient);

    const { data: profile, error: profileError } = await supabase
      .from('profiles').select('id').eq('user_id', userId).maybeSingle();

    if (profileError || !profile) return errorResponse('User profile not found', 403, req);

    // Pos-auth: chave por USUARIO — o segredo da linha nao vaza para uma conta
    // comprometida mesmo distribuindo requests entre IPs/isolates.
    const userRl = await rateLimit(`sip-pwd:user:${userId}`, 10, 60_000);
    if (!userRl.allowed) return errorResponse("Rate limit exceeded", 429, req);

    // Ramal próprio (Vault): cada atendente tem a sua senha, então duas sessões
    // não se derrubam. Sem credencial cadastrada (ou perfil inexistente — mesma
    // resposta, sem oráculo) cai na linha compartilhada abaixo. A senha nunca vai
    // para o log: só o profileId e a mensagem de erro da RPC.
    let own: SipCredential | null;
    try {
      own = await (deps.credentialsFn ?? fetchProfileCredential)(profile.id);
    } catch (credError) {
      log.error('Falha ao ler credencial SIP do atendente', { profileId: profile.id, error: credError instanceof Error ? credError.message : 'unknown' });
      log.done(503);
      return jsonResponse({ error: 'Credencial SIP indisponível', code: 'SIP_CREDENTIAL_ERROR' }, 503, req);
    }
    if (own) {
      log.done(200);
      return jsonResponse({ server, user: own.ramal, wsPort, password: own.sip_password, profileId: profile.id }, 200, req);
    }

    // Secret ausente é erro de configuração, não falha de runtime: responde 503
    // com código estável em vez de estourar 500 genérico (requireEnv lançava).
    const password = Deno.env.get('SIP_PASSWORD');
    if (!password || password === 'undefined') {
      log.error('SIP_PASSWORD is not configured');
      log.done(503);
      return jsonResponse({ error: 'SIP não configurado', code: 'SIP_NOT_CONFIGURED' }, 503, req);
    }
    log.done(200);
    return jsonResponse({ server, user, wsPort, password, profileId: profile.id }, 200, req);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    log.error("Unhandled error", { error: msg });
    return errorResponse(msg, 500, req);
  }
}

// Convenção do repo para funções testáveis: o handler é exportado e o servidor
// só sobe quando o módulo é o entrypoint (o runtime do Supabase é o entrypoint).
if (import.meta.main) {
  Deno.serve((req) => handleGetSipPassword(req));
}
