import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, errorResponse, jsonResponse, requireEnv, Logger, enforceRateLimit, getClientIP, requireAuth } from "../_shared/validation.ts";

// T15: o front não conhece mais a linha — host/usuário/porta vêm daqui. Não há
// mais central padrão (Onda 1 do plano de remoção do Bitrix24): SIP_SERVER e
// SIP_USER são obrigatórios e, sem eles, o handler responde 503
// SIP_NOT_CONFIGURED (SIP_PASSWORD segue sendo o único segredo obrigatório).
// `Number(...) || 8089` cobre env ausente, vazia ou não-numérica. Exportada para
// o teste travar o contrato dos 5 campos.
export function provisionamentoSip(
  getEnv: (key: string) => string | undefined = (k) => Deno.env.get(k),
): { server: string | undefined; user: string | undefined; wsPort: number } {
  return {
    server: getEnv('SIP_SERVER'),
    user: getEnv('SIP_USER'),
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
  /** `is_admin_or_supervisor` — gate do fallback para a linha COMPARTILHADA. */
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data: boolean | null; error: unknown }>;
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
  /** SEC-05: registra em `audit_logs` que a credencial COMPARTILHADA saiu, e para quem. */
  registrarEntregaCompartilhadaFn?: (userId: string, profileId: string) => Promise<void>;
}

/**
 * SEC-05 — trilha da entrega da credencial COMPARTILHADA do tronco.
 *
 * Hoje `voip_profile_credentials` tem ZERO linhas: ninguém tem ramal próprio, e
 * portanto TODOS os 11 perfis ativos caem nesta linha compartilhada. A PR #4195
 * propunha recusar a senha a quem não é gestor — aplicar isso hoje tiraria a
 * telefonia de 6 dos 11 usuários, que é regressão, não correção. Então o que
 * entra agora é o que dá para fazer sem quebrar ninguém: a senha continua
 * saindo, mas deixa de sair sem rastro.
 *
 * Melhor esforço de propósito: se a trilha falhar, a chamada telefônica NÃO é
 * derrubada. Perder uma linha de log é ruim; tirar o telefone de quem está
 * atendendo por causa de um soluço no `audit_logs` é pior — e este caminho hoje
 * sempre responde 200, então falhar fechado seria um modo de falha novo.
 */
async function registrarEntregaCompartilhada(userId: string, profileId: string): Promise<void> {
  // `audit_logs` bloqueia INSERT direto de `authenticated` (policy "Block direct
  // audit log inserts"): a trilha vai com service_role, mesmo desenho do
  // `elevenlabs-voice-design`.
  const admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'));
  const { error } = await admin.from('audit_logs').insert({
    user_id: userId,
    action: 'sip_shared_credential_issued',
    entity_type: 'voip',
    entity_id: profileId,
    details: { motivo: 'sem_ramal_proprio' },
  });
  if (error) throw new Error(error.message);
}

// Papel do chamador pela RPC do BANCO (não confia no cliente): admin ou supervisor.
async function fetchIsPrivileged(client: GetSipCallerClient, userId: string): Promise<boolean> {
  const { data, error } = await client.rpc('is_admin_or_supervisor', { _user_id: userId });
  if (error) throw new Error((error as { message?: string }).message ?? 'role lookup failed');
  return data === true;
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
    // Sem central configurada (SIP_SERVER/SIP_USER) não há o que entregar: 503
    // com o mesmo código estável, para os dois caminhos (ramal próprio e linha
    // compartilhada), em vez de devolver 200 com `server: undefined`.
    const { server, user, wsPort } = provisionamentoSip();
    if (!server || !user) {
      log.error('SIP_SERVER/SIP_USER is not configured');
      log.done(503);
      return jsonResponse({ error: 'SIP não configurado', code: 'SIP_NOT_CONFIGURED' }, 503, req);
    }

    if (own) {
      log.done(200);
      return jsonResponse({ server, user: own.ramal, wsPort, password: own.sip_password, profileId: profile.id }, 200, req);
    }

    // SEC-SAIDAS_DE_INFORMACAO-05: sem ramal próprio, a única coisa que restaria
    // entregar é a senha COMPARTILHADA da linha da empresa — um segredo único que
    // qualquer conta ativa usaria para registrar softphone/rota externa. Só
    // admin/supervisor (que já provisiona ramais) recebe a linha compartilhada;
    // o atendente sem ramal recebe 409 com código estável e a orientação de pedir.
    let privileged: boolean;
    try {
      privileged = await (deps.privilegedFn ?? ((uid: string) => fetchIsPrivileged(supabase, uid)))(userId);
    } catch (roleError) {
      log.error('Falha ao resolver o papel do chamador', { userId, error: roleError instanceof Error ? roleError.message
 : 'unknown' });
      log.done(503);
      return jsonResponse({ error: 'Credencial SIP indisponível', code: 'SIP_ROLE_ERROR' }, 503, req);
    }
    if (!privileged) {
      log.done(409);
      return jsonResponse({
        error: 'Você não tem ramal SIP configurado. Peça ao administrador para cadastrar o seu ramal.',
        code: 'SIP_NO_PERSONAL_CREDENTIAL',
      }, 409, req);
    }
    // Secret ausente é erro de configuração, não falha de runtime: responde 503
    // com código estável em vez de estourar 500 genérico (requireEnv lançava).
    const password = Deno.env.get('SIP_PASSWORD');
    if (!password || password === 'undefined') {
      log.error('SIP_PASSWORD is not configured');
      log.done(503);
      return jsonResponse({ error: 'SIP não configurado', code: 'SIP_NOT_CONFIGURED' }, 503, req);
    }
    // SEC-05: a credencial do tronco é compartilhada e sai para o navegador —
    // registra quem levou, antes de responder.
    try {
      await (deps.registrarEntregaCompartilhadaFn ?? registrarEntregaCompartilhada)(userId, profile.id);
    } catch (auditError) {
      log.error('Falha ao registrar a entrega da credencial SIP compartilhada', {
        profileId: profile.id,
        error: auditError instanceof Error ? auditError.message : 'unknown',
      });
    }

    // A central j? foi lida no topo do handler (SIP_NOT_CONFIGURED com 503).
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
