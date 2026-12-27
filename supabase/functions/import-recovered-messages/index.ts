// import-recovered-messages — devolve à conversa a mensagem de cliente que o Zapp nunca recebeu, a partir
// da cópia de outro canal que está em outra máquina.
//
// Quem chama é scripts/midia/vigia-diario.mjs, nunca uma tela. O segredo é só desta função: quem tem o da
// mídia não grava mensagem. Sem o segredo configurado a função fica desligada.
//
//   start   → abre a rodada: número da cópia, período e teto. O banco recusa outro número, data no futuro,
//             data anterior ao começo da cópia e teto acima do permitido
//   check   → compara uma conversa e devolve só identificadores do que falta; o texto vem como assinatura
//   message → grava a mensagem na data original, já lida, sem disparar nada (RPC import_recovered_message)
//   finish  → encerra a rodada com a conta fechada e avisa os administradores; se ninguém puder ser
//             avisado, responde erro, para a rodada falhar à vista de alguém
//   alert   → a rodada nem abriu (cópia velha, número desconectado): só avisa
//
// O anexo não passa por aqui: segue por import-archived-media, com o segredo dela.

import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, internalErrorResponse, jsonResponse, Logger, requireEnv } from "../_shared/validation.ts";
import { parseOrReject } from "../_shared/contract-kit.ts";
import { ImportRecoveredMessagesSchema } from "../_shared/request-contracts.ts";
import { conferirAssinatura, lerSegredos } from "../_shared/promo-tarefas/assinatura.ts";
import { matchConversation, type StoredItem } from "./match.ts";

const PAGE = 1_000;
const MAX_COMPARED = 10_000;
const WINDOW_MS = 30 * 60_000;
/** SQLSTATE → resposta de recusa. Fora daqui é falha do banco: 500, e quem chamou tenta de novo depois. */
const REFUSALS: Record<string, [string, number]> = {
  "22023": ["recusada", 409],
  "23514": ["recusada", 409],
  "54000": ["teto_da_rodada", 409],
  "55000": ["gatilho_sem_marca", 409],
};

export interface RecoveryRun {
  source: string;
  started_at: string;
  report: unknown;
}

export interface FinishReport {
  total: number;
  present: number;
  missing: number;
  not_checked: number;
  recovered: number;
  already: number;
  pending: number;
  problem?: string;
}

export class RecoveryRefused extends Error {
  constructor(readonly status: string, readonly code: number, message: string) {
    super(message);
  }
}

export interface RecoveryPorts {
  start(input: { source: string; source_phone: string; from: string; to: string; max_messages: number }): Promise<string>;
  loadRun(id: string): Promise<RecoveryRun | null>;
  conversationMessages(phone: string, from: string, to: string): Promise<StoredItem[]>;
  importMessage(input: {
    run_id: string; source_id: string; phone: string; name?: string | null; content: string; message_type: string;
    created_at: string; paired_ids?: string[];
  }): Promise<{ message_id: string; outcome: string }>;
  /** Encerra só se ainda estiver aberta; o que o banco contou vale mais que o relatório. */
  finish(id: string, report: FinishReport): Promise<{ closed: boolean; recovered: number }>;
  notifyAdmins(dedupeKey: string, message: string, metadata: Record<string, unknown>): Promise<number>;
}

export interface RecoveryDeps {
  secrets?: string[];
  ports?: RecoveryPorts;
  now?: Date;
}

function buildPorts(): RecoveryPorts {
  const service = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
  const call = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    const { data, error } = await service.rpc(name, args);
    if (!error) return data;
    const refusal = REFUSALS[error.code ?? ""];
    if (refusal) throw new RecoveryRefused(refusal[0], refusal[1], `${name}: ${error.code}`);
    throw new Error(`${name}: ${error.code ?? "erro"}`);
  };
  return {
    async start(input) {
      const id = await call("start_message_recovery", {
        p_source: input.source, p_source_phone: input.source_phone, p_from: input.from, p_to: input.to, p_max_messages: input.max_messages,
      });
      if (typeof id !== "string") throw new Error("start_message_recovery: sem retorno");
      return id;
    },
    async loadRun(id) {
      const { data, error } = await service.from("message_recovery_runs").select("source, started_at, report").eq("id", id).maybeSingle();
      if (error) throw new Error(`rodada: ${error.code ?? "erro"}`);
      return data as RecoveryRun | null;
    },
    async conversationMessages(phone, from, to) {
      const variants = await call("phone_variants", { p_phone: phone }) as string[];
      const { data: contacts, error: contactsError } = await service.from("contacts").select("id").in("phone", variants);
      if (contactsError) throw new Error(`contatos: ${contactsError.code ?? "erro"}`);
      if (!contacts?.length) return [];
      const found: StoredItem[] = [];
      // O servidor corta em 1.000 linhas sem avisar, e lista cortada faria mensagem presente parecer ausente.
      for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await service.from("messages").select("id, created_at, message_type, content, media_url")
          .in("contact_id", contacts.map((c) => c.id)).eq("sender", "contact")
          .gte("created_at", from).lte("created_at", to).order("created_at").order("id").range(offset, offset + PAGE - 1);
        if (error) throw new Error(`mensagens: ${error.code ?? "erro"}`);
        found.push(...((data ?? []) as StoredItem[]));
        if ((data ?? []).length < PAGE) return found;
        if (found.length >= MAX_COMPARED) throw new Error("mensagens: conversa grande demais para comparar");
      }
    },
    async importMessage(input) {
      const data = await call("import_recovered_message", {
        p_run_id: input.run_id, p_source_id: input.source_id, p_phone: input.phone, p_name: input.name ?? null,
        p_content: input.content, p_message_type: input.message_type, p_created_at: input.created_at, p_paired_ids: input.paired_ids ?? [],
      });
      const row = (Array.isArray(data) ? data[0] : data) as { message_id: string; outcome: string } | null;
      if (!row?.message_id) throw new Error("import_recovered_message: sem retorno");
      return row;
    },
    async finish(id, report) {
      const { data, error } = await service.from("message_recovery_runs").update({ report }).eq("id", id).is("report", null)
        .select("recovered").maybeSingle();
      if (error) throw new Error(`encerrar rodada: ${error.code ?? "erro"}`);
      return { closed: data !== null, recovered: Number((data as { recovered?: number } | null)?.recovered ?? 0) };
    },
    async notifyAdmins(dedupeKey, message, metadata) {
      const { data: admins, error: adminsError } = await service.from("user_roles").select("user_id").eq("role", "admin");
      if (adminsError) throw new Error(`administradores: ${adminsError.code ?? "erro"}`);
      let warned = 0;
      for (const admin of (admins ?? []) as { user_id: string }[]) {
        const { error } = await service.from("notifications").insert({
          user_id: admin.user_id, title: "Mensagens que não tinham chegado ao Zapp", type: "message_recovery",
          dedupe_key: dedupeKey, message, metadata,
        });
        // 23505: o aviso desta rodada já existe.
        if (!error || error.code === "23505") warned += 1;
        else console.error("[import-recovered-messages] aviso:", error.code ?? "erro");
      }
      return warned;
    },
  };
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Texto do aviso, sem nome, telefone nem conteúdo. null só quando tudo foi conferido e nada faltava. */
export function finishMessage(report: FinishReport): string | null {
  const parts: string[] = [];
  if (report.problem) parts.push(`A conferência de mensagens não terminou: ${report.problem}.`);
  if (report.missing > 0) {
    parts.push(`${count(report.missing, "mensagem de cliente não tinha chegado", "mensagens de cliente não tinham chegado")} ao Zapp: ` +
      `${count(report.recovered, "recuperada", "recuperadas")} na hora original, ` +
      `${count(report.already, "já havia entrado", "já haviam entrado")}, ${count(report.pending, "ainda falta", "ainda faltam")}.`);
  }
  if (report.not_checked > 0) parts.push(`${count(report.not_checked, "mensagem não pôde ser conferida", "mensagens não puderam ser conferidas")}.`);
  if (report.total === 0 && !report.problem) parts.push("A conferência de mensagens não encontrou nada para conferir.");
  return parts.length > 0 ? parts.join(" ") : null;
}

export async function handleImportRecoveredMessages(req: Request, deps: RecoveryDeps = {}): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const log = new Logger("import-recovered-messages");
  try {
    if (req.method !== "POST") return jsonResponse({ status: "metodo_recusado" }, 405, req);
    const raw = await req.text();
    const signature = await conferirAssinatura({
      segredos: deps.secrets ?? lerSegredos(Deno.env.get("MESSAGE_RECOVERY_SECRET")),
      assinatura: req.headers.get("x-webhook-signature"),
      timestamp: req.headers.get("x-timestamp"),
      corpo: raw,
      agoraMs: deps.now?.getTime(),
    });
    if (signature.ok === false) {
      const code = signature.motivo === "sem_segredo" ? 503 : 401;
      log.done(code, { reason: signature.motivo });
      return jsonResponse({ status: signature.motivo === "sem_segredo" ? "desligada" : "negado" }, code, req);
    }

    let body: unknown;
    try { body = JSON.parse(raw); } catch { body = undefined; }
    const parsed = parseOrReject(req, body, ImportRecoveredMessagesSchema);
    if (parsed.ok === false) { log.done(422); return parsed.response; }
    const input = parsed.data;
    const ports = deps.ports ?? buildPorts();
    const finish = (status: string, code = 200, extra: Record<string, unknown> = {}) => {
      log.done(code, { action: input.action, run_id: "run_id" in input ? input.run_id : extra.run_id, status });
      return jsonResponse({ status, ...extra }, code, req);
    };

    try {
      if (input.action === "start") {
        const { action: _action, ...run } = input;
        return finish("aberta", 200, { run_id: await ports.start(run) });
      }
      if (input.action === "alert") {
        const day = (deps.now ?? new Date()).toISOString().slice(0, 10);
        const warned = await ports.notifyAdmins(`message-recovery:${day}:${input.problem}`, `A conferência de mensagens não começou: ${input.problem}.`, {});
        return warned === 0 ? finish("ninguem_avisado", 500) : finish("avisado_com_problema");
      }
      const run = await ports.loadRun(input.run_id);
      if (!run) return finish("rodada_inexistente", 404);

      if (input.action === "check") {
        if (run.report) return finish("rodada_encerrada", 409);
        const times = input.items.map((item) => Date.parse(item.created_at));
        const stored = await ports.conversationMessages(
          input.phone,
          new Date(Math.min(...times) - WINDOW_MS).toISOString(),
          new Date(Math.max(...times) + WINDOW_MS).toISOString(),
        );
        return finish("comparado", 200, { ...matchConversation(input.items, stored) });
      }
      if (input.action === "message") {
        const { action: _action, ...message } = input;
        const result = await ports.importMessage(message);
        return finish(result.outcome, 200, { message_id: result.message_id });
      }

      const { action: _action, run_id: runId, ...report } = input;
      const { closed, recovered } = await ports.finish(runId, report);
      // O banco conta o que gravou. Relatório que diz outro número não é confiável: vira problema.
      const trusted = closed && recovered !== report.recovered
        ? { ...report, problem: `o relatório diz ${report.recovered} recuperadas e o banco gravou ${recovered}` }
        : report;
      const text = finishMessage(trusted);
      if (!text) return finish("nada_a_avisar");
      const warned = await ports.notifyAdmins(`message-recovery:${runId}`, text, { run_id: runId, ...trusted });
      if (warned === 0) return finish("ninguem_avisado", 500);
      return finish(trusted.problem ? "avisado_com_problema" : "avisado");
    } catch (error) {
      if (error instanceof RecoveryRefused) return finish(error.status, error.code);
      throw error;
    }
  } catch (error) {
    log.error("falha na recuperação", { error: error instanceof Error ? error.message : "erro" });
    return internalErrorResponse(error, req);
  }
}

if (import.meta.main) Deno.serve((req) => handleImportRecoveredMessages(req));
