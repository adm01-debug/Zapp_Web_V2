/**
 * talkx-link — Edge function de links rastreáveis (E90) e conversões (X022)
 *
 * GET  /talkx-link?s=<slug>&r=<recipient_id>  → registra clique, adiciona UTM e redireciona (302)
 * POST /talkx-link                            → registra conversão autenticada por HMAC-SHA256
 *
 * O worker é stateless; toda a lógica de persistência fica em RPCs seguras (SECURITY DEFINER).
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { getCorsHeaders, handleCors, getClientIP, enforceRateLimit } from "../_shared/validation.ts";
import { parseOrReject, withContractHeaders } from "../_shared/contract-kit.ts";
import { getContractVersion } from "../_shared/contracts.ts";
import { TalkxConversionV2Schema, rejectField } from "../_shared/request-contracts.ts";
import { verifyHmacSignature } from "../_shared/hmac-validation.ts";
import {
  decodeTalkxRecipientToken,
} from "../_shared/talkx-tracking-token.ts";

const CONVERT_WINDOW_MS = 5 * 60 * 1000; // x-talkx-timestamp tolera ±5 min

// Espelho EXATO do CHECK `talkx_conversions_source_check` no banco oficial
// (conferido ao vivo em 02/12/2026 com `pg_get_constraintdef`). Serve para recusar
// `source` inválido ANTES do banco, com o nome do campo e a lista aceita — antes
// disso a RPC recusava e a edge devolvia `422 {"error":"invalid_value"}`, que não
// diz qual campo está errado nem o que vale.
// Origem desta melhoria: branch `claude/fix-talkx-conversao-source-261128-2333`
// (commit 109060eaa, sem PR aberta).
const CONVERSION_SOURCES = ["whatsapp", "manual", "import", "api", "checkout", "deal"] as const;
// Sem `source`, o webhook é venda fechada informada por sistema externo: 'deal'.
// Gravar 'api' aqui dizia que a venda nasceu de uma chamada de integração, o que
// jogava toda conversão sem origem declarada no mesmo balde das automáticas.
const DEFAULT_CONVERSION_SOURCE = "deal";
const MAX_BODY_BYTES = 4096;             // corpo do POST até 4 KB

// R2-API-035: versão do esquema de assinatura. O HMAC-SHA256 (hex minúsculo)
// cobre "v1\n<timestamp_ms>\n<external_ref>\n<corpo_cru>" — o par corpo+
// assinatura capturado não vale com timestamp nem external_ref trocados.
export const SIGNATURE_VERSION = "v1";
export const LEGACY_SIGNATURE_ACCEPT_UNTIL_ENV = "TALKX_LEGACY_SIGNATURE_ACCEPT_UNTIL";
export const DEFAULT_LEGACY_SIGNATURE_ACCEPT_UNTIL = "2026-10-20T23:59:59.999-03:00";

export function buildSignaturePayload(timestamp: string, externalRef: string, rawBody: string): string {
  return [SIGNATURE_VERSION, timestamp, externalRef, rawBody].join("\n");
}

function parseLegacySignatureAcceptUntil(env: TalkxLinkDeps["env"]): { raw: string; ms: number } {
  const configured = env.get(LEGACY_SIGNATURE_ACCEPT_UNTIL_ENV)?.trim();
  const raw = configured || DEFAULT_LEGACY_SIGNATURE_ACCEPT_UNTIL;
  const ms = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
  if (!Number.isFinite(ms)) {
    console.warn(`[talkx-link] ${LEGACY_SIGNATURE_ACCEPT_UNTIL_ENV} inválido; assinatura legada desativada`);
    return { raw, ms: 0 };
  }
  return { raw, ms };
}

async function verifyTalkxConvertSignature(params: {
  rawBody: string;
  signature: string;
  secret: string;
  timestamp: string;
  externalRef: unknown;
  env: TalkxLinkDeps["env"];
}): Promise<{ scheme: "v1" | "legacy"; legacyAcceptUntil?: string } | null> {
  const externalRefForSignature = typeof params.externalRef === "string" ? params.externalRef : "";
  const v1Valid = await verifyHmacSignature(
    buildSignaturePayload(params.timestamp, externalRefForSignature, params.rawBody),
    params.signature,
    params.secret,
  );
  if (v1Valid) {
    return { scheme: "v1" };
  }

  const legacyWindow = parseLegacySignatureAcceptUntil(params.env);
  if (Date.now() > legacyWindow.ms) {
    return null;
  }
  const legacyValid = await verifyHmacSignature(params.rawBody, params.signature, params.secret);
  return legacyValid ? { scheme: "legacy", legacyAcceptUntil: legacyWindow.raw } : null;
}

interface TalkxLinkDeps {
  supabase: SupabaseClient;
  env: { get: (name: string) => string | undefined };
}

export async function handleTalkxLink(req: Request, deps: TalkxLinkDeps): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const { supabase, env } = deps;
  // Endpoint público e sem sessão: nada além do IP identifica o chamador, e
  // TALKX_LINK_IP_SALT pode não estar provisionado ainda. A service role key
  // já é um secret por-projeto presente neste isolate e nunca aparece no
  // código público, então serve como fallback seguro ao literal fixo anterior.
  const ipSalt = env.get("TALKX_LINK_IP_SALT") ?? env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "link-ip-salt";

  const url = new URL(req.url);
  const method = req.method.toUpperCase();
  const clientIp = getClientIP(req);

  // ── GET: clique + redirect ──────────────────────────────────────────────────
  if (method === "GET") {
    const slug      = url.searchParams.get("s");
    const recipientParam = url.searchParams.get("r") ?? undefined;

    if (!slug) {
      return new Response("Bad request: missing slug", { status: 400 });
    }

    // Gate HMAC do clique: sem TALKX_CONVERT_SECRET o endpoint fecha (503,
    // igual ao POST de conversao). Com o secret, `t` e `r` sao obrigatorios
    // e `t` precisa ser o HMAC-SHA256 de `r` — tudo antes de qualquer escrita.
    const convertSecret = env.get("TALKX_CONVERT_SECRET");
    if (!convertSecret) {
      return new Response("Service unavailable", { status: 503 });
    }
    if (!recipientParam) {
      return new Response("Unauthorized", { status: 401 });
    }
    // PORTÃO DO CLIQUE — nada é escrito antes da prova, e NENHUMA via aceita `r` sem prova.
    // Duas vias, nesta ordem:
    //  1) `r` com forma de token opaco (24 bytes em base64url = 32 chars): a PRÓPRIA resolução é a
    //     prova, porque o token é cifra + MAC do recipient_id conferida em tempo constante
    //     (_shared/talkx-tracking-token.ts). Resolve → clique atribuído. NÃO resolve (forjado,
    //     outra campanha, segredo trocado) → 401 e NENHUM clique: token que não resolve não é prova.
    //  2) qualquer outro valor de `r`, inclusive UUID cru de link legado: exige o HMAC `t` do
    //     portão de clique e responde 401 sem ele. Link legado sem `t` deixa de atribuir — isso é
    //     a regra que a branch do dia já aplicava, não uma decisão deste cartão.
    let recipient: string | null = null;
    if (/^[A-Za-z0-9_-]{32}$/.test(recipientParam)) {
      recipient = await resolveTalkxLinkToken({ slug, token: recipientParam, supabase, env });
      if (!recipient) {
        return new Response("Unauthorized", { status: 401 });
      }
    } else {
      const token = url.searchParams.get("t");
      if (!token) {
        return new Response("Unauthorized", { status: 401 });
      }
      const valid = await verifyHmacSignature(recipientParam, token, convertSecret);
      if (!valid) {
        return new Response("Unauthorized", { status: 401 });
      }
      recipient = recipientParam;
    }

    // Rate limit por IP: o link é clicado a partir do WhatsApp de cada
    // destinatário (sem sessão), então o limite é por-IP, não por-usuário.
    // Falha aberta com o fallback em memória se o limiter persistente cair —
    // nunca derruba o redirect real por causa disso.
    const rate = await enforceRateLimit(`talkx-link:click:${clientIp}`, 60, 60_000)
      .catch(() => ({ allowed: true, remaining: -1, persistent: false }));
    if (!rate.allowed) {
      return new Response("Too many requests", { status: 429 });
    }

    const ua     = req.headers.get("user-agent") ?? undefined;
    // Hash trivial (não persiste IP raw)
    const ipHash = clientIp === "unknown" ? undefined : await hashIp(clientIp, ipSalt);

    const { data, error } = await supabase.rpc("record_talkx_link_click", {
      p_slug:      slug,
      p_recipient: recipient,
      p_ua:        ua ?? null,
      p_ip_hash:   ipHash ?? null,
    });

    if (error || data?.error) {
      console.warn("[talkx-link] click error:", error?.message ?? data?.error);
      // X022: slug inexistente/erro de clique → 404 neutro (não redireciona
      // para o projeto nem vaza texto do banco).
      return new Response("Not found", { status: 404 });
    }

    const targetUrl = data?.target_url as string;
    if (!targetUrl) return new Response("Not found", { status: 404 });

    // X022: acrescenta os UTM do link ao destino, sem sobrescrever parâmetro
    // que o destino já tenha.
    const { data: linkRow } = await supabase
      .from("talkx_links")
      .select("utm_source, utm_medium, utm_campaign, utm_content, utm_term")
      .eq("id", data.link_id)
      .maybeSingle();
    const finalUrl = mergeUtm(targetUrl, linkRow as Record<string, unknown> | null | undefined);

    return Response.redirect(finalUrl, 302);
  }

  // ── POST: registrar conversão (autenticado) ────────────────────────────────
  if (method === "POST") {
    // X022: sem o secret de assinatura, o endpoint fica indisponível (503).
    const convertSecret = env.get("TALKX_CONVERT_SECRET");
    if (!convertSecret) {
      return new Response("Service unavailable", { status: 503 });
    }

    // Mesmo limite do GET: webhook/pixel de conversão também é chamado sem
    // sessão, direto do site de destino do link.
    const rate = await enforceRateLimit(`talkx-link:convert:${clientIp}`, 60, 60_000)
      .catch(() => ({ allowed: true, remaining: -1, persistent: false }));
    if (!rate.allowed) {
      return new Response("Too many requests", { status: 429 });
    }

    const rawBody = await req.text();
    if (rawBody.length > MAX_BODY_BYTES) {
      return new Response("Payload too large", { status: 413 });
    }

    // X022: autenticação — timestamp fresco (±5 min). A assinatura HMAC é
    // verificada depois do parse porque a v1 cobre também o external_ref do
    // corpo; durante a janela configurável, o formato legado (HMAC do corpo)
    // continua aceito para coexistência com o site.
    const timestampHeader = req.headers.get("x-talkx-timestamp");
    const signatureHeader = req.headers.get("x-talkx-signature");
    if (!timestampHeader || !signatureHeader) {
      return new Response("Unauthorized", { status: 401 });
    }
    const now = Date.now();
    const timestamp = Number(timestampHeader);
    if (!Number.isFinite(timestamp) || Math.abs(now - timestamp) > CONVERT_WINDOW_MS) {
      return new Response("Unauthorized", { status: 401 });
    }

    // v2 (`x-contract-version: 2`) recusa payload no envelope 422, só depois da
    // assinatura; a v1 dos emissores já integrados responde como sempre.
    const v2 = getContractVersion(req) === 2;
    let body: unknown;
    try { body = JSON.parse(rawBody); }
    catch { if (!v2) return new Response("Invalid JSON", { status: 400 }); }

    const { action, recipient_id, value, source, link_id, external_ref, currency, occurred_at, attribution } = (body ?? {}) as {
      action?: string;
      recipient_id?: string;
      value?: unknown;
      source?: string;
      link_id?: string;
      external_ref?: unknown;
      currency?: string;
      occurred_at?: string;
      attribution?: unknown;
    };

    if (!v2 && action !== "convert") {
      return new Response("Unknown action", { status: 400 });
    }

    if (!v2 && !recipient_id) {
      return new Response("recipient_id required", { status: 400 });
    }

    const signatureCheck = await verifyTalkxConvertSignature({
      rawBody,
      signature: signatureHeader,
      secret: convertSecret,
      timestamp: timestampHeader,
      externalRef: external_ref,
      env,
    });
    if (!signatureCheck) {
      return new Response("Unauthorized", { status: 401 });
    }
    if (v2) {
      const parsed = parseOrReject(req, body, TalkxConversionV2Schema);
      if (parsed.ok === false) return parsed.response;
    }
    if (signatureCheck.scheme === "v1" && (typeof external_ref !== "string" || external_ref.trim() === "")) {
      return new Response("external_ref required", { status: 400 });
    }
    if (signatureCheck.scheme === "legacy") {
      console.warn(
        `[talkx-link] assinatura Talk X legada aceita temporariamente; atualizar emissor para v1 antes de ${signatureCheck.legacyAcceptUntil}`,
      );
    }
    const externalRefForRpc = typeof external_ref === "string" && external_ref.trim() !== "" ? external_ref : null;

    // `source` inválido é erro do PEDIDO (400), não de faixa de valor (422): não
    // precisa ir ao banco para descobrir, e a resposta diz o que vale.
    if (source !== undefined && source !== null
      && !(CONVERSION_SOURCES as readonly unknown[]).includes(source)) {
      if (v2) return rejectField(req, "source", `source deve ser um de: ${CONVERSION_SOURCES.join(", ")}`);
      return new Response(
        JSON.stringify({ error: "invalid_source", accepted: CONVERSION_SOURCES }),
        { status: 400, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } },
      );
    }

    // X022: validação de valor antes do banco — texto/negativo/não-finito → 422.
    if (value !== undefined && value !== null) {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return new Response(JSON.stringify({ error: "invalid_value" }), { status: 422, headers: { "Content-Type": "application/json" } });
      }
    }

    // Descobrir campaign_id a partir do recipient
    const { data: rec } = await supabase
      .from("talkx_recipients")
      .select("campaign_id")
      .eq("id", recipient_id)
      .maybeSingle();

    if (!rec?.campaign_id) {
      return new Response("Recipient not found", { status: 404 });
    }

    // X022: gravação só pela RPC segura (dedupe por external_ref, teto de valor,
    // IDOR de link e atribuição), nunca INSERT direto no edge.
    const { data: convResult, error: convErr } = await supabase.rpc("record_talkx_conversion", {
      p_campaign_id:  rec.campaign_id,
      p_external_ref: externalRefForRpc,
      p_value:        (typeof value === "number" ? value : null),
      p_source:       source ?? DEFAULT_CONVERSION_SOURCE,
      p_currency:     currency ?? null,
      p_link_id:      link_id ?? null,
      p_recipient_id: recipient_id,
      p_occurred_at:  occurred_at ?? null,
      p_attribution:  attribution ?? null,
    });

    if (convErr) {
      // Sem texto do banco: erro de valor/IDOR vira 422, o resto vira 500.
      const msg = convErr.message ?? "";
      if (
        msg.includes("talkx_conversion_value_exceeds_max") ||
        msg.includes("talkx_conversion_value_negative") ||
        msg.includes("talkx_conversion_link_campaign_mismatch") ||
        msg.includes("talkx_conversion_invalid_source")
      ) {
        console.warn("[talkx-link] conversion rejected:", msg);
        if (v2) {
          const campo = msg.includes("link_campaign") ? "link_id" : msg.includes("invalid_source") ? "source" : "value";
          return rejectField(req, campo, `${campo} recusado para esta campanha`);
        }
        return new Response(JSON.stringify({ error: "invalid_value" }), { status: 422, headers: { "Content-Type": "application/json" } });
      }
      console.warn("[talkx-link] conversion error:", msg);
      return new Response(JSON.stringify({ error: "conversion_failed" }), { status: 500, headers: { "Content-Type": "application/json" } });
    }

    const status = (convResult as { status?: string } | null)?.status;
    // X022: repetição (mesmo external_ref) devolve duplicate:true sem duplicar.
    if (status === "duplicate") {
      return new Response(
        JSON.stringify({ duplicate: true, campaign_id: rec.campaign_id }),
        { headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, campaign_id: rec.campaign_id }),
      { headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }

  return new Response("Method not allowed", { status: 405 });
}

/**
 * Resolve o token opaco de rastreamento (?r=<token>) para o recipient_id
 * em O(1): decodifica local (MAC em tempo constante, 1 import de chave),
 * depois 2 point lookups indexados (link por slug, recipient por id com
 * checagem de campanha). Sem varredura, sem paginacao: o custo por clique
 * nao depende do tamanho da campanha. Token forjado, de outra campanha ou
 * sem TALKX_CONVERT_SECRET resulta em null (clique anonimo, nunca
 * atribuicao indevida). `r=` aleatorio falha no decode antes de qualquer
 * SELECT (sem amplificacao de custo por clique invalido).
 */
async function resolveTalkxLinkToken(params: {
  slug: string;
  token: string;
  supabase: SupabaseClient;
  env: TalkxLinkDeps["env"];
}): Promise<string | null> {
  const secret = params.env.get("TALKX_CONVERT_SECRET");
  if (!secret) return null;
  const recipientId = await decodeTalkxRecipientToken(params.token, secret);
  if (!recipientId) return null;
  const { data: link } = await params.supabase
    .from("talkx_links")
    .select("id,campaign_id")
    .eq("slug", params.slug)
    .maybeSingle();
  const campaignId = (link as { campaign_id?: unknown } | null)?.campaign_id;
  if (typeof campaignId !== "string" || campaignId.length === 0) return null;
  const { data: recipient } = await params.supabase
    .from("talkx_recipients")
    .select("id,campaign_id")
    .eq("id", recipientId)
    .maybeSingle();
  const row = recipient as { id?: unknown; campaign_id?: unknown } | null;
  if (!row || row.id !== recipientId || row.campaign_id !== campaignId) return null;
  return recipientId;
}

async function hashIp(ip: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(ip + salt);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// X022: adiciona os UTM do link ao destino, sem sobrescrever parâmetro existente.
export function mergeUtm(targetUrl: string, linkRow: Record<string, unknown> | null | undefined): string {
  if (!linkRow) return targetUrl;
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return targetUrl;
  }
  const utm = [
    ["utm_source", linkRow.utm_source],
    ["utm_medium", linkRow.utm_medium],
    ["utm_campaign", linkRow.utm_campaign],
    ["utm_content", linkRow.utm_content],
    ["utm_term", linkRow.utm_term],
  ] as const;
  for (const [key, raw] of utm) {
    if (typeof raw !== "string" || raw === "") continue;
    // Sem sobrescrever: se o destino já tem o parâmetro, mantém o dele.
    if (parsed.searchParams.has(key)) continue;
    parsed.searchParams.set(key, raw);
  }
  return parsed.toString();
}

if (import.meta.main) {
  Deno.serve(async (req) => {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase    = createClient(supabaseUrl, serviceKey);
    const res = await handleTalkxLink(req, {
      supabase,
      env: { get: (name) => Deno.env.get(name) },
    });
    // Só o POST é versionado; o redirect do clique tem headers imutáveis.
    return req.method === "POST" ? withContractHeaders(req, res) : res;
  });
}
