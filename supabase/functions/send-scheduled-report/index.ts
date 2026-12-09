import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, errorResponse, jsonResponse, requireEnv, Logger, internalErrorResponse } from "../_shared/validation.ts";
import { ScheduledReportSchema, parseBody, validationErrorResponse } from "../_shared/schemas.ts";
import { EMAIL_FONT_STACK } from "../_shared/email-font-stack.ts";
import { timingSafeEqual } from "../_shared/hmac-validation.ts";

/**
 * R2-API-022 (P1) — gate de autorização do send-scheduled-report.
 *
 * Antes desta correção a função criava o cliente service-role na primeira linha
 * e lia/despachava o relatório sem verificar quem chamava: qualquer identidade
 * admitida pelo gateway obtinha `reportData` (agregados de terceiros) e podia
 * disparar o relatório.
 *
 * Regra agora (fixada na decomposição do achado):
 *   - preflight CORS continua livre;
 *   - autorização acontece ANTES de parsear `reportId` e ANTES de criar/usar o
 *     cliente service-role;
 *   - execução automática exige o header `x-cron-secret` igual ao `CRON_SECRET`
 *     (env compartilhado) OU ao segredo dedicado do Vault
 *     `scheduled_report_cron_secret` (o que o cron de `trigger_due_scheduled_report_configs`
 *     realmente envia — DASH-083), comparado em tempo constante;
 *   - execução manual exige JWT válido cujo usuário seja admin/supervisor pela
 *     RPC canônica `is_admin_or_supervisor` (mesma do migrate-media-storage);
 *   - falha fechada quando a credencial interna está ausente/vazia ou quando a
 *     RPC de papel falha.
 */

/** DASH-084: validade da reivindicação. Generosa: cobre montagem + envio. */
export const CLAIM_LEASE_SECONDS = 300;

/** DASH-084: desfecho registrado por tentativa (nunca endereço de e-mail). */
export type ReportAttemptStatus = "sent" | "partial" | "failed" | "duplicate";

export interface ReportAttempt {
  status: ReportAttemptStatus;
  error?: string | null;
  delivered?: number;
  failed?: number;
  rejected?: number;
}

/**
 * DASH-084 (parte 2) — registra o desfecho de cada tentativa que passou pelo
 * claim: grava o histórico em `scheduled_report_attempts`, atualiza o estado da
 * config e, quando a tentativa falhou, libera o lease (o cron pode tentar de
 * novo no próximo backoff). Best-effort: uma falha aqui não muda a resposta do
 * envio, só fica no log.
 */
async function recordReportAttempt(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  configId: string,
  occurrenceKey: string,
  attempt: ReportAttempt,
): Promise<void> {
  const { error } = await supabase.rpc("record_scheduled_report_attempt", {
    p_config_id: configId,
    p_occurrence_key: occurrenceKey,
    p_status: attempt.status,
    p_error: attempt.error ? String(attempt.error).slice(0, 500) : null,
    p_delivered: attempt.delivered ?? 0,
    p_failed: attempt.failed ?? 0,
    p_rejected: attempt.rejected ?? 0,
  });
  if (error) {
    console.error("[send-scheduled-report] falha ao registrar a tentativa", { error: (error as Error).message });
  }
}

/**
 * DASH-084 (parte 2) — backoff: falha não pode ser repetida a cada 2 minutos.
 * A função `backoff_scheduled_report` grava `next_send_at` = agora + atraso
 * crescente (2, 4, 8, 16, no máximo 30 min, conforme falhas consecutivas).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function applyFailureBackoff(supabase: any, configId: string): Promise<void> {
  const { error } = await supabase.rpc("backoff_scheduled_report", { p_config_id: configId });
  if (error) {
    console.error("[send-scheduled-report] falha ao aplicar o backoff", { error: (error as Error).message });
  }
}

/**
 * DASH-084 (parte 2) — devolve a ocorrência e o lease depois de uma falha, para
 * o mesmo ciclo poder ser retomado quando o backoff vencer em vez de esperar o
 * lease de `CLAIM_LEASE_SECONDS` expirar. `release_scheduled_report_claim` não
 * zera `consecutive_failures` nem `last_occurrence_key`: ciclo já enviado não é
 * reenviado. Best-effort: falha aqui só vai ao log.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function releaseReportClaim(supabase: any, configId: string): Promise<void> {
  const { error } = await supabase.rpc("release_scheduled_report_claim", { p_config_id: configId });
  if (error) {
    console.error("[send-scheduled-report] falha ao liberar o ciclo", { error: (error as Error).message });
  }
}

/** DASH-085: desfecho do último ciclo, exibido na lista do dashboard. */
export type DeliveryStatus = "sent" | "partial" | "failed" | "forbidden";

/**
 * DASH-085 (parte 2) — grava o desfecho do ciclo na config
 * (`last_delivery_status/at/error`), que a lista do dashboard lê. A UI já lia
 * esses campos, mas nada os escrevia: a config aparecia como saudável mesmo
 * quando o envio era recusado ou falhava. Best-effort: falha aqui só vai ao log.
 */
async function recordDeliveryOutcome(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  args: { configId?: string | null; status: DeliveryStatus; error?: string | null; at: Date },
): Promise<void> {
  if (!args.configId) return;
  const { error } = await supabase
    .from("scheduled_report_configs")
    .update({
      last_delivery_status: args.status,
      last_delivery_at: args.at.toISOString(),
      last_delivery_error: args.error ?? null,
    })
    .eq("id", args.configId);
  if (error) {
    console.error("[send-scheduled-report] falha ao registrar o desfecho do relatório", {
      error: (error as Error).message,
    });
  }
}

/** DASH-084 (parte 2): caminho de falha com claim em mãos — registra e recua. */
async function releaseFailedAttempt(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  configId: string | null,
  occurrenceKey: string | null,
  attempt: ReportAttempt,
): Promise<void> {
  // DASH-085: a falha precisa ficar visível na lista mesmo quando não há claim
  // (execução manual ou sem ocorrência) — o motivo, antes, não aparecia. Só o
  // status é gravado: `next_send_at` é decisão do caminho de envio (o cron pula
  // o ciclo, a execução manual não mexe no agendamento), nunca do registro.
  const { error: outcomeError } = await supabase
    .from("scheduled_report_configs")
    .update({
      last_delivery_status: "failed",
      last_delivery_at: new Date().toISOString(),
      last_delivery_error: attempt.error ?? null,
    })
    .eq("id", configId ?? undefined);
  if (outcomeError) {
    console.error("[send-scheduled-report] falha ao registrar o desfecho do relatório", {
      error: (outcomeError as Error).message,
    });
  }
  if (!configId || !occurrenceKey) return;
  await recordReportAttempt(supabase, configId, occurrenceKey, attempt);
  await applyFailureBackoff(supabase, configId);
  await releaseReportClaim(supabase, configId);
}

export interface ScheduledReportDeps {
  /**
   * Cliente de escopo usuário (anon key) usado SÓ no gate manual de autorização:
   * `auth.getUser` (valida o JWT) + `rpc("is_admin_or_supervisor")`. Injetado
   * nos testes para não depender de rede nem de env.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  authClient?: any;
  /**
   * Cliente service-role usado SÓ depois da autorização (lookup do relatório,
   * envio e avanço do agendamento). Injetado nos testes.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase?: any;
  /**
   * DASH-086: cliente usado SÓ nas RPCs do Dashboard (`dashboard_kpi`,
   * `sentiment_trend`, `dashboard_leaderboard`), que decidem pelo `auth.uid()`.
   * Sem ele a edge monta um cliente com escopo do dono da config. Injetado nos
   * testes para não depender de rede nem de env.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rpcClient?: any;
  /** Override do CRON_SECRET (facilita o teste sem tocar no env do processo). */
  cronSecret?: string;
  /**
   * Override da lista de domínios confiáveis (facilita o teste sem tocar no env
   * do processo). Sem ele vale `TRUSTED_EMAIL_DOMAINS` e, na ausência desta, o
   * domínio da empresa. Nunca é uma lista vazia = "permite todos": o default é
   * fechado.
   */
  trustedDomains?: readonly string[];
}

/**
 * PD-23 / DD5 (docs 04–16): o relatório agendado só pode sair para o domínio da
 * empresa. Antes desta correção o handler mandava para qualquer string em
 * `recipients`, deixando dado do sistema vazar para fora.
 *
 * Mesma regra e MESMO default do allowlist de signup (GUC
 * `app.settings.trusted_domains`, migration 20260925140000, default
 * `promobrindes.com.br`, lista separada por vírgula, match exato de domínio e
 * falha fechada). PostgREST/Edge não leem GUC de banco e o cartão restringe os
 * arquivos a esta função (sem migration para expor a GUC por RPC), então a Edge
 * espelha a mesma convenção pelo env `TRUSTED_EMAIL_DOMAINS` — sem ela, vale o
 * domínio da empresa.
 */
const DEFAULT_TRUSTED_EMAIL_DOMAINS = "promobrindes.com.br";

/** Limite de destinatários por relatório: acima disso nada é enviado. */
const MAX_RECIPIENTS_PER_REPORT = 20;

/**
 * DASH-083 — as configs do dashboard (scheduled_report_configs) usam tipos
 * próprios; a Edge só conhece os tipos do relatório legado (scheduled_reports).
 * Mapa de equivalência: cada tipo da UI vira o tipo que esta Edge já sabe
 * montar. `full` = resumo executivo; `satisfaction` e `conversations` caem na
 * mesma análise de conversas do legado.
 */
const CONFIG_TO_REPORT_TYPE: Record<string, string> = {
  performance: "agent_performance",
  agents: "agent_performance",
  sla: "sla_compliance",
  conversations: "conversation_analytics",
  satisfaction: "conversation_analytics",
  full: "dashboard_summary",
  // Default do DDL (scheduled_report_configs.report_type) para configs antigas
  // sem tipo explícito na criação.
  dashboard: "dashboard_summary",
};

/** Linha de scheduled_report_configs (fonte da UI do dashboard). */
export interface ScheduledReportConfigRow {
  id: string;
  name: string;
  report_type: string;
  frequency: string;
  recipients: string[];
  is_active: boolean;
  last_sent_at: string | null;
  next_send_at: string | null;
}

/** Normaliza a lista de domínios: vírgula, trim, minúsculas, `@` inicial fora. */
export function resolveTrustedDomains(raw: string | null | undefined): string[] {
  const source = (raw ?? "").trim();
  const list = source === "" ? DEFAULT_TRUSTED_EMAIL_DOMAINS : source;
  return list
    .split(",")
    .map((domain) => domain.trim().toLowerCase().replace(/^@/, ""))
    .filter((domain) => domain.length > 0);
}

/** E-mail sintaticamente válido (um único `@`, parte local e domínio não vazios). */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Destinatário aceito só quando é e-mail válido E o domínio é exatamente um da
 * lista confiável (mesma checagem do trigger de signup). Tudo o que não passa é
 * recusado.
 */
export function isTrustedRecipient(recipient: unknown, trustedDomains: readonly string[]): boolean {
  if (typeof recipient !== "string") return false;
  const value = recipient.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(value)) return false;
  const domain = value.split("@")[1] ?? "";
  return trustedDomains.includes(domain);
}

/**
 * DASH-086 — janela do relatório segue a FREQUÊNCIA da config (antes era sempre
 * 7 dias, inclusive no "diário"): daily = 1 dia, weekly = 7, biweekly = 14,
 * monthly = 1 mês corrido, custom = 7 dias (disparo sob demanda, sem ciclo).
 */
export function reportWindow(frequency: unknown, now: Date): { from: Date; to: Date; days: number } {
  const days: Record<string, number> = { daily: 1, weekly: 7, biweekly: 14, custom: 7 };
  const freq = String(frequency ?? "");
  const from = new Date(now.getTime());
  if (freq === "monthly") {
    from.setUTCMonth(from.getUTCMonth() - 1);
  } else {
    from.setUTCDate(from.getUTCDate() - (days[freq] ?? 7));
  }
  return { from, to: now, days: Math.round((now.getTime() - from.getTime()) / 86_400_000) };
}

/**
 * DASH-086 — o relatório passa a usar as MESMAS RPCs do Dashboard, para o
 * e-mail e a tela nunca divergirem (e para acabar com as leituras sem
 * paginação e os defaults `|| 50`/`|| 3` do cálculo próprio). As RPCs são
 * liberadas ao `service_role`, mas decidem "quem vê o quê" pelo `auth.uid()`:
 * sem claim não há usuário e o KPI voltaria zerado. Por isso um cliente com
 * escopo do dono da config (JWT dele, ou o id de usuário na config) é usado
 * SÓ para essas chamadas; a leitura da config e as gravações seguem no
 * service-role. Falha da RPC nunca vira número: a seção fica "N/A".
 */
function dashboardRpcClient(
  report: Record<string, unknown>,
  deps: ScheduledReportDeps,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  serviceClient: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): any {
  if (deps.rpcClient) return deps.rpcClient;
  const ownerUserId = typeof report.owner_user_id === "string" ? report.owner_user_id : "";
  if (!ownerUserId) return serviceClient;
  return createClient(
    requireEnv("SUPABASE_URL"),
    Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "",
    {
      auth: { persistSession: false },
      global: {
        headers: {
          // Formato de claims do GoTrue: é o que o PostgREST lê em
          // `request.jwt.claims` → `auth.uid()`.
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""}`,
          "x-supabase-auth-claims": JSON.stringify({
            sub: ownerUserId,
            role: "authenticated",
            aud: "authenticated",
            exp: Math.floor(Date.now() / 1000) + 60,
          }),
        },
      },
    },
  );
}

export async function handleScheduledReport(
  req: Request,
  deps: ScheduledReportDeps = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const log = new Logger("send-scheduled-report");

  // DASH-084: estado do ciclo em curso, visível ao catch. Só há ocorrência
  // reivindicada quando `occurrenceKey` e `recordId` estão preenchidos.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let supabase: any = null;
  let usingConfig = false;
  let recordId: string | undefined;
  let occurrenceKey: string | null = null;

  try {
    // ── Cliente service-role: criado ANTES do gate SÓ para a leitura do cron
    // secret do Vault (não faz lookup nem efeito — os testes de rejeição contam
    // `fromCalls.length === 0`). A autorização decide o que esse cliente poderá
    // acessar logo abaixo.
    supabase = deps.supabase ?? createClient(
      requireEnv("SUPABASE_URL"),
      requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    );

    // ── Autorização (ANTES de parsear o corpo e antes de qualquer from()) ──
    const cronHeader = req.headers.get("x-cron-secret");
    let isCron: boolean;
    if (typeof deps.cronSecret !== "undefined") {
      // Override de teste: valor exato (vazio = fail-closed), sem rede nem Vault.
      const testSecret = deps.cronSecret;
      isCron = Boolean(cronHeader && testSecret && timingSafeEqual(cronHeader, testSecret));
    } else if (!cronHeader) {
      isCron = false;
    } else {
      const envSecret = Deno.env.get("CRON_SECRET") || "";
      let matched = Boolean(envSecret && timingSafeEqual(cronHeader, envSecret));
      if (!matched) {
        // DASH-083: CRON_SECRET é env compartilhado entre várias edges; o cron
        // deste job (trigger_due_scheduled_report_configs) envia o segredo
        // dedicado do Vault, não o CRON_SECRET. Sem conferir os dois, um
        // CRON_SECRET definido para outra edge causa 401 permanente aqui.
        // Fail-closed: sem RPC, não autoriza.
        const { data, error } = typeof supabase?.rpc === "function"
          ? await supabase.rpc("get_scheduled_report_cron_secret")
          : { data: null, error: new Error("rpc unavailable") };
        const vaultSecret = error ? "" : typeof data === "string" ? data : "";
        matched = Boolean(vaultSecret && timingSafeEqual(cronHeader, vaultSecret));
      }
      isCron = matched;
    }

    if (!isCron) {
      const authHeader = req.headers.get("Authorization") || "";
      if (!authHeader.toLowerCase().startsWith("bearer ")) {
        return errorResponse("Unauthorized", 401, req);
      }
      const token = authHeader.slice(7);
      // Cliente de escopo usuário: o JWT é validado e o papel conferido SEM a
      // service-role key — a decisão de autorização não usa cliente privilegiado.
      const authClient = deps.authClient ?? createClient(
        requireEnv("SUPABASE_URL"),
        Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "",
        {
          global: { headers: { Authorization: authHeader } },
          auth: { persistSession: false },
        },
      );
      const { data: { user }, error: authError } = await authClient.auth.getUser(token);
      if (authError || !user) {
        return errorResponse("Unauthorized", 401, req);
      }
      const { data: isPrivileged, error: roleError } = await authClient.rpc(
        "is_admin_or_supervisor",
        { _user_id: user.id },
      );
      // RPC de papel com erro não abre por falha: trata como não privilegiado.
      if (roleError || isPrivileged !== true) {
        return errorResponse("Forbidden", 403, req);
      }
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    const parsed = parseBody(ScheduledReportSchema, await req.json());
    if (!parsed.success) return validationErrorResponse(parsed, req);

    const { configId, reportId } = parsed.data;

    // DASH-083: a UI do dashboard grava em scheduled_report_configs; a tabela
    // legada scheduled_reports segue suportada (reportId) sem regressão.
    usingConfig = configId !== undefined;
    const lookupTable = usingConfig ? "scheduled_report_configs" : "scheduled_reports";
    recordId = usingConfig ? configId : reportId;

    const { data: report, error: reportError } = await supabase
      .from(lookupTable)
      .select("*")
      .eq("id", recordId)
      .single();

    if (reportError || !report) {
      return errorResponse("Report not found", 404, req);
    }

    // DASH-085 — revalida o DONO da config no momento do envio (cron e manual).
    // Quem criou a config pode ter sido rebaixado ou removido depois; sem isso
    // o cron seguiria enviando dados do sistema em nome de quem não pode mais.
    // Falha fechada: sem dono, perfil ausente, erro ou sem papel → nega, sem
    // claim, sem consulta de dados e sem Resend. A tabela legada fica como está.
    if (usingConfig) {
      const ownerCheck = await ownerStillPrivileged(supabase, report.created_by);
      if (!ownerCheck.ok) {
        log.error("Dono da config sem permissão de envio", { reason: ownerCheck.reason });
        // Cron: pula o ciclo (avança só `next_send_at`, nunca `last_sent_at`)
        // para a config negada não ficar vencida e ocupar o LIMIT do tick.
        if (isCron && report.frequency !== "custom") {
          const { error: skipError } = await supabase
            .from(lookupTable)
            .update({ next_send_at: nextScheduledSend(String(report.frequency ?? "")) })
            .eq("id", recordId)
            .select("id");
          if (skipError) {
            log.error("Falha ao pular o ciclo da config negada", { error: (skipError as Error).message });
          }
        }
        // DASH-085: a recusa fica visível na lista — a config parece ativa, mas
        // nunca enviaria, e sem isso o motivo não aparecia em lugar nenhum.
        await recordDeliveryOutcome(supabase, {
          configId: usingConfig ? recordId : null,
          status: "forbidden",
          error: "O criador deste relatório não tem mais permissão de envio",
          at: new Date(),
        });
        log.done(403, { status: "forbidden", reason: ownerCheck.reason });
        return jsonResponse({
          success: false,
          status: "forbidden",
          delivered: 0,
          failed: 0,
          total: 0,
          rejected: 0,
          last_sent_advanced: false,
          error: "O criador deste relatório não tem mais permissão de envio",
        }, 403, req);
      }
    }

    // DASH-084 — ocorrência idempotente. A config do dashboard passa a ter uma
    // chave de ciclo e só a execução que a reivindica envia. A tabela legada
    // `scheduled_reports` não tem as colunas e mantém o comportamento anterior.
    const now = new Date();
    if (usingConfig) {
      occurrenceKey = occurrenceKeyFor(String(report.frequency ?? ""), now);
      const { data: claim, error: claimError } = await supabase.rpc("claim_scheduled_report", {
        p_config_id: recordId,
        p_occurrence_key: occurrenceKey,
        p_lease_seconds: CLAIM_LEASE_SECONDS,
      });

      if (claimError) {
        log.error("Falha ao reivindicar a ocorrência do relatório", { error: (claimError as Error).message });
        return jsonResponse({
          success: false,
          status: "failed",
          delivered: 0,
          failed: 0,
          total: 0,
          rejected: 0,
          last_sent_advanced: false,
          error: "Falha ao registrar a ocorrência do relatório",
        }, 500, req);
      }

      const claimed = (claim as { claimed?: boolean; reason?: string } | null)?.claimed === true;
      if (!claimed) {
        const reason = (claim as { reason?: string } | null)?.reason ?? "not_claimed";
        // Já enviado/em curso: NÃO é erro, é o ciclo protegido. 200 para o cron
        // não repetir a chamada, com `deduplicated` explícito na resposta.
        const httpStatus = reason === "not_found" || reason === "inactive" ? 409 : 200;
        log.done(httpStatus, { deduplicated: true, reason });
        return jsonResponse({
          success: reason !== "not_found" && reason !== "inactive",
          status: "duplicate",
          deduplicated: true,
          reason,
          delivered: 0,
          failed: 0,
          total: 0,
          rejected: 0,
          last_sent_advanced: false,
        }, httpStatus, req);
      }
    }

    let reportData: Record<string, unknown> = {};
    let matchedReportType = false;
    // DASH-086: a janela acompanha a frequência do relatório.
    const window = reportWindow(report.frequency, now);
    const periodLabel = `${window.from.toLocaleDateString("pt-BR")} - ${window.to.toLocaleDateString("pt-BR")}`;
    const dashboardRpc = dashboardRpcClient(report as Record<string, unknown>, deps, supabase);
    const rpcError = (name: string, error: unknown) => {
      log.error("RPC do dashboard falhou ao montar o relatório", {
        rpc: name,
        error: error instanceof Error ? error.message : String(error),
      });
    };

    // Configs do dashboard usam tipos próprios; resolve para o tipo que esta
    // Edge monta. Desconhecido → nada é enviado (falha fechada, 404).
    const reportType = usingConfig
      ? (CONFIG_TO_REPORT_TYPE[String(report.report_type ?? "")] ?? "")
      : String(report.report_type ?? "");

    switch (reportType) {
      case "dashboard_summary": {
        matchedReportType = true;
        // DASH-086 — mesmos números da tela (dashboard_kpi/dashboard_contact_counts),
        // na janela da frequência. Sem RPC não há número inventado: "N/A".
        const [kpiRes, contactsRes] = await Promise.all([
          dashboardRpc.rpc("dashboard_kpi", {
            p_from: window.from.toISOString(),
            p_until: window.to.toISOString(),
            p_queue: null,
            p_agent: null,
          }),
          dashboardRpc.rpc("dashboard_contact_counts", {
            p_since: window.from.toISOString(),
            p_until: window.to.toISOString(),
            p_queue: null,
            p_agent: null,
          }),
        ]);
        if (kpiRes.error) rpcError("dashboard_kpi", kpiRes.error);
        if (contactsRes.error) rpcError("dashboard_contact_counts", contactsRes.error);
        const kpi = (kpiRes.error || !kpiRes.data) ? null : kpiRes.data as Record<string, unknown>;
        const contacts = (contactsRes.error || !contactsRes.data) ? null : contactsRes.data as Record<string, unknown>;
        const num = (source: Record<string, unknown> | null, key: string) => {
          const value = source?.[key];
          return typeof value === "number" && Number.isFinite(value) ? value : "N/A";
        };
        reportData = {
          title: "Resumo do Dashboard",
          period: periodLabel,
          newContacts: num(kpi, "resolvedToday"),
          newContactsPrevious: num(kpi, "resolvedYesterday"),
          totalContacts: num(contacts, "total"),
          openConversations: num(contacts, "open"),
          waitingInQueue: num(contacts, "pending"),
          avgResponseToday: num(kpi, "avgResponseToday"),
          avgResponsePrevious: num(kpi, "avgResponseYesterday"),
          slaBreachedToday: num(kpi, "slaBreachedToday"),
          answeredTodayCount: num(kpi, "answeredTodayCount"),
          answeredPreviousCount: num(kpi, "answeredYesterdayCount"),
        };
        break;
      }
      case "agent_performance": {
        matchedReportType = true;
        // DASH-086 — ranking da RPC do Dashboard (mesmo período da tela).
        const period = window.days === 1 ? "today" : window.days >= 28 ? "month" : "week";
        const { data: agents, error: agentsError } = await dashboardRpc.rpc("dashboard_leaderboard", {
          p_period: period,
          p_limit: 10,
        });
        if (agentsError) rpcError("dashboard_leaderboard", agentsError);
        reportData = {
          title: "Performance de Agentes",
          period: periodLabel,
          agents: !agentsError && Array.isArray(agents)
            ? agents.map((a: Record<string, unknown>) => ({
              name: a.name || "N/A",
              messagesHandled: a.messages_handled ?? 0,
              resolved: a.conversations_resolved ?? 0,
              avgResponseTime: a.avg_response_time ?? 0,
              satisfaction: a.satisfaction ?? 0,
              level: a.level ?? 0,
              xp: a.xp ?? 0,
            }))
            : "N/A",
        };
        break;
      }
      case "conversation_analytics": {
        matchedReportType = true;
        // DASH-086 — `sentiment_trend` (mesma série da tela) agrega por dia em
        // São Paulo, sem leitura sem paginação e sem o default `|| 50` que
        // virava "sentimento 50" quando a análise não tinha nota. A satisfação
        // estimada segue a regra IA-068 (média só das notas que existem).
        const windowDays = Math.max(1, Math.min(366, window.days));
        const [trendRes, analysesRes] = await Promise.all([
          dashboardRpc.rpc("sentiment_trend", { p_days: windowDays }),
          supabase.from("conversation_analyses").select("customer_satisfaction").gte("created_at", window.from.toISOString()),
        ]);
        if (trendRes.error) rpcError("sentiment_trend", trendRes.error);
        const trend: Array<Record<string, unknown>> = !trendRes.error && Array.isArray(trendRes.data) ? trendRes.data : [];
        const totalAnalyses = trend.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
        const analysesRows = Array.isArray(analysesRes.data) ? analysesRes.data : [];
        reportData = {
          title: "Análise de Conversas",
          period: periodLabel,
          totalAnalyses: trend.length ? totalAnalyses : analysesRows.length,
          // DASH-086 — a série do Dashboard (`sentiment_trend`) já agrega por dia; o
          // recorte positivo/negativo e o índice vêm dela, não da leitura crua.
          negativeAnalyses: trend.length
            ? trend.reduce((sum, row) => sum + (Number(row.negativos) || 0), 0)
            : "N/A",
          positiveAnalyses: trend.length
            ? trend.reduce((sum, row) => sum + (Number(row.positivos) || 0), 0)
            : "N/A",
          // Índice = (positivos − negativos) / total do período; sem avaliadas → "N/A".
          sentimentIndex: (() => {
            const positivos = trend.reduce((sum, row) => sum + (Number(row.positivos) || 0), 0);
            const negativos = trend.reduce((sum, row) => sum + (Number(row.negativos) || 0), 0);
            const total = trend.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
            return !trend.length || total === 0 ? "N/A" : Math.round(((positivos - negativos) / total) * 100);
          })(),
          // IA-023 (gêmeo do IA-068, abaixo): ausência de nota NÃO vira número. Antes
          // a análise sem `sentiment_score` entrava como 50 e puxava a média para o
          // neutro — inventando sentimento que o modelo não deu.
          avgSentiment: (() => {
            const notas = analysesRows
              .map((a: Record<string, unknown>) => a.sentiment_score)
              .filter((n: unknown): n is number => typeof n === "number" && Number.isFinite(n));
            return notas.length ? Math.round(notas.reduce((sum: number, n: number) => sum + n, 0) / notas.length) : "N/A";
          })(),
          // IA-068 — `customer_satisfaction` é a satisfação ESTIMADA pela IA (não CSAT
          // respondido). Só entra na média a nota que existe: antes a ausência virava 3
          // e inventava valor (regra IA-023: ausência não vira número).
          avgSatisfaction: (() => {
            const notas = analysesRows
              .map((a: Record<string, unknown>) => a.customer_satisfaction)
              .filter((n: unknown): n is number => typeof n === "number" && Number.isFinite(n));
            return notas.length ? (notas.reduce((sum: number, n: number) => sum + n, 0) / notas.length).toFixed(1) : "N/A";
          })(),
        };
        break;
      }
      case "sla_compliance": {
        matchedReportType = true;
        const { data: sla } = await supabase.from("conversation_sla").select("first_response_breached, first_response_at").gte("created_at", window.from.toISOString());
        // Mesma regra de elegibilidade do SLA de 1ª resposta do painel
        // (src/hooks/sla/slaFirstResponse.ts): AVALIADA = conversa com desfecho
        // (violada ou respondida no prazo); PENDENTE = sem desfecho, fora do
        // numerador E do denominador; a violação manda sobre o carimbo. Sem
        // nenhuma avaliada NÃO existe taxa (nunca 100%).
        const tally = tallyFirstResponse(sla || []);
        reportData = {
          title: "Cumprimento de SLA",
          period: periodLabel,
          evaluatedConversations: tally.evaluated,
          onTimeResponses: tally.onTime,
          responseBreaches: tally.breached,
          pendingResponses: tally.pending,
          responseComplianceRate: tally.evaluated > 0
            ? `${Math.round((tally.onTime / tally.evaluated) * 100)}%`
            : "N/A",
        };
        break;
      }
    }

    // DASH-083: config com report_type desconhecido (ou legado sem match) →
    // falha fechada; nunca monta e-mail vazio como "sucesso", nem avança ciclo.
    if (!matchedReportType) {
      log.error("Tipo de relatório não suportado", { refId: recordId, reportType });
      // DASH-084: a ocorrência existiu, mas não saiu — registra e libera o
      // lease para a config corrigida poder enviar no próximo ciclo.
      await releaseFailedAttempt(supabase, usingConfig ? (recordId ?? null) : null, occurrenceKey, {
        status: "failed",
        error: "Tipo de relatório não suportado",
      });
      return errorResponse("Unsupported report type", 404, req);
    }

    const emailHtml = buildReportEmail(reportData);

    // R2-API-023 (P2): falha total não confirma o ciclo; parcial confirma o
    // ciclo com status próprio, para não reenviar a quem já recebeu no próximo
    // cron. A resposta registra só os destinatários recusados.
    //
    // PD-23 / DD5: antes de enviar, cada destinatário precisa ser e-mail válido
    // E de domínio confiável; os demais são RECUSADOS. A recusa é registrada só
    // em CONTAGEM (nunca o endereço, que é dado pessoal) no log e na resposta.
    const trustedDomains = deps.trustedDomains
      ?? resolveTrustedDomains(Deno.env.get("TRUSTED_EMAIL_DOMAINS"));
    const declaredRecipients: string[] = Array.isArray(report.recipients) ? report.recipients : [];

    // Limite por relatório: acima dele NADA é enviado (falha fechada).
    if (declaredRecipients.length > MAX_RECIPIENTS_PER_REPORT) {
      log.error("Relatório acima do limite de destinatários", {
        refId: recordId,
        total: declaredRecipients.length,
        limit: MAX_RECIPIENTS_PER_REPORT,
      });
      log.done(422, { total: declaredRecipients.length, limit: MAX_RECIPIENTS_PER_REPORT });
      await releaseFailedAttempt(supabase, usingConfig ? (recordId ?? null) : null, occurrenceKey, {
        status: "failed",
        error: "Relatório acima do limite de destinatários",
      });
      return jsonResponse({
        success: false,
        status: "failed",
        delivered: 0,
        failed: 0,
        total: declaredRecipients.length,
        rejected: 0,
        last_sent_advanced: false,
        error: "Relatório acima do limite de destinatários",
      }, 422, req);
    }

    const recipients = declaredRecipients.filter((recipient) => isTrustedRecipient(recipient, trustedDomains));
    const rejected = declaredRecipients.length - recipients.length;
    if (rejected > 0) {
      log.error("Destinatários recusados por domínio não confiável", {
        refId: recordId,
        rejected,
        total: declaredRecipients.length,
      });
    }

    // Havia destinatários, mas nenhum é permitido: não há o que enviar. Não
    // avança o ciclo (nada saiu) para que a configuração seja corrigida.
    if (declaredRecipients.length > 0 && recipients.length === 0) {
      log.done(422, { rejected, total: declaredRecipients.length });
      await releaseFailedAttempt(supabase, usingConfig ? (recordId ?? null) : null, occurrenceKey, {
        status: "failed",
        error: "Nenhum destinatário permitido (domínio não confiável)",
        rejected,
      });
      return jsonResponse({
        success: false,
        status: "failed",
        delivered: 0,
        failed: 0,
        total: declaredRecipients.length,
        rejected,
        last_sent_advanced: false,
        error: "Nenhum destinatário permitido (domínio não confiável)",
      }, 422, req);
    }

    const delivered: string[] = [];
    const failed: string[] = [];
    const missingApiKey = recipients.length > 0 && !resendApiKey;

    if (missingApiKey) {
      log.error("Resend not configured: report not sent", { refId: recordId, recipients: recipients.length });
    } else {
      for (const recipient of recipients) {
        const emailResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "ZAPP Relatórios <relatorios@promobrindes.com.br>", to: recipient,
            subject: `📊 ${reportData.title} - ${reportData.period}`, html: emailHtml,
          }),
        });
        if (emailResponse.ok) {
          delivered.push(recipient);
        } else {
          failed.push(recipient);
          log.error(`Failed to send to ${recipient}`, { error: await emailResponse.text() });
        }
      }
    }

    const total = recipients.length;
    const deliveryStatus = delivered.length === total ? "sent" : delivered.length > 0 ? "partial" : "failed";

    if (deliveryStatus === "failed") {
      const httpStatus = missingApiKey ? 503 : 502;
      log.done(httpStatus, { deliveryStatus, delivered: delivered.length, failed: failed.length, total });
      // DASH-084: nada saiu — a ocorrência fica registrada como falha e o lease
      // é liberado; `next_send_at` recua pelo backoff (2→30 min).
      await releaseFailedAttempt(supabase, usingConfig ? (recordId ?? null) : null, occurrenceKey, {
        status: "failed",
        error: missingApiKey
          ? "Provedor de e-mail não configurado"
          : "Falha no envio para todos os destinatários",
        delivered: delivered.length,
        failed: failed.length,
        rejected,
      });
      return jsonResponse({
        success: false,
        status: deliveryStatus,
        delivered: delivered.length,
        failed: failed.length,
        total,
        rejected,
        failed_recipients: failed,
        last_sent_advanced: false,
        error: missingApiKey
          ? "Provedor de e-mail não configurado"
          : "Falha no envio para todos os destinatários",
      }, httpStatus, req);
    }

    // DASH-083: custom é sob demanda (botão "Enviar agora") — nunca avança o
    // `next_send_at`; o cron volta a elegê-lo por `next_send_at IS NULL`.
    const nextSendAt = report.frequency === "custom" ? null : nextScheduledSend(String(report.frequency ?? ""), now);
    const { data: updatedRows, error: scheduleError } = await supabase
      .from(lookupTable)
      .update({
        last_sent_at: now.toISOString(),
        next_send_at: nextSendAt,
        // DASH-084: marca a ocorrência como CONCLUÍDA; a próxima tentativa com
        // a mesma chave devolve `already_sent` no claim.
        ...(occurrenceKey ? { last_occurrence_key: occurrenceKey, claimed_until: null } : {}),
        // DASH-085: o desfecho vai no MESMO update do ciclo — status e avanço
        // do agendamento não podem divergir (um gravado, o outro não).
        ...(usingConfig
          ? {
            last_delivery_status: deliveryStatus,
            last_delivery_at: now.toISOString(),
            last_delivery_error: deliveryStatus === "partial"
              ? "Falha no envio para um ou mais destinatários"
              : null,
          }
          : {}),
      })
      .eq("id", recordId)
      .select("id");

    // R2-API-023: sem o UPDATE confirmado — erro OU zero linhas afetadas, que o
    // PostgREST devolve sem erro — o ciclo não está registrado; responder sucesso
    // aqui esconderia o envio e o próximo ciclo poderia repetir o lote.
    if (scheduleError || !Array.isArray(updatedRows) || updatedRows.length === 0) {
      log.error("Failed to advance scheduled report", {
        error: scheduleError ? (scheduleError as Error).message : "no rows updated",
      });
      log.done(500, { deliveryStatus, delivered: delivered.length, failed: failed.length, total });
      return jsonResponse({
        success: false,
        status: deliveryStatus,
        delivered: delivered.length,
        failed: failed.length,
        total,
        rejected,
        failed_recipients: failed,
        last_sent_advanced: false,
        error: "Falha ao registrar o envio do relatório",
      }, 500, req);
    }

    if (deliveryStatus === "partial") {
      log.done(207, { deliveryStatus, delivered: delivered.length, failed: failed.length, total });
      if (occurrenceKey) await recordReportAttempt(supabase, recordId ?? "", occurrenceKey, {
        status: "partial",
        delivered: delivered.length,
        failed: failed.length,
        rejected,
      });
      return jsonResponse({
        success: false,
        status: "partial",
        delivered: delivered.length,
        failed: failed.length,
        total,
        rejected,
        failed_recipients: failed,
        last_sent_advanced: true,
        error: "Falha no envio para um ou mais destinatários",
      }, 207, req);
    }

    log.done(200, { delivered: delivered.length, total });
    // DASH-084: envio confirmado — registra o desfecho e zera as falhas
    // consecutivas (o `last_occurrence_key` já foi gravado no UPDATE acima).
    if (occurrenceKey) await recordReportAttempt(supabase, recordId ?? "", occurrenceKey, {
      status: "sent",
      delivered: delivered.length,
      failed: 0,
      rejected,
    });
    return jsonResponse({
      success: true,
      status: "sent",
      delivered: delivered.length,
      failed: 0,
      total,
      rejected,
      last_sent_advanced: true,
      reportData,
    }, 200, req);
    // DASH-084: mesmo se a montagem falhar antes do claim, o registro da
    // tentativa precisa saber se havia ocorrência em curso — por isso o estado
    // fica um nível acima do try.
  } catch (error) {
    log.error("Error sending report", { error: (error as Error).message });
    // DASH-084: exceção depois do claim (montagem/consulta/Resend) também é
    // tentativa falha — sem isso o lease ficava preso e o motivo sumia.
    await releaseFailedAttempt(supabase, usingConfig ? (recordId ?? null) : null, occurrenceKey, {
      status: "failed",
      error: (error as Error).message,
    });
    return internalErrorResponse(error, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleScheduledReport(req));
}

/**
 * Elegibilidade ÚNICA do SLA de 1ª resposta, espelhando
 * `src/hooks/sla/slaFirstResponse.ts` (R2-SLA-001 / #458): a violação manda sobre o
 * carimbo; sem violação, o carimbo da resposta = no prazo; sem nenhum dos dois =
 * pendente, fora do numerador E do denominador. O painel e o histórico usam a mesma
 * regra; o relatório agendado passa a usá-la também.
 */
function tallyFirstResponse(
  rows: Array<Record<string, unknown>>,
): { evaluated: number; onTime: number; breached: number; pending: number } {
  const tally = { evaluated: 0, onTime: 0, breached: 0, pending: 0 };
  for (const row of rows) {
    if (row.first_response_breached) {
      tally.breached++;
      tally.evaluated++;
    } else if (row.first_response_at) {
      tally.onTime++;
      tally.evaluated++;
    } else {
      tally.pending++;
    }
  }
  return tally;
}

/**
 * DASH-084 — chave da ocorrência do relatório.
 *
 * Antes desta correção o handler só avançava `last_sent_at`/`next_send_at`
 * DEPOIS de enviar: duas execuções simultâneas (cron sobreposto, retry do
 * gateway ou "Enviar agora" junto do cron) liam a mesma config e mandavam o
 * mesmo e-mail duas vezes. A chave identifica o ciclo; `claim_scheduled_report`
 * garante que só uma execução o reivindica.
 *
 * Formato: `daily:AAAA-MM-DD`, `weekly:AAAA-Snn` (ISO), `biweekly:AAAA-Snn`,
 * `monthly:AAAA-MM`. `custom` é sob demanda e não tem ciclo.
 */
export function occurrenceKeyFor(frequency: string, at: Date): string {
  const y = at.getUTCFullYear();
  const isoWeek = isoWeekOf(at);
  switch (frequency) {
    case "daily": return `daily:${y}-${pad2(at.getUTCMonth() + 1)}-${pad2(at.getUTCDate())}`;
    case "weekly": return `weekly:${y}-S${pad2(isoWeek)}`;
    case "biweekly": return `biweekly:${y}-S${pad2(isoWeek)}`;
    case "monthly": return `monthly:${y}-${pad2(at.getUTCMonth() + 1)}`;
    default: return `custom:${y}-${pad2(at.getUTCMonth() + 1)}-${pad2(at.getUTCDate())}-${at.getUTCHours()}`;
  }
}

/**
 * Semana ISO-8601 (segunda a domingo, semana 1 = a que contém a 1ª quinta).
 * A proximidade da virada de ano faz o par (ano, semana) variar de forma que
 * contar dias/7 erraria.
 */
function isoWeekOf(date: Date): number {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * DASH-085 — o dono da config (`created_by` = `profiles.id`, NÃO o id de login)
 * ainda é admin/supervisor? Resolve perfil → `user_id` e lê `user_roles` direto
 * com o cliente service-role (sem depender de EXECUTE da RPC para esse papel).
 * Qualquer erro ou ausência nega; o motivo não carrega id nem e-mail.
 */
export async function ownerStillPrivileged(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  createdBy: unknown,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (typeof createdBy !== "string" || createdBy === "") return { ok: false, reason: "no_owner" };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("user_id")
    .eq("id", createdBy)
    .maybeSingle();
  if (profileError) return { ok: false, reason: "profile_error" };
  const userId = (profile as { user_id?: unknown } | null)?.user_id;
  if (typeof userId !== "string" || userId === "") return { ok: false, reason: "no_profile" };

  const { data: roles, error: rolesError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "supervisor"])
    .limit(1);
  if (rolesError) return { ok: false, reason: "role_error" };
  if (!Array.isArray(roles) || roles.length === 0) return { ok: false, reason: "not_privileged" };
  return { ok: true };
}

/** Fuso do calendário dos relatórios: a UI promete "às 8h" de Brasília (DASH-082). */
const REPORT_TIMEZONE = "America/Sao_Paulo";
const REPORT_HOUR = 8;

/** Dia de calendário (`yyyy-MM-dd`) de um instante em `REPORT_TIMEZONE`. */
function reportDayKey(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Desloca uma chave `yyyy-MM-dd` em dias, por aritmética de calendário (UTC, sem horas). */
function shiftDayKey(key: string, delta: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + delta * 86_400_000).toISOString().slice(0, 10);
}

/** Instante em que o relógio de `REPORT_TIMEZONE` marca `hour`:00 no dia `key`. */
function reportWallTimeToInstant(key: string, hour: number): Date {
  const [y, m, d] = key.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, hour);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: REPORT_TIMEZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(guess));
  const v = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour") % 24, v("minute"), v("second"));
  // asUtc - guess = deslocamento do fuso naquele instante (ex.: -3h em SP).
  return new Date(guess - (asUtc - guess));
}

/**
 * DASH-082 — próximo envio às 08:00 de Brasília. Antes era `setHours(8)` no fuso do runtime
 * (UTC nas edges): do 2º envio em diante o relatório saía às 05:00 de Brasília. Os dias são
 * contados no calendário de SP, para que entre 21h e 24h de Brasília o "amanhã"/a "próxima
 * segunda" não pulem um dia. CÓPIA em src/lib/scheduledReportSchedule.ts (mesmos casos de teste).
 * `custom` → null (sob demanda); frequência desconhecida → o instante atual.
 */
export function nextScheduledSend(frequency: string, now: Date = new Date()): string | null {
  if (frequency === "custom") return null;
  const today = reportDayKey(now);
  const dow = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  let target: string;
  switch (frequency) {
    case "daily": target = shiftDayKey(today, 1); break;
    case "weekly": target = shiftDayKey(today, (1 + 7 - dow) % 7 || 7); break;
    case "biweekly": target = shiftDayKey(today, 14); break;
    case "monthly": {
      const [y, m] = today.split("-").map(Number);
      target = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
      break;
    }
    default: return now.toISOString();
  }
  return reportWallTimeToInstant(target, REPORT_HOUR).toISOString();
}

function buildReportEmail(data: Record<string, unknown>): string {
  const rows = Object.entries(data)
    .filter(([key]) => key !== "title" && key !== "period" && key !== "agents")
    .map(([key, value]) =>
      `<tr><td style="padding:8px 12px;border-bottom:1px solid #eee;font-weight:500;color:#333;">${formatKey(key)}</td><td style="padding:8px 12px;border-bottom:1px solid #eee;color:#555;">${value}</td></tr>`
    ).join("");

  let agentsTable = "";
  if (data.agents && Array.isArray(data.agents)) {
    agentsTable = `<h3 style="margin-top:24px;color:#333;">Ranking de Agentes</h3>
      <table style="width:100%;border-collapse:collapse;margin-top:8px;">
        <tr style="background:#f5f5f5;"><th style="padding:8px;text-align:left;">Agente</th><th style="padding:8px;text-align:center;">Mensagens</th><th style="padding:8px;text-align:center;">Resolvidas</th><th style="padding:8px;text-align:center;">Nível</th></tr>
        ${data.agents.map((a: Record<string, unknown>) => `<tr><td style="padding:8px;">${a.name}</td><td style="padding:8px;text-align:center;">${a.messagesHandled}</td><td style="padding:8px;text-align:center;">${a.resolved}</td><td style="padding:8px;text-align:center;">${a.level}</td></tr>`).join("")}
      </table>`;
  }

  return `<!DOCTYPE html><html><body style="font-family:${EMAIL_FONT_STACK};margin:0;padding:20px;background:#f9fafb;">
    <div style="max-width:600px;margin:0 auto;background:white;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
      <div style="background:linear-gradient(135deg,#25D366,#128C7E);padding:24px;color:white;"><h1 style="margin:0;font-size:20px;">📊 ${data.title}</h1><p style="margin:4px 0 0;opacity:0.9;font-size:14px;">${data.period}</p></div>
      <div style="padding:24px;"><table style="width:100%;border-collapse:collapse;">${rows}</table>${agentsTable}</div>
      <div style="padding:16px 24px;background:#f9fafb;text-align:center;font-size:12px;color:#999;">Relatório gerado automaticamente • ZAPP Web</div>
    </div></body></html>`;
}

function formatKey(key: string): string {
  const map: Record<string, string> = {
    totalMessages: "Total de Mensagens", messagesReceived: "Mensagens Recebidas", messagesSent: "Mensagens Enviadas",
    newContacts: "Conversas Resolvidas no Período", newContactsPrevious: "Conversas Resolvidas no Período Anterior",
    totalContacts: "Contatos com Conversa", openConversations: "Conversas Abertas", waitingInQueue: "Aguardando na Fila",
    avgResponseToday: "1ª Resposta (mediana, s)", avgResponsePrevious: "1ª Resposta Período Anterior (mediana, s)",
    slaBreachedToday: "Violações de 1ª Resposta", answeredTodayCount: "Conversas Respondidas",
    answeredPreviousCount: "Conversas Respondidas Período Anterior",
    totalAnalyses: "Análises Realizadas", avgSentiment: "Sentimento Médio", sentimentIndex: "Índice de Sentimento (pos − neg, %)",
    positiveAnalyses: "Análises Positivas", negativeAnalyses: "Análises Negativas",
    avgSatisfaction: "Satisfação Estimada (IA) — média", evaluatedConversations: "Conversas Avaliadas",
    onTimeResponses: "Respostas no Prazo", pendingResponses: "Sem 1ª Resposta (pendentes)",
    responseComplianceRate: "Taxa de Resposta no Prazo",
    responseBreaches: "Violações de Resposta",
  };
  return map[key] || key;
}
