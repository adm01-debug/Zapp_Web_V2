/**
 * Outbox durável do log essencial de IA — consumidor de produção (IA-TIMEOUT-001).
 *
 * Defeito que este consumidor fecha: `_shared/ai-usage.ts` já grava a pendência
 * durável em `public.ai_usage_outbox` quando o insert em `ai_usage_logs` falha
 * (conflito transitório, rede fora) e `reprocessarLogEssencial` já sabe drenar
 * essa fila — mas nada em produção chamava o reprocessador, então a fila só
 * crescia.
 *
 * Arquitetura (a da `dia`), lida do próprio reprocessador:
 *   - fila: tabela PÚBLICA `public.ai_usage_outbox`, chave `id` (uuid, PK);
 *   - leitura: `GET /rest/v1/ai_usage_outbox?select=id,payload,tentativas`
 *     `&processed_at=is.null&order=tentativas.asc,created_at.asc&limit=<n>`;
 *   - baixa: `PATCH /rest/v1/ai_usage_outbox?id=eq.<id>`;
 *   - `log_key` NÃO é coluna da fila: é a chave de idempotência do LOG, em
 *     `ai_usage_logs.metadata.log_key`.
 * A credencial de banco (service role) fica DENTRO do reprocessador; este
 * handler nunca monta cliente privilegiado a partir do que o chamador manda.
 *
 * Proteção — segredo dedicado no Vault (padrão Multiplix / L5), não o
 * `CRON_SECRET` compartilhado de três cópias:
 *   - só o header `x-cron-secret` autoriza, conferido em TEMPO CONSTANTE contra
 *     `vault.secrets.ai_usage_outbox_drain_cron_secret` (RPC
 *     `get_ai_usage_outbox_drain_cron_secret`, só service_role);
 *   - `anon`/JWT de usuário/`apikey`/`CRON_SECRET` NÃO autorizam;
 *   - fail-closed: segredo ausente, RPC fora ou header ausente ⇒ 401 e a fila
 *     não é lida nem tocada.
 * O teste injeta `deps.cronSecret` e não toca no Vault.
 *
 * Lote limitado: o corpo aceita `{"limite": n}`, preso a [1, 500], padrão 50 —
 * a fila drena em pedaços, sem um run gigante reprocessando o backlog inteiro.
 * `limite` passa por `AiUsageOutboxDrainSchema` (zod): tipo errado devolve o 422
 * canônico `{error:{code,message,fields}}` em vez de virar 50 em silêncio. Corpo
 * ausente ou ilegível continua caindo no padrão — o cron tem de drenar assim
 * mesmo. O clamp [1, 500] é aplicado depois do parse, não pelo schema.
 *
 * Erro do reprocessamento sai como 500 SEM texto interno: o detalhe (que pode
 * trazer URL/erro de banco) vai só para o log do servidor.
 */
import {
  reprocessarLogEssencial,
  type ResultadoReprocessamentoLogEssencial,
} from "../_shared/ai-usage.ts";
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";
import { errorResponse, handleCors, internalErrorResponse, jsonResponse } from "../_shared/validation.ts";
import { AiUsageOutboxDrainSchema, parseBody, validationErrorResponse } from "../_shared/schemas.ts";

/** Tamanho do lote quando a requisição não pede outro. */
export const LIMITE_PADRAO = 50;
/** Teto do lote: um run nunca reprocessa o backlog inteiro. */
export const LIMITE_MAXIMO = 500;

export interface AiUsageOutboxDrainDeps {
  /** Reprocessador. O teste troca por um espião; produção usa o real. */
  reprocessar?: (limite: number) => Promise<ResultadoReprocessamentoLogEssencial>;
  /**
   * Segredo já resolvido. O teste injeta; produção lê o Vault.
   * String vazia força o fail-closed sem consultar o Vault.
   */
  cronSecret?: string;
}

/**
 * Lê o segredo dedicado. Qualquer falha (env ausente, RPC inexistente, rede)
 * devolve "" — o handler trata como não autorizado e não toca na fila.
 */
async function lerSegredoDoVault(): Promise<string> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return "";
  try {
    const resp = await fetch(
      `${url.replace(/\/+$/, "")}/rest/v1/rpc/get_ai_usage_outbox_drain_cron_secret`,
      {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );
    if (!resp.ok) return "";
    const data: unknown = await resp.json();
    return typeof data === "string" ? data : "";
  } catch {
    return "";
  }
}

/** `limite` → inteiro em [1, 500]; qualquer coisa ilegível vira o padrão. */
export function normalizarLimite(bruto: unknown): number {
  const numero = typeof bruto === "number" ? bruto : Number(bruto);
  if (!Number.isFinite(numero)) return LIMITE_PADRAO;
  return Math.max(1, Math.min(LIMITE_MAXIMO, Math.floor(numero)));
}

/**
 * Corpo → lote, ou o 422 canônico. Corpo ausente/ilegível NÃO falha (o cron tem
 * de drenar mesmo assim); corpo JSON presente é validado pelo schema, então
 * `limite` com tipo errado vira 422 em vez de virar 50 em silêncio.
 */
async function limiteDaRequisicao(
  req: Request,
): Promise<{ ok: true; limite: number } | { ok: false; resposta: Response }> {
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    // Sem corpo JSON (ou corpo ilegível): usa o padrão — nunca falha por isso.
    return { ok: true, limite: LIMITE_PADRAO };
  }
  const validado = parseBody(AiUsageOutboxDrainSchema, corpo);
  if (!validado.success) {
    return { ok: false, resposta: validationErrorResponse(validado, req) };
  }
  const bruto = validado.data.limite;
  return { ok: true, limite: bruto === undefined ? LIMITE_PADRAO : normalizarLimite(bruto) };
}

export async function handleAiUsageOutboxDrain(
  req: Request,
  deps: AiUsageOutboxDrainDeps = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  // ── Autorização primeiro: sem credencial de cron não se toca na fila ──
  const cronSecret = deps.cronSecret !== undefined
    ? deps.cronSecret
    : await lerSegredoDoVault();
  const headerDoCron = req.headers.get("x-cron-secret");
  // Fail-closed: segredo do ambiente vazio não autoriza nada.
  const autorizado = cronSecret !== "" && headerDoCron !== null &&
    timingSafeStringEqual(headerDoCron, cronSecret);
  if (!autorizado) {
    return errorResponse("Unauthorized", 401, req);
  }

  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405, req);
  }

  const lote = await limiteDaRequisicao(req);
  if (!lote.ok) return lote.resposta;
  const limite = lote.limite;
  const reprocessar = deps.reprocessar ?? reprocessarLogEssencial;

  let resultado: ResultadoReprocessamentoLogEssencial;
  try {
    resultado = await reprocessar(limite);
  } catch (erro) {
    // Detalhe do erro só no log do servidor (internalErrorResponse loga e
    // devolve corpo genérico).
    return internalErrorResponse(erro, req);
  }

  if (resultado.falha !== null) {
    // `falha` carrega texto interno (ex.: `leitura:<msg>`); ele NÃO vai ao
    // cliente — só o log do servidor.
    return internalErrorResponse(new Error(`reprocessamento_falhou:${resultado.falha}`), req);
  }

  return jsonResponse({
    ok: true,
    lidos: resultado.lidos,
    entregues: resultado.entregues,
    pendentes: resultado.pendentes,
    esgotadas: resultado.esgotadas,
  }, 200, req);
}

if (import.meta.main) {
  Deno.serve((req) => handleAiUsageOutboxDrain(req));
}
