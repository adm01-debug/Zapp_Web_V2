// R2-API-022 (P1) — gate de autorização do send-scheduled-report.
//
// Aceite: 401 sem identidade; 403 para usuário comum; cron inválido/ausente
// rejeitado; admin/supervisor e cron válido admitidos; zero lookup de
// relatório / Resend / efeito service-role após rejeição; usuário comum não
// recebe reportData.
import { handleScheduledReport, isTrustedRecipient, nextScheduledSend, occurrenceKeyFor, reportWindow, resolveTrustedDomains } from "./index.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function makePost(opts: { headers?: Record<string, string>; body?: unknown } = {}) {
  return new Request("https://edge.invalid/send-scheduled-report", {
    method: "POST",
    headers: { "content-type": "application/json", ...(opts.headers ?? {}) },
    body: JSON.stringify(opts.body ?? { reportId: crypto.randomUUID() }),
  });
}

// Cliente de escopo usuário (anon key) usado SÓ no gate manual de autorização.
function authClientMock(opts: {
  user?: { id: string } | null;
  userError?: boolean;
  privileged?: boolean;
  roleError?: boolean;
} = {}) {
  return {
    auth: {
      getUser(_token?: string) {
        if (opts.userError) {
          return Promise.resolve({ data: { user: null }, error: new Error("bad token") });
        }
        return Promise.resolve({
          data: { user: opts.user ?? null },
          error: opts.user ? null : new Error("no user"),
        });
      },
    },
    rpc(name: string, _args?: unknown) {
      if (name === "is_admin_or_supervisor") {
        if (opts.roleError) return Promise.resolve({ data: null, error: new Error("rpc fail") });
        return Promise.resolve({ data: opts.privileged ?? false, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
  };
}

// Cliente service-role (usado SÓ depois da autorização) com contagem de tabelas.
// `updates` guarda o que o handler tentou gravar (R2-API-023: sem gravação, sem
// ciclo confirmado), e `updateError` simula indisponibilidade do banco.
/**
 * DASH-085: o desfecho do ciclo (`last_delivery_*`) é gravado na mesma tabela do
 * agendamento, mas é registro — não avanço. Estes asserts falam do avanço.
 */
const scheduling = (mock: { updates: Array<{ payload: Record<string, unknown> }> }) =>
  mock.updates.filter((u) => !("last_delivery_status" in u.payload));

const deliveryOutcome = (mock: { updates: Array<{ payload: Record<string, unknown> }> }) =>
  mock.updates.filter((u) => "last_delivery_status" in u.payload);

function serviceMock(opts: {
  report?: unknown;
  reportError?: unknown;
  config?: unknown;
  configError?: unknown;
  updateError?: unknown;
  updateRows?: unknown[];
  slaRows?: unknown[];
  /**
   * DASH-086/IA-068: linhas de `conversation_analyses` usadas na média da
   * satisfação ESTIMADA (a série de sentimento vem de `sentiment_trend`).
   */
  analysesRows?: unknown[];
  /** DASH-084: resposta de `claim_scheduled_report`. Default = reivindicado. */
  claim?: unknown;
  claimError?: unknown;
  /**
   * DASH-085: dono da config. `profiles.user_id` do perfil em `created_by` e os
   * papéis privilegiados dele em `user_roles`. Default = dono admin (os casos
   * antigos com configId seguem enviando).
   */
  ownerUserId?: string | null;
  ownerProfileError?: unknown;
  ownerRoles?: string[];
  ownerRolesError?: unknown;
} = {}) {
  const fromCalls: string[] = [];
  const updates: Array<{ table: string; payload: Record<string, unknown> }> = [];
  const rpcCalls: string[] = [];
  const rpcArgs: Array<{ name: string; args: Record<string, unknown> }> = [];
  let currentTable = "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const qb: any = {
    select: () => qb,
    // `.gte()` é o terminal da consulta de SLA; roteia para as linhas semeadas
    // quando o teste as fornece (senão mantém o encadeamento antigo).
    // DASH-086: o terminal roteia pela tabela — `conversation_sla` (SLA),
    // `conversation_analyses` (satisfação estimada) — ou segue o encadeamento.
    gte: () => {
      if (currentTable === "conversation_analyses" && opts.analysesRows !== undefined) {
        return Promise.resolve({ data: opts.analysesRows, error: null });
      }
      return opts.slaRows === undefined ? qb : Promise.resolve({ data: opts.slaRows, error: null });
    },
    eq: () => qb,
    order: () => qb,
    in: () => qb,
    // DASH-085: `user_roles ... .limit(1)` é o terminal da checagem do dono.
    limit: () => {
      if (currentTable === "user_roles") {
        if (opts.ownerRolesError) return Promise.resolve({ data: null, error: opts.ownerRolesError });
        const roles = opts.ownerRoles ?? ["admin"];
        return Promise.resolve({ data: roles.map((role) => ({ role })), error: null });
      }
      return Promise.resolve({ data: [], error: null });
    },
    // DASH-085: perfil do dono (`profiles.id` → `user_id`).
    maybeSingle: () => {
      if (currentTable === "profiles") {
        if (opts.ownerProfileError) return Promise.resolve({ data: null, error: opts.ownerProfileError });
        const userId = opts.ownerUserId === undefined ? "user-dono" : opts.ownerUserId;
        return Promise.resolve({ data: userId === null ? null : { user_id: userId }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
    // Queries "livres" (messages/contacts/agent_stats/…) são awaited pelo
    // handler; o supabase-js real devolve uma promessa encadeável. Mock
    // thenable → lista vazia sem bloquear o encadeamento.
    then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
    // DASH-083: o lookup roteia pela tabela — scheduled_report_configs
    // (dashboard) ou scheduled_reports (legado); qualquer outra tabela não
    // resolve em `.single()`.
    single: () => {
      if (currentTable === "scheduled_report_configs") {
        return Promise.resolve({ data: opts.config ?? null, error: opts.configError ?? null });
      }
      if (currentTable === "scheduled_reports") {
        return Promise.resolve({ data: opts.report ?? null, error: opts.reportError ?? null });
      }
      return Promise.resolve({ data: null, error: { message: "unexpected single()" } });
    },
    update: (payload: Record<string, unknown>) => {
      updates.push({ table: currentTable, payload });
      // O PostgREST devolve `data` com as linhas afetadas (array vazio = nada foi
      // gravado, sem erro) e `error` quando a escrita falha.
      const result = {
        data: opts.updateError ? null : (opts.updateRows ?? [{ id: "linha-atualizada" }]),
        error: opts.updateError ?? null,
      };
      // Cadeia do UPDATE: `.eq()` continua encadeável e `.select()` resolve o
      // resultado do PostgREST (que é o que o handler confere).
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const updateChain: any = {
        eq: () => updateChain,
        select: () => Promise.resolve(result),
      };
      return updateChain;
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase: any = {
    from: (table: string) => {
      currentTable = table;
      fromCalls.push(table);
      return qb;
    },
    // Vault do cron (DASH-083): devolve o segredo quando a Edge consulta a RPC.
    rpc: (name: string, args: Record<string, unknown> = {}) => {
      rpcCalls.push(name);
      rpcArgs.push({ name, args });
      if (name === "claim_scheduled_report") {
        return Promise.resolve({
          data: opts.claim ?? { claimed: true, occurrence_key: "ocorrencia" },
          error: opts.claimError ?? null,
        });
      }
      return Promise.resolve({ data: "segredo", error: null });
    },
  };
  return { supabase, fromCalls, updates, rpcCalls, rpcArgs };
}

Deno.test("auth: sem identidade → 401 e zero lookup/Resend/service-role", async () => {
  const mock = serviceMock();
  const req = makePost();
  const res = await handleScheduledReport(req, { supabase: mock.supabase, cronSecret: "" });
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  assert(mock.fromCalls.length === 0, `from() não deveria ser chamado: ${JSON.stringify(mock.fromCalls)}`);
  const body = await res.json();
  assert(!("reportData" in body), "401 não pode conter reportData");
});

Deno.test("auth: x-cron-secret errado → 401 sem efeito", async () => {
  const mock = serviceMock();
  const req = makePost({ headers: { "x-cron-secret": "errado" } });
  const res = await handleScheduledReport(req, { supabase: mock.supabase, cronSecret: "segredo" });
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  assert(mock.fromCalls.length === 0, `from() não deveria ser chamado: ${JSON.stringify(mock.fromCalls)}`);
});

Deno.test("auth: CRON_SECRET vazio → x-cron-secret não autoriza (fail closed)", async () => {
  const mock = serviceMock();
  const req = makePost({ headers: { "x-cron-secret": "qualquer" } });
  const res = await handleScheduledReport(req, { supabase: mock.supabase, cronSecret: "" });
  assert(res.status === 401, `esperado 401 (falha fechada), recebido ${res.status}`);
  assert(mock.fromCalls.length === 0, `from() não deveria ser chamado: ${JSON.stringify(mock.fromCalls)}`);
});

Deno.test("auth: Bearer inválido → 401 sem efeito", async () => {
  const mock = serviceMock();
  const req = makePost({ headers: { Authorization: "Bearer token-invalido" } });
  const res = await handleScheduledReport(req, {
    supabase: mock.supabase,
    authClient: authClientMock({ userError: true }),
  });
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  assert(mock.fromCalls.length === 0, `from() não deveria ser chamado: ${JSON.stringify(mock.fromCalls)}`);
});

Deno.test("auth: usuário comum (JWT válido, sem admin/supervisor) → 403 sem reportData", async () => {
  const mock = serviceMock();
  const req = makePost({ headers: { Authorization: "Bearer jwt-comum" } });
  const res = await handleScheduledReport(req, {
    supabase: mock.supabase,
    authClient: authClientMock({ user: { id: "user-001" }, privileged: false }),
  });
  assert(res.status === 403, `esperado 403, recebido ${res.status}`);
  assert(mock.fromCalls.length === 0, `from() não deveria ser chamado: ${JSON.stringify(mock.fromCalls)}`);
  const body = await res.json();
  assert(!("reportData" in body), "usuário comum não pode receber reportData");
});

Deno.test("auth: erro na RPC de papel → 403 (não abre por falha)", async () => {
  const mock = serviceMock();
  const req = makePost({ headers: { Authorization: "Bearer jwt-admin" } });
  const res = await handleScheduledReport(req, {
    supabase: mock.supabase,
    authClient: authClientMock({ user: { id: "user-admin" }, roleError: true }),
  });
  assert(res.status === 403, `esperado 403 (fail closed na RPC), recebido ${res.status}`);
  assert(mock.fromCalls.length === 0, "from() não deveria ser chamado após erro de papel");
});

Deno.test("auth: admin admitido → alcança o lookup do relatório", async () => {
  const mock = serviceMock({ reportError: { message: "not found" } });
  const req = makePost({ headers: { Authorization: "Bearer jwt-admin" } });
  const res = await handleScheduledReport(req, {
    supabase: mock.supabase,
    authClient: authClientMock({ user: { id: "user-admin" }, privileged: true }),
  });
  assert(res.status === 404, `esperado 404 (auth ok, relatório ausente), recebido ${res.status}`);
  assert(mock.fromCalls.includes("scheduled_reports"), "admin autorizado deve alcançar o lookup");
});

Deno.test("auth: cron válido → admitido, alcança o lookup do relatório", async () => {
  const mock = serviceMock({ reportError: { message: "not found" } });
  const req = makePost({ headers: { "x-cron-secret": "segredo" } });
  const res = await handleScheduledReport(req, { supabase: mock.supabase, cronSecret: "segredo" });
  assert(res.status === 404, `esperado 404 (auth ok via cron), recebido ${res.status}`);
  assert(mock.fromCalls.includes("scheduled_reports"), "cron válido deve alcançar o lookup");
});

Deno.test("admin autorizado processa o relatório e recebe reportData", async () => {
  const mock = serviceMock({
    report: { id: crypto.randomUUID(), report_type: "dashboard_summary", recipients: [], frequency: "daily" },
  });
  const req = makePost({
    headers: { Authorization: "Bearer jwt-admin" },
    body: { reportId: crypto.randomUUID() },
  });
  const res = await handleScheduledReport(req, {
    supabase: mock.supabase,
    authClient: authClientMock({ user: { id: "user-admin" }, privileged: true }),
  });
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.success === true, `success esperado true: ${JSON.stringify(body)}`);
  assert(body.reportData && body.reportData.title === "Resumo do Dashboard",
    `reportData inesperado: ${JSON.stringify(body.reportData)}`);
});

// ──────────────────────────────────────────────────────────────────────────────────
// R2-API-023 (P2) — falha de envio NÃO pode marcar o relatório como enviado.
//
// Antes da correção o handler registrava `last_sent_at`/`next_send_at` e
// devolvia `success: true` mesmo com a chave do provedor ausente, com recusa
// HTTP de um destinatário ou com o UPDATE do agendamento falhando. Aceite:
// nenhuma dessas falhas avança o agendamento nem responde sucesso, e a resposta
// distingue enviado de parcial e de falha.
// ──────────────────────────────────────────────────────────────────────────────────

const CRON_HEADERS = { "x-cron-secret": "segredo" };

/** Substitui `globalThis.fetch` pelo provedor de e-mail falso (um status por envio). */
function withResendStub(statuses: number[]) {
  const original = globalThis.fetch;
  const calls: string[] = [];
  const recipients: string[] = [];
  const htmls: string[] = [];
  let index = 0;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    if (!url.includes("api.resend.com/emails")) {
      throw new Error(`fetch inesperado no teste: ${url}`);
    }
    const payload = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (typeof payload.to === "string") recipients.push(payload.to);
    if (typeof payload.html === "string") htmls.push(payload.html);
    const status = statuses[index] ?? statuses[statuses.length - 1] ?? 200;
    index += 1;
    return Promise.resolve(
      new Response(JSON.stringify(status >= 400 ? { message: "recusado" } : { id: "email-id" }), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;
  return {
    calls,
    recipients,
    htmls,
    restore: () => { globalThis.fetch = original; },
  };
}

/** Define/limpa RESEND_API_KEY durante o teste e restaura o valor anterior. */
async function withResendKey<T>(key: string | null, fn: () => Promise<T>): Promise<T> {
  const previous = Deno.env.get("RESEND_API_KEY");
  if (key === null) Deno.env.delete("RESEND_API_KEY");
  else Deno.env.set("RESEND_API_KEY", key);
  try {
    return await fn();
  } finally {
    if (previous === undefined) Deno.env.delete("RESEND_API_KEY");
    else Deno.env.set("RESEND_API_KEY", previous);
  }
}

function reportWith(recipients: string[]) {
  return {
    id: crypto.randomUUID(),
    report_type: "dashboard_summary",
    recipients,
    frequency: "daily",
  };
}

function cronPost() {
  return makePost({ headers: CRON_HEADERS, body: { reportId: crypto.randomUUID() } });
}

function cronConfigPost() {
  return makePost({ headers: CRON_HEADERS, body: { configId: crypto.randomUUID() } });
}

Deno.test("envio: provedor recusa TODOS os destinatários → não marca enviado nem responde sucesso", async () => {
  const mock = serviceMock({ report: reportWith(["a@promobrindes.com.br", "b@promobrindes.com.br"]) });
  const resend = withResendStub([422, 422]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status !== 200, `resposta 200 após falha total de envio: ${res.status}`);
      assert(body.success !== true, `success não pode ser true: ${JSON.stringify(body)}`);
      assert(body.status === "failed", `status esperado "failed": ${JSON.stringify(body)}`);
      assert(body.last_sent_advanced === false, `last_sent_advanced deve ser false: ${JSON.stringify(body)}`);
      assert(resend.calls.length === 2, `os dois destinatários devem ser tentados: ${resend.calls.length}`);
      assert(scheduling(mock).length === 0,
        `agendamento não pode avançar após falha total: ${JSON.stringify(mock.updates)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("envio: um destinatário recusado → parcial avança ciclo e registra só o recusado", async () => {
  const mock = serviceMock({ report: reportWith(["aceito@promobrindes.com.br", "recusado@promobrindes.com.br"]) });
  const resend = withResendStub([200, 422]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status !== 200, `parcial não deve ser 200 cheio: ${res.status}`);
      assert(body.success !== true, `success não pode ser true no parcial: ${JSON.stringify(body)}`);
      assert(body.status === "partial", `status esperado "partial": ${JSON.stringify(body)}`);
      assert(body.delivered === 1 && body.failed === 1 && body.total === 2,
        `contagem inesperada: ${JSON.stringify(body)}`);
      assert(JSON.stringify(resend.recipients) === JSON.stringify(["aceito@promobrindes.com.br", "recusado@promobrindes.com.br"]),
        `cada destinatário original deve ser tentado uma vez: ${JSON.stringify(resend.recipients)}`);
      assert(JSON.stringify(body.failed_recipients) === JSON.stringify(["recusado@promobrindes.com.br"]),
        `a resposta deve registrar só o destinatário recusado: ${JSON.stringify(body)}`);
      assert(!("delivered_recipients" in body), `não deve registrar quem já recebeu para reenvio: ${JSON.stringify(body)}`);
      assert(body.last_sent_advanced === true, `partial deve avançar last_sent_at: ${JSON.stringify(body)}`);
      assert(mock.updates.length === 1,
        `agendamento deve avançar uma vez no parcial: ${JSON.stringify(mock.updates)}`);
      const payload = mock.updates[0].payload;
      assert(typeof payload.last_sent_at === "string" && payload.last_sent_at.length > 0,
        `last_sent_at ausente no parcial: ${JSON.stringify(payload)}`);
      assert(typeof payload.next_send_at === "string" && payload.next_send_at.length > 0,
        `next_send_at ausente no parcial: ${JSON.stringify(payload)}`);
      assert(!("recipients" in payload), `não pode sobrescrever a lista durável de destinatários: ${JSON.stringify(payload)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("envio: RESEND_API_KEY ausente com destinatários → falha de configuração não marca enviado", async () => {
  const mock = serviceMock({ report: reportWith(["a@promobrindes.com.br"]) });
  const resend = withResendStub([200]);
  try {
    await withResendKey(null, async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status >= 500, `falha de configuração não pode responder 2xx: ${res.status}`);
      assert(body.success !== true, `success não pode ser true: ${JSON.stringify(body)}`);
      assert(body.status === "failed", `status esperado "failed": ${JSON.stringify(body)}`);
      assert(resend.calls.length === 0, "não pode chamar o provedor sem chave configurada");
      assert(scheduling(mock).length === 0,
        `agendamento não pode avançar sem provedor configurado: ${JSON.stringify(mock.updates)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("envio: falha do UPDATE do agendamento → não anuncia sucesso", async () => {
  const mock = serviceMock({
    report: reportWith(["a@promobrindes.com.br"]),
    updateError: { message: "banco indisponível" },
  });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status >= 500, `UPDATE falho não pode responder 2xx: ${res.status}`);
      assert(body.success !== true, `success não pode ser true: ${JSON.stringify(body)}`);
      assert(body.last_sent_advanced === false, `last_sent_advanced deve ser false: ${JSON.stringify(body)}`);
      assert(mock.updates.length === 1, `o UPDATE deve ter sido tentado uma vez: ${JSON.stringify(mock.updates)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("envio: UPDATE sem nenhuma linha afetada → não anuncia sucesso", async () => {
  const mock = serviceMock({ report: reportWith(["a@promobrindes.com.br"]), updateRows: [] });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status >= 500, `zero linhas gravadas não pode responder 2xx: ${res.status}`);
      assert(body.success !== true, `success não pode ser true: ${JSON.stringify(body)}`);
      assert(body.last_sent_advanced === false, `last_sent_advanced deve ser false: ${JSON.stringify(body)}`);
    });
  } finally {
    resend.restore();
  }
});

// ──────────────────────────────────────────────────────────────────────────────────
// R2-SLA-001 / #458 — o relatório agendado de SLA usa a MESMA regra de
// elegibilidade do painel/histórico (src/hooks/sla/slaFirstResponse.ts):
// pendentes ficam fora do numerador E do denominador; sem avaliadas não há taxa
// (nunca 100%). A taxa de resolução sai do relatório.
// ──────────────────────────────────────────────────────────────────────────────────

function slaReport() {
  return { id: crypto.randomUUID(), report_type: "sla_compliance", recipients: [], frequency: "daily" };
}

function pendingRow() {
  return { first_response_breached: false, first_response_at: null };
}

Deno.test("sla: pendente não entra no denominador nem no numerador (1 violada + 9 pendentes → 0%)", async () => {
  const mock = serviceMock({
    report: slaReport(),
    slaRows: [{ first_response_breached: true, first_response_at: null }, ...Array.from({ length: 9 }, pendingRow)],
  });
  const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
  const body = await res.json();
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const data = body.reportData;
  assert(data.evaluatedConversations === 1, `avaliadas deve ser 1: ${JSON.stringify(data)}`);
  assert(data.onTimeResponses === 0, `no prazo deve ser 0: ${JSON.stringify(data)}`);
  assert(data.responseBreaches === 1, `violações deve ser 1: ${JSON.stringify(data)}`);
  assert(data.pendingResponses === 9, `pendentes deve ser 9: ${JSON.stringify(data)}`);
  assert(data.responseComplianceRate === "0%", `taxa deve ser 0% (não 90%): ${JSON.stringify(data)}`);
  assert(!("resolutionComplianceRate" in data), `taxa de resolução não pode existir: ${JSON.stringify(data)}`);
  assert(!("resolutionBreaches" in data), `violações de resolução não podem existir: ${JSON.stringify(data)}`);
  assert(!("totalConversations" in data), `total bruto não pode existir: ${JSON.stringify(data)}`);
});

Deno.test("sla: sem nenhuma avaliada → taxa 'N/A' e pendentes à parte (nunca 100%)", async () => {
  const mock = serviceMock({
    report: slaReport(),
    slaRows: Array.from({ length: 3 }, pendingRow),
  });
  const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
  const body = await res.json();
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const data = body.reportData;
  assert(data.evaluatedConversations === 0, `avaliadas deve ser 0: ${JSON.stringify(data)}`);
  assert(data.pendingResponses === 3, `pendentes deve ser 3: ${JSON.stringify(data)}`);
  assert(data.responseComplianceRate === "N/A", `taxa deve ser "N/A": ${JSON.stringify(data)}`);
});

Deno.test("sla: taxa = no prazo / avaliadas (2 no prazo + 1 violada → 67%)", async () => {
  const mock = serviceMock({
    report: slaReport(),
    slaRows: [
      { first_response_breached: false, first_response_at: "2026-10-12T10:00:00Z" },
      { first_response_breached: false, first_response_at: "2026-10-12T11:00:00Z" },
      { first_response_breached: true, first_response_at: null },
    ],
  });
  const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
  const body = await res.json();
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const data = body.reportData;
  assert(data.evaluatedConversations === 3, `avaliadas deve ser 3: ${JSON.stringify(data)}`);
  assert(data.onTimeResponses === 2, `no prazo deve ser 2: ${JSON.stringify(data)}`);
  assert(data.responseComplianceRate === "67%", `taxa deve ser 67%: ${JSON.stringify(data)}`);
});

Deno.test("envio: todos aceitos → avança last_sent_at/next_send_at e responde sucesso", async () => {
  const mock = serviceMock({ report: reportWith(["a@promobrindes.com.br", "b@promobrindes.com.br"]) });
  const resend = withResendStub([200, 200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status === 200, `esperado 200, recebido ${res.status}`);
      assert(body.success === true && body.status === "sent", `resposta inesperada: ${JSON.stringify(body)}`);
      assert(body.delivered === 2 && body.total === 2, `contagem inesperada: ${JSON.stringify(body)}`);
      assert(mock.updates.length === 1, `agendamento deve avançar uma vez: ${JSON.stringify(mock.updates)}`);
      const payload = mock.updates[0].payload;
      assert(typeof payload.last_sent_at === "string" && payload.last_sent_at.length > 0,
        `last_sent_at ausente: ${JSON.stringify(payload)}`);
      assert(typeof payload.next_send_at === "string" && payload.next_send_at.length > 0,
        `next_send_at ausente: ${JSON.stringify(payload)}`);
    });
  } finally {
    resend.restore();
  }
});

// ──────────────────────────────────────────────────────────────────────────────────
// PD-23 / DD5 (docs 04–16) — o relatório agendado só envia para o domínio da
// empresa. Antes, qualquer string em `recipients` era aceita e o sistema
// mandava dado para fora. Aceite: e-mail inválido OU domínio fora da lista
// confiável é recusado, a recusa é registrada só em CONTAGEM (nunca o en-
// dereço), nada sai para o recusado e, se houver recusa, o ciclo segue a regra
// (nada permitido = não avança; parcial permitido = avança só o permitido).
// O default da lista é `promobrindes.com.br`, a mesma GUC de signup
// (`app.settings.trusted_domains`), espelhada no env `TRUSTED_EMAIL_DOMAINS`.
// ──────────────────────────────────────────────────────────────────────────────────

/** Define/limpa TRUSTED_EMAIL_DOMAINS durante o teste e restaura o valor anterior. */
async function withTrustedDomainsEnv<T>(value: string | null, fn: () => Promise<T>): Promise<T> {
  const previous = Deno.env.get("TRUSTED_EMAIL_DOMAINS");
  if (value === null) Deno.env.delete("TRUSTED_EMAIL_DOMAINS");
  else Deno.env.set("TRUSTED_EMAIL_DOMAINS", value);
  try {
    return await fn();
  } finally {
    if (previous === undefined) Deno.env.delete("TRUSTED_EMAIL_DOMAINS");
    else Deno.env.set("TRUSTED_EMAIL_DOMAINS", previous);
  }
}

/** Garante que CRON_SECRET fica ausente durante o teste (isola de testes de outras Edges que setam o env) e restaura o valor anterior. */
async function withCronSecretEnv<T>(value: string | null, fn: () => Promise<T>): Promise<T> {
  const previous = Deno.env.get("CRON_SECRET");
  if (value === null) Deno.env.delete("CRON_SECRET");
  else Deno.env.set("CRON_SECRET", value);
  try {
    return await fn();
  } finally {
    if (previous === undefined) Deno.env.delete("CRON_SECRET");
    else Deno.env.set("CRON_SECRET", previous);
  }
}

Deno.test("pd23: domínio externo → nada é enviado, ciclo não avança e a resposta não expõe o endereço", async () => {
  const EXTERNO = "externo@gmail.com";
  const mock = serviceMock({ report: reportWith([EXTERNO]) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status === 422, `esperado 422, recebido ${res.status}`);
      assert(body.success !== true, `não pode ser sucesso: ${JSON.stringify(body)}`);
      assert(body.rejected === 1, `rejected deve ser 1: ${JSON.stringify(body)}`);
      assert(resend.calls.length === 0, `não pode chamar o provedor para domínio externo: ${JSON.stringify(resend.calls)}`);
      assert(scheduling(mock).length === 0, `ciclo não pode avançar: ${JSON.stringify(mock.updates)}`);
      assert(!JSON.stringify(body).includes(EXTERNO),
        `a resposta não pode conter o endereço recusado (dado pessoal): ${JSON.stringify(body)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("pd23: misto → só o destinatário confiável é enviado; o externo vira contagem, sem endereço", async () => {
  const EXTERNO = "externo@gmail.com";
  const OK = "ok@promobrindes.com.br";
  const mock = serviceMock({ report: reportWith([OK, EXTERNO]) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status === 200, `esperado 200, recebido ${res.status}`);
      assert(body.success === true && body.status === "sent", `resposta inesperada: ${JSON.stringify(body)}`);
      assert(body.delivered === 1 && body.total === 1 && body.rejected === 1,
        `contagem inesperada: ${JSON.stringify(body)}`);
      assert(JSON.stringify(resend.recipients) === JSON.stringify([OK]),
        `só o confiável deve ser tentado: ${JSON.stringify(resend.recipients)}`);
      assert(mock.updates.length === 1, `ciclo deve avançar uma vez: ${JSON.stringify(mock.updates)}`);
      assert(!JSON.stringify(body).includes(EXTERNO),
        `a resposta não pode conter o endereço recusado: ${JSON.stringify(body)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("pd23: e-mail inválido (sem @) é recusado junto ao domínio", async () => {
  const mock = serviceMock({ report: reportWith(["sem-arroba", "ok@promobrindes.com.br"]) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(body.rejected === 1 && body.delivered === 1 && body.total === 1,
        `contagem inesperada: ${JSON.stringify(body)}`);
      assert(JSON.stringify(resend.recipients) === JSON.stringify(["ok@promobrindes.com.br"]),
        `só o válido deve ser tentado: ${JSON.stringify(resend.recipients)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("pd23: acima do limite de destinatários → nada é enviado e o ciclo não avança", async () => {
  const vinteUm = Array.from({ length: 21 }, (_, i) => `user${i}@promobrindes.com.br`);
  const mock = serviceMock({ report: reportWith(vinteUm) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status === 422, `esperado 422, recebido ${res.status}`);
      assert(body.success !== true, `não pode ser sucesso: ${JSON.stringify(body)}`);
      assert(resend.calls.length === 0, `não pode enviar acima do limite: ${resend.calls.length}`);
      assert(scheduling(mock).length === 0, `ciclo não pode avançar: ${JSON.stringify(mock.updates)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("pd23: env TRUSTED_EMAIL_DOMAINS troca a lista confiável", async () => {
  await withTrustedDomainsEnv("parceiro.com.br", async () => {
    const mock = serviceMock({ report: reportWith(["parceiro@parceiro.com.br", "empresa@promobrindes.com.br"]) });
    const resend = withResendStub([200]);
    try {
      await withResendKey("chave-de-teste", async () => {
        const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
        const body = await res.json();
        assert(body.delivered === 1 && body.rejected === 1, `contagem inesperada: ${JSON.stringify(body)}`);
        assert(JSON.stringify(resend.recipients) === JSON.stringify(["parceiro@parceiro.com.br"]),
          `só o domínio do env deve sair: ${JSON.stringify(resend.recipients)}`);
      });
    } finally {
      resend.restore();
    }
  });
});

Deno.test("pd23: default é o domínio da empresa; vazio cai no default e a normalização trata vírgula/caixa", () => {
  assert(JSON.stringify(resolveTrustedDomains(undefined)) === JSON.stringify(["promobrindes.com.br"]),
    `default inesperado: ${JSON.stringify(resolveTrustedDomains(undefined))}`);
  assert(JSON.stringify(resolveTrustedDomains("")) === JSON.stringify(["promobrindes.com.br"]),
    "vazio deve cair no default (falha fechada)");
  assert(JSON.stringify(resolveTrustedDomains(" @A.com , b.com,,C.com ")) === JSON.stringify(["a.com", "b.com", "c.com"]),
    `normalização inesperada: ${JSON.stringify(resolveTrustedDomains(" @A.com , b.com,,C.com "))}`);
});

Deno.test("pd23: aceita caixa alta, recusa subdomínio, dois @ e sem parte local", () => {
  const dominios = resolveTrustedDomains(undefined);
  assert(isTrustedRecipient("User@PromoBrindes.com.BR", dominios), "deve aceitar domínio em caixa alta");
  assert(isTrustedRecipient("@promobrindes.com.br", dominios) === false, "sem parte local deve recusar");
  assert(isTrustedRecipient("a@b@promobrindes.com.br", dominios) === false, "dois @ deve recusar");
  assert(isTrustedRecipient("a@sub.promobrindes.com.br", dominios) === false, "subdomínio não é o mesmo domínio");
  assert(isTrustedRecipient("a@gmail.com", dominios) === false, "domínio externo deve recusar");
  assert(isTrustedRecipient(42, dominios) === false, "valor não-string deve recusar");
});

// ──────────────────────────────────────────────────────────────────────────────────
// DASH-083 (P0) — o dashboard grava em `scheduled_report_configs`, mas a Edge
// só lia a tabela legada `scheduled_reports`, e nenhum cron agendava o envio.
// Aceite: `configId` resolve na tabela nova e mapeia o tipo do widget para o
// tipo da Edge (performance→agent_performance, full→dashboard_summary, …);
// tipo desconhecido → falha fechada 404 (nunca e-mail vazio como sucesso);
// `custom` não avança `next_send_at` (fica null p/ o cron re-elegê-lo);
// `biweekly` avança +14 dias; sem id / com ambos 422 via schema; legado
// `reportId` segue idêntico ao comportamento anterior (sem regressão).
// ──────────────────────────────────────────────────────────────────────────────────

function configWith(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: crypto.randomUUID(),
    name: "Relatório de teste",
    report_type: "performance",
    frequency: "weekly",
    recipients: ["a@promobrindes.com.br"],
    is_active: true,
    next_send_at: null,
    created_by: "perfil-dono",
    ...overrides,
  };
}

Deno.test("dash083: body sem configId nem reportId → 422 (exatamente um obrigatório)", async () => {
  const mock = serviceMock();
  const res = await handleScheduledReport(
    makePost({ headers: CRON_HEADERS, body: {} }),
    { supabase: mock.supabase, cronSecret: "segredo" },
  );
  assert(res.status === 422, `esperado 422, recebido ${res.status}`);
  assert(mock.fromCalls.length === 0, "nenhum lookup deve acontecer com corpo inválido");
});

Deno.test("dash083: configId com reportId juntos → 422 (exatamente um)", async () => {
  const mock = serviceMock();
  const res = await handleScheduledReport(
    makePost({ headers: CRON_HEADERS, body: { configId: crypto.randomUUID(), reportId: crypto.randomUUID() } }),
    { supabase: mock.supabase, cronSecret: "segredo" },
  );
  assert(res.status === 422, `esperado 422, recebido ${res.status}`);
});

Deno.test("dash083: configId inexistente → 404 e nada é enviado nem agendado", async () => {
  const mock = serviceMock({ configError: { message: "not found" } });
  const resend = withResendStub([200]);
  try {
    const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
    assert(res.status === 404, `esperado 404, recebido ${res.status}`);
    assert(resend.calls.length === 0, "nada deve ser enviado sem config");
    assert(mock.updates.length === 0, "ciclo não pode avançar sem config");
  } finally {
    resend.restore();
  }
});

Deno.test("dash083: config performance → lê na tabela nova e mapeia para agent_performance", async () => {
  const mock = serviceMock({ config: configWith({ report_type: "performance", frequency: "daily" }) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status === 200, `esperado 200, recebido ${res.status}: ${JSON.stringify(body)}`);
      assert(mock.fromCalls[0] === "scheduled_report_configs", `lookup deve ser na tabela de configs: ${JSON.stringify(mock.fromCalls)}`);
      assert(body.reportData && body.reportData.title === "Performance de Agentes",
        `reportData deve vir do mapeamento: ${JSON.stringify(body.reportData)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("dash083: config full → dashboard_summary e avança next_send_at (daily +1d)", async () => {
  const mock = serviceMock({ config: configWith({ report_type: "full", frequency: "daily" }) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status === 200, `esperado 200, recebido ${res.status}: ${JSON.stringify(body)}`);
      assert(body.reportData && body.reportData.title === "Resumo do Dashboard",
        `reportData inesperado: ${JSON.stringify(body.reportData)}`);
      assert(mock.updates.length === 1, "ciclo deve avançar");
      assert(mock.updates[0].table === "scheduled_report_configs", `UPDATE deve ser na tabela de configs: ${mock.updates[0].table}`);
      assert(typeof mock.updates[0].payload.next_send_at === "string", `next_send_at deve avançar: ${JSON.stringify(mock.updates[0].payload)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("dash083: config biweekly avança +14 dias (08:00)", async () => {
  const mock = serviceMock({ config: configWith({ report_type: "full", frequency: "biweekly" }) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 200, `esperado 200, recebido ${res.status}`);
      assert(mock.updates.length === 1, "ciclo deve avançar em biweekly");
      const next = mock.updates[0].payload.next_send_at as string;
      const diffDays = (new Date(next).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
      // "agora + 14d" com hora fixada em 08:00 → envelope físico [13,333, 14,333]:
      // o mínimo é às 23:59 UTC (14 + 8/24 − 23,983/24) e o máximo logo após
      // 00:00 UTC (14 + 8/24 − 0/24). O limite antigo (>= 13.4) falhava
      // deterministicamente para runs entre ~22h24 e 00h00 UTC.
      assert(diffDays >= 13.3 && diffDays <= 14.6, `biweekly deve avançar ~14 dias, veio ${diffDays}`);
      // DASH-082: 08:00 de Brasília = 11:00Z (antes era 08:00 no fuso do runtime = 05:00 de Brasília).
      assert(new Date(next).getUTCHours() === 11, `biweekly deve cair às 08:00 de Brasília (11Z), veio ${new Date(next).toISOString()}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("dash083: config custom → envia e deixa next_send_at null (nunca avança)", async () => {
  const mock = serviceMock({ config: configWith({ report_type: "full", frequency: "custom" }) });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 200, `esperado 200, recebido ${res.status}`);
      assert(mock.updates.length === 1, "transação deve gravar o last_sent_at de custom");
      assert(mock.updates[0].payload.last_sent_at && typeof mock.updates[0].payload.last_sent_at === "string",
        "custom deve registrar last_sent_at");
      assert(mock.updates[0].payload.next_send_at === null,
        `custom nunca avança next_send_at: ${JSON.stringify(mock.updates[0].payload.next_send_at)}`);
    });
  } finally {
    resend.restore();
  }
});

Deno.test("dash083: config com report_type desconhecido → 404 sem envio nem avanço", async () => {
  const mock = serviceMock({ config: configWith({ report_type: "algum-tipo-novo" }) });
  const resend = withResendStub([200]);
  try {
    const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
    assert(res.status === 404, `esperado 404 (falha fechada), recebido ${res.status}`);
    assert(resend.calls.length === 0, "nada deve ser enviado com tipo desconhecido");
    assert(scheduling(mock).length === 0, "o ciclo não pode avançar com tipo desconhecido");
  } finally {
    resend.restore();
  }
});

Deno.test("dash083: cron sem header faz 401 e nunca consulta o vault (sem regressão)", async () => {
  const mock = serviceMock();
  const res = await handleScheduledReport(makePost(), { supabase: mock.supabase, cronSecret: "segredo" });
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  assert(mock.rpcCalls.length === 0, "sem x-cron-secret não há consulta ao vault");
  assert(mock.fromCalls.length === 0, "sem autorização não há lookup");
});

Deno.test("dash083: vault consultado só com header de cron presente e sem CRON_SECRET no env", async () => {
  const mock = serviceMock({ configError: { message: "not found" } });
  await withCronSecretEnv(null, async () => {
    const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase });
    assert(res.status === 404, "auth ok (via vault) deve alcançar o lookup e achar a config ausente");
    assert(mock.rpcCalls.includes("get_scheduled_report_cron_secret"), "com header e sem env o vault deve ser consultado");
  });
});

Deno.test("dash083: CRON_SECRET do env não bate, mas segredo dedicado do Vault bate → autoriza (sem 401 permanente)", async () => {
  const mock = serviceMock({ configError: { message: "not found" } });
  await withCronSecretEnv("valor-de-outra-edge", async () => {
    const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase });
    assert(res.status === 404, `esperado 404 (auth ok via vault), recebido ${res.status}`);
    assert(mock.rpcCalls.includes("get_scheduled_report_cron_secret"),
      "CRON_SECRET do env não bateu com o header, então o vault precisa ser consultado");
  });
});

// ──────────────────────────────────────────────────────────────────────────────────
// DASH-084 — execução idempotente por ocorrência.
//
// Antes da correção o handler só avançava `last_sent_at`/`next_send_at` DEPOIS
// de enviar: duas chamadas simultâneas (cron sobreposto, retry do gateway ou
// "Enviar agora" junto do cron) mandavam o mesmo e-mail duas vezes. Aceite: a
// configuração do dashboard é reivindicada ANTES do envio; quando o claim diz
// que o ciclo já foi enviado/está em curso, nada é enviado e a resposta marca
// `deduplicated`. A tabela legada `scheduled_reports` não muda de comportamento.
// ──────────────────────────────────────────────────────────────────────────────────

const fullConfig = (frequency: string) => ({
  id: "cfg-1",
  name: "Resumo",
  report_type: "full",
  frequency,
  recipients: ["ti@promobrindes.com.br"],
  is_active: true,
  last_sent_at: null,
  next_send_at: null,
  created_by: "perfil-dono",
});

Deno.test("dash084: config reivindicada → claim antes do envio e last_occurrence_key gravada", async () => {
  const mock = serviceMock({ config: fullConfig("daily") });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 200, `esperado 200, recebido ${res.status}`);
      const body = await res.json();
      assert(body.status === "sent", `esperado sent: ${JSON.stringify(body)}`);
      assert(resend.calls.length === 1, `1 envio esperado, recebido ${resend.calls.length}`);
    });
  } finally {
    resend.restore();
  }
  assert(mock.rpcCalls.includes("claim_scheduled_report"), "o claim deve ser chamado antes do envio");
  const update = mock.updates.find((u) => u.table === "scheduled_report_configs");
  assert(update, "a config precisa ser atualizada");
  assert(typeof update.payload.last_occurrence_key === "string" && update.payload.last_occurrence_key.startsWith("daily:"),
    `last_occurrence_key esperado (daily:...), recebido ${JSON.stringify(update.payload.last_occurrence_key)}`);
  assert(update.payload.claimed_until === null, "o lease deve ser liberado ao concluir");
});

Deno.test("dash084: ciclo já enviado → deduplicated, zero envio e zero avanço", async () => {
  const mock = serviceMock({ config: fullConfig("daily"), claim: { claimed: false, reason: "already_sent" } });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 200, `esperado 200 (ciclo protegido), recebido ${res.status}`);
      const body = await res.json();
      assert(body.deduplicated === true, `deduplicated esperado: ${JSON.stringify(body)}`);
      assert(body.reason === "already_sent", `reason esperado already_sent: ${JSON.stringify(body)}`);
      assert(body.last_sent_advanced === false, "nada foi enviado, então nada avança");
      assert(resend.calls.length === 0, `nenhum envio esperado, recebido ${resend.calls.length}`);
    });
  } finally {
    resend.restore();
  }
  assert(mock.updates.length === 0, `nenhum UPDATE esperado: ${JSON.stringify(mock.updates)}`);
});

Deno.test("dash084: execução em curso (lease válido) → deduplicated e zero envio", async () => {
  const mock = serviceMock({ config: fullConfig("weekly"), claim: { claimed: false, reason: "in_progress" } });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(body.deduplicated === true && body.reason === "in_progress",
        `esperado in_progress: ${JSON.stringify(body)}`);
      assert(resend.calls.length === 0, "nada pode sair enquanto outra execução tem o lease");
    });
  } finally {
    resend.restore();
  }
});

Deno.test("dash084: config inativa → 409 sem envio (ciclo encerrado, não erro do provedor)", async () => {
  const mock = serviceMock({ config: fullConfig("daily"), claim: { claimed: false, reason: "inactive" } });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 409, `esperado 409, recebido ${res.status}`);
      const body = await res.json();
      assert(body.success === false && body.deduplicated === true, `esperado deduplicated: ${JSON.stringify(body)}`);
      assert(resend.calls.length === 0, "config inativa não envia");
    });
  } finally {
    resend.restore();
  }
});

Deno.test("dash084: erro no claim → 500 fail closed, zero envio", async () => {
  const mock = serviceMock({ config: fullConfig("daily"), claimError: { message: "boom" } });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 500, `esperado 500, recebido ${res.status}`);
      assert(resend.calls.length === 0, "sem claim confirmado não se envia");
    });
  } finally {
    resend.restore();
  }
});

Deno.test("dash084: tabela legada scheduled_reports não usa claim (sem regressão)", async () => {
  const mock = serviceMock({
    report: { id: crypto.randomUUID(), report_type: "dashboard_summary", recipients: [], frequency: "daily" },
  });
  const res = await handleScheduledReport(
    makePost({ headers: CRON_HEADERS, body: { reportId: crypto.randomUUID() } }),
    { supabase: mock.supabase, cronSecret: "segredo" },
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(!mock.rpcCalls.includes("claim_scheduled_report"), "o legado não passa pelo claim");
});

Deno.test("dash084: chave de ocorrência por frequência", () => {
  const at = new Date("2026-11-29T12:00:00Z");
  assert(occurrenceKeyFor("daily", at) === "daily:2026-11-29", occurrenceKeyFor("daily", at));
  assert(occurrenceKeyFor("weekly", at) === "weekly:2026-S48", occurrenceKeyFor("weekly", at));
  assert(occurrenceKeyFor("biweekly", at) === "biweekly:2026-S48", occurrenceKeyFor("biweekly", at));
  assert(occurrenceKeyFor("monthly", at) === "monthly:2026-11", occurrenceKeyFor("monthly", at));
  // Virada de ano: 2027-01-01 é sexta da semana ISO 53 de 2026.
  assert(occurrenceKeyFor("weekly", new Date("2027-01-01T12:00:00Z")) === "weekly:2027-S53",
    occurrenceKeyFor("weekly", new Date("2027-01-01T12:00:00Z")));
  // custom é sob demanda: a chave muda a cada hora (nunca bloqueia o botão).
  const customA = occurrenceKeyFor("custom", new Date("2026-11-29T12:00:00Z"));
  const customB = occurrenceKeyFor("custom", new Date("2026-11-29T13:00:00Z"));
  assert(customA !== customB, "custom não pode colidir entre horas");
});

// ──────────────────────────────────────────────────────────────────────────────────
// DASH-085 (P1) — o cron enviava a config sem revalidar o DONO. Quem criou pode
// ter sido rebaixado; o envio seguia em nome dele. Aceite: dono ainda admin/
// supervisor envia; sem dono, perfil ausente, erro ou sem papel → 403
// `forbidden` sem claim, sem consulta de dados e sem Resend; no cron o ciclo é
// pulado (só `next_send_at`) para não travar o LIMIT do tick.
// ──────────────────────────────────────────────────────────────────────────────────

const DATA_TABLES = ["messages", "contacts", "agent_stats", "conversation_analyses", "conversation_sla"];

async function runOwnerDenied(
  mock: ReturnType<typeof serviceMock>,
  req: Request = cronConfigPost(),
  deps: Record<string, unknown> = { cronSecret: "segredo" },
) {
  const resend = withResendStub([200]);
  try {
    return await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(req, { supabase: mock.supabase, ...deps });
      const body = await res.json();
      assert(res.status === 403, `esperado 403, recebido ${res.status}: ${JSON.stringify(body)}`);
      assert(body.status === "forbidden" && body.success === false, `esperado forbidden: ${JSON.stringify(body)}`);
      assert(body.last_sent_advanced === false, "nada foi enviado");
      assert(!("reportData" in body), "negado não recebe reportData");
      assert(resend.calls.length === 0, `nenhum envio esperado, recebido ${resend.calls.length}`);
      assert(!mock.rpcCalls.includes("claim_scheduled_report"), "sem permissão não reivindica o ciclo");
      const touched = mock.fromCalls.filter((t) => DATA_TABLES.includes(t));
      assert(touched.length === 0, `nenhum dado do sistema pode ser lido: ${JSON.stringify(touched)}`);
      return body;
    });
  } finally {
    resend.restore();
  }
}

Deno.test("dash085: cron com dono ainda admin → revalida o dono e envia", async () => {
  const mock = serviceMock({ config: fullConfig("daily"), ownerRoles: ["supervisor"] });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      const body = await res.json();
      assert(res.status === 200 && body.status === "sent", `esperado sent: ${res.status} ${JSON.stringify(body)}`);
      assert(resend.calls.length === 1, `1 envio esperado, recebido ${resend.calls.length}`);
      const outcomes = deliveryOutcome(mock);
      assert(outcomes.length === 1 && outcomes[0].payload.last_delivery_status === "sent",
        `DASH-085: o sucesso deve aparecer na lista: ${JSON.stringify(mock.updates)}`);
      assert(outcomes[0].payload.last_delivery_error === null,
        "DASH-085: envio completo não tem motivo de falha");
    });
  } finally {
    resend.restore();
  }
  assert(mock.fromCalls.includes("profiles") && mock.fromCalls.includes("user_roles"),
    `o dono deve ser conferido: ${JSON.stringify(mock.fromCalls)}`);
  assert(mock.rpcCalls.includes("claim_scheduled_report"), "dono válido segue para o claim");
});

Deno.test("dash085: dono rebaixado (sem papel) → 403 e o cron pula o ciclo sem marcar envio", async () => {
  const mock = serviceMock({ config: fullConfig("daily"), ownerRoles: [] });
  await runOwnerDenied(mock);
  assert(scheduling(mock).length === 1, `um único UPDATE (pular ciclo) esperado: ${JSON.stringify(mock.updates)}`);
  const payload = scheduling(mock)[0].payload;
  assert(typeof payload.next_send_at === "string", `next_send_at deve avançar: ${JSON.stringify(payload)}`);
  const outcomes = deliveryOutcome(mock);
  assert(outcomes.length === 1 && outcomes[0].payload.last_delivery_status === "forbidden",
    `DASH-085: a recusa deve aparecer na lista: ${JSON.stringify(mock.updates)}`);
  assert(typeof outcomes[0].payload.last_delivery_error === "string",
    "DASH-085: a recusa precisa dizer o motivo");
  assert(!("last_sent_at" in payload), "last_sent_at não pode ser gravado sem envio");
  assert(!("last_occurrence_key" in payload), "a ocorrência não pode ser marcada sem envio");
});

Deno.test("dash085: created_by nulo → 403 sem consultar perfil", async () => {
  const mock = serviceMock({ config: { ...fullConfig("weekly"), created_by: null } });
  await runOwnerDenied(mock);
  assert(!mock.fromCalls.includes("profiles"), "sem dono não há perfil a consultar");
});

Deno.test("dash085: perfil do dono inexistente → 403", async () => {
  const mock = serviceMock({ config: fullConfig("daily"), ownerUserId: null });
  await runOwnerDenied(mock);
  assert(!mock.fromCalls.includes("user_roles"), "sem perfil não consulta papel");
});

Deno.test("dash085: erro ao ler o perfil ou o papel → 403 (falha fechada)", async () => {
  await runOwnerDenied(serviceMock({ config: fullConfig("daily"), ownerProfileError: { message: "boom" } }));
  await runOwnerDenied(serviceMock({ config: fullConfig("daily"), ownerRolesError: { message: "boom" } }));
});

Deno.test("dash085: 'Enviar agora' de admin com dono rebaixado → 403 e NÃO mexe no agendamento", async () => {
  const mock = serviceMock({ config: fullConfig("daily"), ownerRoles: [] });
  const req = makePost({ headers: { Authorization: "Bearer jwt-admin" }, body: { configId: crypto.randomUUID() } });
  await runOwnerDenied(mock, req, { authClient: authClientMock({ user: { id: "user-admin" }, privileged: true }) });
  assert(scheduling(mock).length === 0, `manual não pula ciclo: ${JSON.stringify(mock.updates)}`);
});

Deno.test("dash085: cron com config custom negada → 403 sem gravar next_send_at", async () => {
  const mock = serviceMock({ config: fullConfig("custom"), ownerRoles: [] });
  await runOwnerDenied(mock);
  assert(scheduling(mock).length === 0, `custom é sob demanda, nada a pular: ${JSON.stringify(mock.updates)}`);
});

Deno.test("dash085: tabela legada scheduled_reports não revalida dono (sem regressão)", async () => {
  const mock = serviceMock({
    report: { id: crypto.randomUUID(), report_type: "dashboard_summary", recipients: [], frequency: "daily" },
    ownerRoles: [],
  });
  const res = await handleScheduledReport(
    makePost({ headers: CRON_HEADERS, body: { reportId: crypto.randomUUID() } }),
    { supabase: mock.supabase, cronSecret: "segredo" },
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(!mock.fromCalls.includes("profiles"), "o legado não consulta o dono");
});

// DASH-082 — calendário real: 08:00 de Brasília (11:00Z), dias contados no calendário de SP.
// Os mesmos casos estão em src/lib/__tests__/scheduledReportSchedule.test.ts (cópia do front).
Deno.test("dash082: daily às 23:30 de SP (02:30Z do dia seguinte) vai para o dia seguinte de SP às 11:00Z", () => {
  const next = nextScheduledSend("daily", new Date("2026-03-11T02:30:00Z")); // 10/03 23:30 SP
  assert(next === "2026-03-11T11:00:00.000Z", String(next));
});

Deno.test("dash082: weekly num domingo 22h de SP (segunda em UTC) cai na segunda seguinte de SP, não 7 dias depois", () => {
  const next = nextScheduledSend("weekly", new Date("2026-03-16T01:00:00Z")); // dom 15/03 22:00 SP
  assert(next === "2026-03-16T11:00:00.000Z", String(next));
});

Deno.test("dash082: weekly agendado numa segunda vai para a segunda seguinte", () => {
  const next = nextScheduledSend("weekly", new Date("2026-03-16T12:00:00Z")); // seg 16/03 09:00 SP
  assert(next === "2026-03-23T11:00:00.000Z", String(next));
});

Deno.test("dash082: biweekly +14 dias de SP às 11:00Z", () => {
  const next = nextScheduledSend("biweekly", new Date("2026-03-11T02:30:00Z")); // 10/03 SP
  assert(next === "2026-03-24T11:00:00.000Z", String(next));
});

Deno.test("dash082: monthly às 22h de SP do último dia → dia 1 do mês seguinte de SP às 11:00Z", () => {
  const next = nextScheduledSend("monthly", new Date("2026-04-01T01:00:00Z")); // 31/03 22:00 SP
  assert(next === "2026-04-01T11:00:00.000Z", String(next));
  const dez = nextScheduledSend("monthly", new Date("2026-12-15T15:00:00Z"));
  assert(dez === "2027-01-01T11:00:00.000Z", String(dez));
});

Deno.test("dash082: custom → null; frequência desconhecida → o instante atual", () => {
  const agora = new Date("2026-03-10T15:00:00Z");
  assert(nextScheduledSend("custom", agora) === null, "custom é sob demanda");
  assert(nextScheduledSend("a_cada_minuto", agora) === agora.toISOString(), "desconhecida fica no instante atual");
});

// ──────────────────────────────────────────────────────────────────────────────────
// IA-068 — a satisfação do relatório de conversas é a ESTIMADA pela IA
// (conversation_analyses.customer_satisfaction), não CSAT respondido: o rótulo diz
// isso e a média só usa notas que existem (ausência não vira 3).
// ──────────────────────────────────────────────────────────────────────────────────

function analyticsReport(recipients: string[] = []) {
  return { id: crypto.randomUUID(), report_type: "conversation_analytics", recipients, frequency: "daily" };
}

Deno.test("ia068: nota ausente não entra na média da satisfação estimada (antes virava 3)", async () => {
  const mock = serviceMock({
    report: analyticsReport(),
    analysesRows: [{ customer_satisfaction: 5 }, { customer_satisfaction: null }, { customer_satisfaction: 4 }],
  });
  // DASH-086: o total de análises vem da série de sentimento (RPC).
  const rpc = rpcClientMock({
    sentiment_trend: [{ dia: "2026-03-10", total: 3, positivos: 2, neutros: 0, negativos: 1, media: 0.6, indice: 0.33 }],
  });
  const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo", rpcClient: rpc.client });
  const body = await res.json();
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(body.reportData.avgSatisfaction === "4.5", `média deve ser 4.5 (não 4.0): ${JSON.stringify(body.reportData)}`);
  assert(body.reportData.totalAnalyses === 3, `análises deve ser 3: ${JSON.stringify(body.reportData)}`);
});

Deno.test("ia068: nenhuma nota estimada → 'N/A' (nunca 3.0)", async () => {
  const mock = serviceMock({
    report: analyticsReport(),
    analysesRows: [{ customer_satisfaction: null }, {}],
  });
  const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
  const body = await res.json();
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(body.reportData.avgSatisfaction === "N/A", `sem nota deve ser N/A: ${JSON.stringify(body.reportData)}`);
});

Deno.test("ia023: nota de sentimento ausente não entra na média (antes virava 50)", async () => {
  const mock = serviceMock({
    report: analyticsReport(),
    slaRows: [{ sentiment_score: 80 }, { sentiment_score: null }, { sentiment_score: 70 }],
  });
  const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
  const body = await res.json();
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(body.reportData.avgSentiment === 75, `média deve ser 75 (não 67): ${JSON.stringify(body.reportData)}`);
  assert(body.reportData.totalAnalyses === 3, `análises deve ser 3: ${JSON.stringify(body.reportData)}`);
});

Deno.test("ia023: nenhuma nota de sentimento → 'N/A' (nunca 50 nem 0)", async () => {
  const mock = serviceMock({
    report: analyticsReport(),
    slaRows: [{ sentiment_score: null }, {}],
  });
  const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
  const body = await res.json();
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(body.reportData.avgSentiment === "N/A", `sem nota deve ser N/A: ${JSON.stringify(body.reportData)}`);
});

Deno.test("ia068: e-mail rotula a satisfação como estimada pela IA", async () => {
  const mock = serviceMock({
    report: analyticsReport(["a@promobrindes.com.br"]),
    analysesRows: [{ customer_satisfaction: 4 }],
  });
  const resend = withResendStub([200]);
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 200, `esperado 200, recebido ${res.status}`);
    });
    assert(resend.htmls.length === 1, `um e-mail esperado: ${resend.htmls.length}`);
    assert(resend.htmls[0].includes("Satisfação Estimada (IA)"), "rótulo de estimativa ausente no e-mail");
    assert(!resend.htmls[0].includes("Satisfação Média<"), "rótulo antigo sem marca de estimativa no e-mail");
  } finally {
    resend.restore();
  }
});

// ── DASH-084 (parte 2) — desfecho por tentativa e backoff ────────────────────

function attemptCalls(mock: { rpcCalls: string[] }) {
  return mock.rpcCalls.filter((name) => name === "record_scheduled_report_attempt");
}

Deno.test("dash084b: envio confirmado → tentativa 'sent' registrada e sem backoff", async () => {
  const mock = serviceMock({ config: fullConfig("daily") });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 200, `esperado 200, recebido ${res.status}`);
    });
  } finally {
    resend.restore();
  }
  assert(attemptCalls(mock).length === 1, `1 registro de tentativa esperado: ${JSON.stringify(mock.rpcCalls)}`);
  assert(!mock.rpcCalls.includes("backoff_scheduled_report"), "envio que saiu não recua o agendamento");
  assert(!mock.rpcCalls.includes("release_scheduled_report_claim"), "envio que saiu não devolve o ciclo");
  // Assinatura viva: p_total existe, p_rejected não (PGRST202 derrubaria o registro).
  const sent = mock.rpcArgs.find((c) => c.name === "record_scheduled_report_attempt")!;
  assert(!("p_rejected" in sent.args), `p_rejected não existe na função: ${JSON.stringify(sent.args)}`);
  assert(typeof sent.args.p_total === "number", `p_total esperado: ${JSON.stringify(sent.args)}`);
});

Deno.test("dash084b: envio recusado por todos → tentativa 'failed' + backoff + 502", async () => {
  const mock = serviceMock({ config: fullConfig("daily") });
  const resend = withResendStub([500]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 502, `esperado 502, recebido ${res.status}`);
      const body = await res.json();
      assert(body.last_sent_advanced === false, "falha total não marca o ciclo como enviado");
    });
  } finally {
    resend.restore();
  }
  assert(attemptCalls(mock).length === 1, `1 registro de tentativa esperado: ${JSON.stringify(mock.rpcCalls)}`);
  assert(mock.rpcCalls.includes("backoff_scheduled_report"), "falha precisa recuar o próximo envio");
  assert(!mock.rpcCalls.includes("release_scheduled_report_claim"), "falha mantém o lease: devolvê-lo causava tempestade a cada 2 min");
  const update = mock.updates.find((u) => u.table === "scheduled_report_configs");
  assert(!update || !("last_occurrence_key" in update.payload), "falha não conclui a ocorrência");
});

Deno.test("dash084b: nenhum destinatário permitido → tentativa 'failed' e backoff", async () => {
  const config = { ...fullConfig("daily"), recipients: ["fora@exemplo.com"] };
  const mock = serviceMock({ config });
  const resend = withResendStub([200]);
  try {
    await withResendKey("re_test", async () => {
      const res = await handleScheduledReport(cronConfigPost(), { supabase: mock.supabase, cronSecret: "segredo" });
      assert(res.status === 422, `esperado 422, recebido ${res.status}`);
    });
  } finally {
    resend.restore();
  }
  assert(attemptCalls(mock).length === 1, `1 registro de tentativa esperado: ${JSON.stringify(mock.rpcCalls)}`);
  assert(mock.rpcCalls.includes("backoff_scheduled_report"), "falha precisa recuar o próximo envio");
  assert(!mock.rpcCalls.includes("release_scheduled_report_claim"), "falha mantém o lease: devolvê-lo causava tempestade a cada 2 min");
});

Deno.test("dash084b: tabela legada envia e NÃO registra tentativa (sem colunas novas)", async () => {
  const mock = serviceMock({
    report: { id: "rel-1", report_type: "dashboard_summary", recipients: [], frequency: "daily" },
  });
  const res = await handleScheduledReport(
    makePost({ headers: CRON_HEADERS, body: { reportId: crypto.randomUUID() } }),
    { supabase: mock.supabase, cronSecret: "segredo" },
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(attemptCalls(mock).length === 0, "sem ocorrência não há tentativa a registrar");
  assert(!mock.rpcCalls.includes("backoff_scheduled_report"), "legado não tem backoff");
  assert(!mock.rpcCalls.includes("release_scheduled_report_claim"), "legado não tem ciclo a devolver");
});
function rpcClientMock(answers: Record<string, unknown | { error: string }> = {}) {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const client = {
    rpc: (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      const answer = answers[name];
      if (answer && typeof answer === "object" && "error" in (answer as Record<string, unknown>)) {
        return Promise.resolve({ data: null, error: { message: String((answer as { error: string }).error) } });
      }
      return Promise.resolve({ data: answer ?? null, error: null });
    },
  };
  return { client, calls };
}


Deno.test("dash086: janela segue a frequência (diário = 1 dia, semanal = 7, mensal = 1 mês)", () => {
  const now = new Date("2026-03-10T15:00:00Z");
  assert(reportWindow("daily", now).days === 1, "diário = 1 dia");
  assert(reportWindow("weekly", now).days === 7, "semanal = 7 dias");
  assert(reportWindow("biweekly", now).days === 14, "quinzenal = 14 dias");
  assert(reportWindow("monthly", now).days >= 28 && reportWindow("monthly", now).days <= 31, "mensal = 1 mês");
  assert(reportWindow("a_cada_minuto", now).days === 7, "desconhecida mantém 7 dias");
});

Deno.test("dash086: resumo usa dashboard_kpi/dashboard_contact_counts na janela da frequência", async () => {
  const rpc = rpcClientMock({
    dashboard_kpi: { resolvedToday: 12, resolvedYesterday: 9, avgResponseToday: 45, slaBreachedToday: 2, answeredTodayCount: 30, answeredYesterdayCount: 25 },
    dashboard_contact_counts: { total: 300, open: 40, pending: 7 },
  });
  const mock = serviceMock({ config: configWith({ report_type: "full", frequency: "daily" }) });
  const resend = withResendStub([200]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any = {};
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), {
        supabase: mock.supabase, cronSecret: "segredo", rpcClient: rpc.client,
      });
      body = await res.json();
      assert(res.status === 200, `esperado 200, recebido ${res.status}: ${JSON.stringify(body)}`);
    });
  } finally {
    resend.restore();
  }
  assert(body.reportData.newContacts === 12, `resolvidas deve vir da RPC: ${JSON.stringify(body.reportData)}`);
  assert(body.reportData.waitingInQueue === 7, `fila deve vir da RPC: ${JSON.stringify(body.reportData)}`);
  assert(!("totalMessages" in body.reportData), "não deve mais contar mensagens por conta própria");
  const names = rpc.calls.map((c) => c.name);
  assert(names.includes("dashboard_kpi") && names.includes("dashboard_contact_counts"),
    `RPCs do dashboard esperadas: ${JSON.stringify(names)}`);
  const kpiArgs = rpc.calls.find((c) => c.name === "dashboard_kpi")!.args;
  const lenDays = (new Date(String(kpiArgs.p_until)).getTime() - new Date(String(kpiArgs.p_from)).getTime()) / 86_400_000;
  assert(Math.round(lenDays) === 1, `janela do diário deve ter 1 dia: ${String(kpiArgs.p_from)} → ${String(kpiArgs.p_until)}`);
});

Deno.test("dash086: RPC com erro não vira número — a seção fica 'N/A'", async () => {
  const rpc = rpcClientMock({
    dashboard_kpi: { error: "boom" },
    dashboard_contact_counts: { error: "boom" },
  });
  const mock = serviceMock({ config: configWith({ report_type: "full", frequency: "weekly" }) });
  const resend = withResendStub([200]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any = {};
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), {
        supabase: mock.supabase, cronSecret: "segredo", rpcClient: rpc.client,
      });
      body = await res.json();
    });
  } finally {
    resend.restore();
  }
  assert(body.reportData.newContacts === "N/A", `sem RPC o número é 'N/A': ${JSON.stringify(body.reportData)}`);
  assert(body.reportData.totalContacts === "N/A", `sem RPC o total é 'N/A': ${JSON.stringify(body.reportData)}`);
});

Deno.test("dash086: performance usa dashboard_leaderboard e respeita o período", async () => {
  const rpc = rpcClientMock({
    dashboard_leaderboard: [
      { name: "Ana", messages_handled: 42, conversations_resolved: 7, avg_response_time: 60, satisfaction: 95, level: 3, xp: 910 },
    ],
  });
  const mock = serviceMock({ config: configWith({ report_type: "performance", frequency: "daily" }) });
  const resend = withResendStub([200]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any = {};
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), {
        supabase: mock.supabase, cronSecret: "segredo", rpcClient: rpc.client,
      });
      body = await res.json();
      assert(res.status === 200, `esperado 200, recebido ${res.status}: ${JSON.stringify(body)}`);
    });
  } finally {
    resend.restore();
  }
  const agents = body.reportData.agents;
  assert(Array.isArray(agents) && agents.length === 1 && agents[0].name === "Ana", `ranking da RPC: ${JSON.stringify(agents)}`);
  const call = rpc.calls.find((c) => c.name === "dashboard_leaderboard");
  assert(call?.args.p_period === "today", `diário → período 'today': ${JSON.stringify(call?.args)}`);
});

Deno.test("dash086: conversas usam sentiment_trend (sem default 50 quando a nota não existe)", async () => {
  const rpc = rpcClientMock({
    sentiment_trend: [
      { dia: "2026-03-09", total: 4, positivos: 3, neutros: 0, negativos: 1, media: 0.7, indice: 0.5 },
      { dia: "2026-03-10", total: 2, positivos: 0, neutros: 2, negativos: 0, media: 0.1, indice: 0 },
    ],
  });
  const mock = serviceMock({ config: configWith({ report_type: "conversations", frequency: "daily" }) });
  const resend = withResendStub([200]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: any = {};
  try {
    await withResendKey("chave-de-teste", async () => {
      const res = await handleScheduledReport(cronConfigPost(), {
        supabase: mock.supabase, cronSecret: "segredo", rpcClient: rpc.client,
      });
      body = await res.json();
      assert(res.status === 200, `esperado 200, recebido ${res.status}: ${JSON.stringify(body)}`);
    });
  } finally {
    resend.restore();
  }
  assert(body.reportData.totalAnalyses === 6, `análises somadas da série: ${JSON.stringify(body.reportData)}`);
  assert(body.reportData.negativeAnalyses === 1, `negativos da série: ${JSON.stringify(body.reportData)}`);
  assert(body.reportData.sentimentIndex === 33, `índice = (3-1)/6 = 33%: ${JSON.stringify(body.reportData)}`);
  // A série do Dashboard manda na contagem/índice (DASH-086), mas a média de
  // sentimento continua vindo das análises reais (IA-023): sem nota → "N/A", nunca 50.
  assert(body.reportData.avgSentiment === "N/A", `sem nota de sentimento deve ser N/A: ${JSON.stringify(body.reportData)}`);
});
