import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { z } from "npm:zod@3.23.8";
import { handleCors, errorResponse, internalErrorResponse, jsonResponse, requireEnv, Logger, checkRateLimit, getClientIP } from "../_shared/validation.ts";

/**
 * invite-user — convite por e-mail com papel definido (paridade V3 -> V2).
 *
 * Regras de autorização (fechadas, valem no caminho padrão):
 *   - Sem JWT válido: 401.
 *   - Quem chama precisa ser admin OU supervisor (lido de user_roles com o
 *     cliente de escopo do usuário, nunca com a service role).
 *   - Supervisor só convida papel 'agent'; qualquer outro papel exige admin.
 *   - Dominio confiavel (mesma regra de handle_new_user_role): app_settings.key =
 *     'trusted_domains' -> current_setting('app.settings.trusted_domains') ->
 *     'promobrindes.com.br'; comparacao em lowercase. Fora do dominio, SO admin
 *     pode convidar, e o convite fica registrado na auditoria.
 *   - O papel do convidado e atribuido pela RPC admin_set_role com o JWT do
 *     chamador (nunca service_role escrevendo direto): a troca de papel passa pela
 *     unica porta com autoria garantida em audit_logs.
 *   - A conta nasce SEM papel (o metadata do convite nao carrega `role`).
 *   - Se a atribuicao de papel falhar, a conta recem-convidada é desfeita.
 *   - O e-mail vai pelo proprio GoTrue (inviteUserByEmail); a resposta NAO
 *     carrega link de convite.
 */

export interface InviteUserCallerClient {
  auth: {
    getUser: () => PromiseLike<{ data: { user: { id: string } | null }; error: unknown }>;
  };
  /** `admin_set_role(_user_id, _role)` - a unica porta de troca de papel com autoria. */
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<any>;
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
}

export interface InviteUserAdminClient {
  auth: {
    admin: {
      inviteUserByEmail: (
        email: string,
        options?: Record<string, unknown>,
      ) => PromiseLike<{
        data: { user: { id: string } | null } | null;
        error: { message: string } | null;
      }>;
      deleteUser: (
        id: string,
      ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
    };
  };
  // deno-lint-ignore no-explicit-any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
}

export interface InviteUserDeps {
  env?: (name: string) => string;
  checkRateLimit?: (key: string, maxRequests: number, windowMs: number) => { allowed: boolean };
  caller?: InviteUserCallerClient;
  admin?: InviteUserAdminClient;
}

const INVITABLE_ROLES = ["admin", "supervisor", "agent"] as const;

const bodySchema = z.object({
  email: z.string().email("Email inválido").max(255),
  role: z.enum(INVITABLE_ROLES).optional().default("agent"),
}).strict();

/** Dominio padrao quando nem app_settings nem o parametro de banco definem a lista. */
export const DEFAULT_TRUSTED_DOMAINS = "promobrindes.com.br";

/**
 * Lista de dominios confiaveis na MESMA precedencia de `handle_new_user_role()`:
 * app_settings.key='trusted_domains', depois current_setting('app.settings.trusted_domains'),
 * depois o padrao.
 */
export async function loadTrustedDomains(caller: InviteUserCallerClient): Promise<string[]> {
  let fromSettings: string | null = null;
  const { data, error } = await caller
    .from("app_settings")
    .select("value")
    .eq("key", "trusted_domains")
    .maybeSingle();
  if (!error && data && typeof (data as { value?: unknown }).value === "string") {
    fromSettings = (data as { value: string }).value;
  }
  let fromDbSetting: string | null = null;
  try {
    const r = await caller.rpc("trusted_domains_setting", {});
    if (!r?.error && typeof r?.data === "string") fromDbSetting = r.data;
  } catch {
    fromDbSetting = null;
  }
  const escolhido = (fromSettings && fromSettings.trim() !== "" ? fromSettings : null)
    ?? (fromDbSetting && fromDbSetting.trim() !== "" ? fromDbSetting : null)
    ?? DEFAULT_TRUSTED_DOMAINS;
  return escolhido.split(",").map((d) => d.trim().toLowerCase()).filter((d) => d !== "");
}

/** Dominio do e-mail em lowercase, como a comparacao do banco. */
export function emailDomain(email: string): string {
  const at = email.lastIndexOf("@");
  return at < 0 ? "" : email.slice(at + 1).trim().toLowerCase();
}

export function isTrustedDomain(email: string, domains: string[]): boolean {
  const d = emailDomain(email);
  return d !== "" && domains.includes(d);
}

export async function handleInviteUserRequest(req: Request, deps: InviteUserDeps = {}): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const log = new Logger("invite-user");
  const env = deps.env ?? requireEnv;
  const rateLimit = deps.checkRateLimit ?? checkRateLimit;

  const ip = getClientIP(req);
  const rl = rateLimit(`invite-user:${ip}`, 10, 60_000);
  if (!rl.allowed) return errorResponse("Rate limit exceeded", 429, req);

  try {
    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    if (!authHeader) {
      log.warn("Missing auth header");
      return errorResponse("Não autorizado", 401, req);
    }

    const callerClient: InviteUserCallerClient = deps.caller ?? createClient(
      env("SUPABASE_URL"),
      env("SUPABASE_ANON_KEY"),
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user: caller } } = await callerClient.auth.getUser();
    if (!caller) {
      log.warn("Invalid auth token");
      return errorResponse("Não autorizado", 401, req);
    }

    // Papel do chamador lido no escopo do proprio usuario (RLS de user_roles).
    // Consulta com erro FECHA: nao abrimos por falha.
    const { data: roleRows, error: roleError } = await callerClient
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id);
    if (roleError) {
      log.error("Falha ao confirmar papel do chamador", { error: roleError.message ?? String(roleError) });
      return errorResponse("Não foi possível confirmar suas permissões", 403, req);
    }
    const roles: string[] = (roleRows ?? []).map((r: { role: string }) => r.role);
    const isAdmin = roles.includes("admin");
    const isSupervisor = roles.includes("supervisor");
    if (!isAdmin && !isSupervisor) {
      log.warn("Não autorizado a convidar", { callerId: caller.id });
      return errorResponse("Apenas administradores e supervisores podem convidar usuários", 403, req);
    }

    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      return errorResponse(Object.values(errors).flat().join("; "), 400, req);
    }
    const { email, role } = parsed.data;

    // Supervisor so convida 'agent'; qualquer outro papel exige admin.
    if (!isAdmin && role !== "agent") {
      log.warn("Supervisor tentou convidar papel privilegiado", { callerId: caller.id, role });
      return errorResponse("Supervisor s? pode convidar usu?rios com o papel agent", 403, req);
    }

    // Mesma regra de handle_new_user_role: dominio fora do confiavel nao ganha
    // conta automatica por supervisor - exige admin, que responde pela excecao.
    const dominiosConfiaveis = await loadTrustedDomains(callerClient);
    const dominioConfiavel = isTrustedDomain(email, dominiosConfiaveis);
    if (!isAdmin && !dominioConfiavel) {
      log.warn("Supervisor tentou convidar dominio externo", { callerId: caller.id, domain: emailDomain(email) });
      return errorResponse(
        "Convites para e-mails fora do dom?nio da empresa exigem um administrador",
        403,
        req,
      );
    }

    const adminClient: InviteUserAdminClient = deps.admin ?? createClient(
      env("SUPABASE_URL"),
      env("SUPABASE_SERVICE_ROLE_KEY"),
    );

    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      // Metadata NAO carrega `role`: papel no metadata do convite era um caminho
      // de escalonamento que contornava handle_new_user_role e admin_set_role.
      { data: { invited_by: caller.id } },
    );
    if (inviteError) {
      log.error("Falha ao convidar", { error: inviteError.message });
      return errorResponse(inviteError.message, 400, req);
    }

    const invitedId = inviteData?.user?.id;
    if (!invitedId) {
      log.error("Convite sem usuário retornado");
      return internalErrorResponse(new Error("invite_failed"), req);
    }

    // Papel pela RPC admin_set_role, com o JWT do CHAMADOR: a escrita fica
    // atribuida a quem convidou (audit_logs.role_changed com changed_by) e passa
    // pela mesma porta (is_admin e piso do ultimo admin) usada pela tela de papeis.
    // Falha aqui desfaz a conta recem-convidada.
    try {
      const { error: assignErrorRpc } = await callerClient.rpc("admin_set_role", {
        _user_id: invitedId,
        _role: role,
      });
      if (assignErrorRpc) throw assignErrorRpc;
    } catch (assignError) {
      const motivo = assignError && typeof assignError === "object" && "message" in assignError
        ? String((assignError as { message: unknown }).message)
        : String(assignError);
      log.error("Falha ao atribuir papel; desfazendo convite", { error: motivo });
      const { error: deleteError } = await adminClient.auth.admin.deleteUser(invitedId);
      if (deleteError) log.error("Falha ao desfazer convite", { error: deleteError.message });
      return errorResponse("Não foi possível concluir o convite", 500, req);
    }

    // Auditoria: registra quem convidou (service_role nao carrega auth.uid()).
    const { error: auditError } = await adminClient.from("audit_logs").insert({
      user_id: caller.id,
      action: "user_invited",
      entity_type: "user_invitation",
      entity_id: invitedId,
      details: { invited_by: caller.id, email, role, domain: emailDomain(email), trusted_domain: dominioConfiavel },
    });
    if (auditError) {
      log.error("Falha ao registrar auditoria do convite", { error: auditError.message });
    }

    log.done(200, { userId: invitedId, role });
    // Resposta NAO carrega link de convite (o e-mail vai pelo GoTrue).
    return jsonResponse({ success: true, user_id: invitedId, email, role }, 200, req);
  } catch (err: unknown) {
    log.error("Unhandled error", { error: err instanceof Error ? err.message : String(err) });
    return internalErrorResponse(err, req);
  }
}

if (import.meta.main) Deno.serve((req) => handleInviteUserRequest(req));
