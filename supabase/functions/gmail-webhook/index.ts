import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { parseOrReject, withContractHeaders, type ParseFail } from "../_shared/contract-kit.ts";
import { getContractVersion } from "../_shared/contracts.ts";
import { GmailNotificationSchema, GmailPubSubSchema, readJsonBody } from "../_shared/request-contracts.ts";
import { getCorsHeaders, jsonResponse, errorResponse, Logger, requireEnv, enforceRateLimit, getClientIP } from "../_shared/validation.ts";
import { verifyGmailOidcRequest } from "../_shared/hmac-validation.ts";
import { extractAttachments, ensureValidToken, isGmailReauthError, recordGmailAccountFailure, resetGmailHistoryCursor } from "../_shared/gmail-helpers.ts";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";
/**
 * S08-003: toda chamada a Gmail API aqui tem prazo. O laco de history vai a
 * HISTORY_MAX_PAGES paginas e o de mensagens percorre cada id novo; sem prazo,
 * uma resposta que nunca chega pendura a entrega do Pub/Sub inteira e o worker
 * da edge fica ocupado ate o teto da plataforma.
 */
const GMAIL_TIMEOUT_MS = 15_000;

/** `message.data` decodificado, ou `undefined` quando não é base64 de um JSON. */
function decodeNotification(data: string): unknown {
  try {
    return JSON.parse(atob(data));
  } catch {
    return undefined;
  }
}

function decodeBase64Url(data: string): string {
  const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
  try {
    return decodeURIComponent(
      atob(base64).split("").map(c => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join("")
    );
  } catch {
    return atob(base64);
  }
}

function getHeader(headers: { name: string; value: string }[], name: string): string {
  return headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || "";
}

// deno-lint-ignore no-explicit-any
function extractBody(payload: any): { text: string; html: string } {
  let text = "";
  let html = "";

  // deno-lint-ignore no-explicit-any
  function processPart(part: any) {
    if (part.mimeType === "text/plain" && part.body?.data) {
      text = decodeBase64Url(part.body.data);
    } else if (part.mimeType === "text/html" && part.body?.data) {
      html = decodeBase64Url(part.body.data);
    }
    if (part.parts) part.parts.forEach(processPart);
  }

  if (payload.body?.data) {
    if (payload.mimeType === "text/html") {
      html = decodeBase64Url(payload.body.data);
    } else {
      text = decodeBase64Url(payload.body.data);
    }
  }
  if (payload.parts) payload.parts.forEach(processPart);

  return { text, html };
}

export async function handleGmailWebhook(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  // M-E30: limite por IP ANTES do OIDC (que busca o JWKS do Google). Folgado
  // porque o Pub/Sub entrega de poucos IPs; com 429 ele reenvia com backoff.
  const rl = await enforceRateLimit(`gmail-webhook:${getClientIP(req)}`, 300, 60_000, { req });
  if (!rl.allowed) return errorResponse("Too many requests", 429, req, 60);

  const log = new Logger("gmail-webhook");

  try {
    // R2-API-021: verificação OIDC BLOQUEANTE antes de qualquer efeito — o
    // Bearer do Pub/Sub é validado de verdade (assinatura RS256 contra o JWKS
    // do Google + iss/aud/exp/email) ANTES de criar o client com service role
    // ou ler o corpo. GMAIL_OIDC_AUDIENCE e GMAIL_OIDC_EMAIL são OBRIGATÓRIOS:
    // sem qualquer um deles a requisição é recusada (falha fechada). O e-mail
    // exato é o que prova a origem — qualquer service account de outro projeto
    // GCP emite JWT válido com aud arbitrária (a URL pública é conhecida).
    // GMAIL_OIDC_JWKS_URL só existe para teste/diagnóstico — em produção usa
    // o endpoint oficial do Google.
    const oidc = await verifyGmailOidcRequest(req.headers, {
      audience: Deno.env.get("GMAIL_OIDC_AUDIENCE"),
      expectedEmail: Deno.env.get("GMAIL_OIDC_EMAIL"),
      jwksUrl: Deno.env.get("GMAIL_OIDC_JWKS_URL") || undefined,
    });
    if (!oidc.ok) {
      log.warn(`token OIDC recusado (${oidc.reason})`);
      return jsonResponse({ error: "Unauthorized" }, 401, req);
    }

    const SUPABASE_URL = requireEnv("SUPABASE_URL");
    const SUPABASE_SERVICE_ROLE_KEY = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // v1: payload inválido é confirmado com 200, senão o Pub/Sub reenvia para
    // sempre. v2 (`x-contract-version: 2`): envelope 422.
    const recusar = (falha: ParseFail) => {
      log.warn("Invalid PubSub payload", { fields: falha.fields });
      return getContractVersion(req) === 2
        ? falha.response
        : jsonResponse({ acknowledged: true, error: "Invalid payload" }, 200, req);
    };
    const parsed = parseOrReject(req, await readJsonBody(req), GmailPubSubSchema);
    if (parsed.ok === false) return recusar(parsed);
    const notificacao = parseOrReject(req, decodeNotification(parsed.data.message.data), GmailNotificationSchema);
    if (notificacao.ok === false) return recusar(notificacao);
    const { emailAddress, historyId: newHistoryId } = notificacao.data;

    log.info("Notification received", { email: emailAddress, historyId: newHistoryId });

    // Find the gmail account (without token columns)
    const { data: account, error: accountError } = await supabase
      .from("gmail_accounts")
      .select("id, email_address, is_active, token_expires_at, history_id, user_id")
      .eq("email_address", emailAddress)
      .eq("is_active", true)
      .single();

    if (accountError || !account) {
      log.info("No active Gmail account found", { email: emailAddress });
      return jsonResponse({ acknowledged: true }, 200, req);
    }

    if (!account.history_id) {
      log.info("No history_id stored, skipping incremental sync");
      return jsonResponse({ acknowledged: true }, 200, req);
    }

    // Ensure valid access token (uma cópia do refresh, em _shared/gmail-helpers).
    // Token revogado não pode virar "Failed to refresh token" genérico: a conta
    // é marcada como reauth_required, o sync incremental para e o Pub/Sub
    // recebe ACK (200) para não reentregar a mesma notificação.
    let accessToken: string;
    try {
      accessToken = await ensureValidToken(supabase, account, log);
    } catch (tokenError) {
      if (!isGmailReauthError(tokenError)) throw tokenError;
      await recordGmailAccountFailure(supabase, account.id, tokenError, 1);
      log.info("Gmail account requires reauth, skipping sync");
      log.done(200, { reauth_required: true });
      return jsonResponse({ acknowledged: true, reauth_required: true }, 200, req);
    }

    // Fetch history changes, seguindo nextPageToken até esgotar: history.list
    // é paginado pela API do Gmail — com página única, mensagens das páginas
    // seguintes eram perdidas silenciosamente (sem log, sem retry).
    const historyRecords: { messagesAdded?: { message: { id: string; labelIds?: string[] } }[] }[] = [];
    let latestHistoryId: string | undefined;
    let pageToken: string | undefined;
    let historyExpired = false;
    const seenHistoryPageTokens = new Set<string>();
    const HISTORY_MAX_PAGES = 100;
    let historyPages = 0;

    do {
      const params = new URLSearchParams({
        startHistoryId: account.history_id,
        historyTypes: "messageAdded",
        labelFilterBehavior: "include",
        labelIds: "INBOX",
      });
      if (pageToken) params.set("pageToken", pageToken);

      // S08-003: prazo POR PAGINA. O laco vai a HISTORY_MAX_PAGES paginas; sem
      // prazo uma pagina presa pendura a entrega do Pub/Sub inteira.
      const historyResponse = await fetch(`${GMAIL_API}/history?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(GMAIL_TIMEOUT_MS),
      });

      if (!historyResponse.ok) {
        if (historyResponse.status === 404) {
          historyExpired = true;
          break;
        }
        throw new Error(`History fetch failed: ${historyResponse.status}`);
      }

      const page = await historyResponse.json();
      historyRecords.push(...(page.history || []));
      latestHistoryId = page.historyId || latestHistoryId;
      historyPages += 1;
      if (page.nextPageToken) {
        if (seenHistoryPageTokens.has(page.nextPageToken)) throw new Error("Gmail history sync received a repeated page token");
        seenHistoryPageTokens.add(page.nextPageToken);
      }
      pageToken = page.nextPageToken;
      if (pageToken && historyPages >= HISTORY_MAX_PAGES) throw new Error("Gmail history sync exceeded the safe pagination limit");
    } while (pageToken);

    if (historyExpired) {
      log.warn("History ID expired, marking for full resync");
      // R2-API-011A: CAS sobre o history_id LIDO — se outro fluxo já moveu o
      // cursor, o 404 atrasado não pode limpar/retroceder o cursor novo.
      const reset = await resetGmailHistoryCursor(supabase, account.id, account.history_id);
      if (reset === "conflict") {
        log.info("History cursor moved by another flow; keeping newer cursor");
        return jsonResponse({ acknowledged: true, resync_needed: false, conflict: true }, 200, req);
      }

      return jsonResponse({ acknowledged: true, resync_needed: true }, 200, req);
    }

    // Collect new message IDs
    const newMessageIds = new Set<string>();
    for (const record of historyRecords) {
      for (const added of record.messagesAdded || []) {
        if (added.message.labelIds?.includes("INBOX")) {
          newMessageIds.add(added.message.id);
        }
      }
    }

    log.info(`Found ${newMessageIds.size} new messages`, { email: emailAddress });

    // S08-003 (revisao da PR #3215): mensagem que nao foi persistida NAO pode
    // deixar o cursor avancar. O prazo de 15 s criou um caminho novo para o
    // catch por mensagem; sem esta trava, uma leitura lenta abortada era
    // engolida, o cursor passava por cima e o e-mail nunca mais era visto --
    // nem pelo cron, que parte do mesmo cursor. Mesma regra que o cron ja
    // aplica em runGmailCronIncrementalSync ("cursor preservado").
    let mensagensFalhadas = 0;
    // Revisao do Devin/Codex na #3215: 404 e ausencia DEFINITIVA (a mensagem foi
    // apagada entre o history e a leitura). Contar como falha travaria o cursor
    // para sempre -- nem este webhook nem o cron de 1 min veriam os e-mails
    // seguintes enquanto o history continuasse valido. 404 nao bloqueia o cursor;
    // timeout, 429 e 5xx continuam bloqueando.
    let mensagensAusentes = 0;

    // Process each new message
    for (const msgId of newMessageIds) {
      try {
        const msgResponse = await fetch(`${GMAIL_API}/messages/${msgId}?format=full`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(GMAIL_TIMEOUT_MS),
        });

        if (!msgResponse.ok) {
          if (msgResponse.status === 404) {
            log.warn("Mensagem nao existe mais no Gmail; cursor pode avancar", { msgId });
            mensagensAusentes += 1;
          } else {
            mensagensFalhadas += 1;
          }
          continue;
        }
        const msg = await msgResponse.json();

        const headers = msg.payload.headers || [];
        const { text, html } = extractBody(msg.payload);
        const attachments = extractAttachments(msg.payload);

        const fromRaw = getHeader(headers, "From");
        const fromMatch = fromRaw.match(/(?:"?([^"]*)"?\s)?<?([^>]+)>?/);
        const fromName = fromMatch?.[1]?.trim() || "";
        const fromAddress = fromMatch?.[2]?.trim() || fromRaw;

        const toRaw = getHeader(headers, "To");
        const toAddresses = toRaw.split(",").map((t: string) => t.trim()).filter(Boolean);
        const ccRaw = getHeader(headers, "Cc");
        const ccAddresses = ccRaw ? ccRaw.split(",").map((t: string) => t.trim()).filter(Boolean) : [];

        const isOutbound = fromAddress.toLowerCase() === account.email_address.toLowerCase();

        // Upsert thread
        const { data: thread } = await supabase.from("email_threads").upsert({
          gmail_account_id: account.id,
          gmail_thread_id: msg.threadId,
          subject: getHeader(headers, "Subject"),
          snippet: msg.snippet,
          label_ids: msg.labelIds || [],
          is_unread: (msg.labelIds || []).includes("UNREAD"),
          last_message_at: new Date(Number.parseInt(msg.internalDate)).toISOString(),
        }, { onConflict: "gmail_account_id,gmail_thread_id" }).select().single();

        // Upsert email message
        const { data: savedMessage, error: messageError } = await supabase.from("email_messages").upsert({
          thread_id: thread?.id,
          gmail_message_id: msg.id,
          gmail_account_id: account.id,
          from_address: fromAddress,
          from_name: fromName,
          to_addresses: toAddresses,
          cc_addresses: ccAddresses,
          subject: getHeader(headers, "Subject"),
          body_text: text,
          body_html: html,
          snippet: msg.snippet,
          label_ids: msg.labelIds || [],
          is_read: !(msg.labelIds || []).includes("UNREAD"),
          has_attachments: attachments.length > 0,
          in_reply_to: getHeader(headers, "In-Reply-To") || null,
          references_header: getHeader(headers, "References") || null,
          internal_date: new Date(Number.parseInt(msg.internalDate)).toISOString(),
          direction: isOutbound ? "outbound" : "inbound",
        }, { onConflict: "gmail_account_id,gmail_message_id" }).select("id").single();

        if (messageError || !savedMessage?.id) {
          throw new Error("Failed to persist Gmail message");
        }

        // R2-API-012: o download sob demanda (gmail-sync, action=get-attachment)
        // exige a linha em email_attachments — sem ela o anexo que acabou de ser
        // notificado responde sempre 404. Persistimos cada anexo do payload com o
        // FK da mensagem, igual a syncMessageIds em _shared/gmail-helpers.ts.
        for (const attachment of attachments) {
          // Chave de conflito pelo `partId` (fixo), nao pelo `attachmentId`, que a
          // API renova a cada `messages.get`. Mesma correcao de gmail-helpers.ts.
          const { error: attachmentError } = await supabase.from("email_attachments").upsert({
            email_message_id: savedMessage.id,
            gmail_attachment_id: attachment.attachmentId,
            gmail_part_id: attachment.partId,
            filename: attachment.filename,
            mime_type: attachment.mimeType,
            size_bytes: attachment.size,
          }, { onConflict: "email_message_id,gmail_part_id" });
          if (attachmentError) throw new Error(`Failed to persist attachment ${attachment.attachmentId}`);
        }

        // Link to contact if possible
        if (thread && !thread.contact_id) {
          const contactEmail = isOutbound ? toAddresses[0] : fromAddress;
          if (contactEmail) {
            const cleanEmail = contactEmail.replace(/<|>/g, "").trim().toLowerCase();
            const { data: contact } = await supabase
              .from("contacts")
              .select("id")
              .ilike("email", cleanEmail)
              .maybeSingle();

            if (contact) {
              await supabase.from("email_threads")
                .update({ contact_id: contact.id })
                .eq("id", thread.id);
            }
          }
        }

        // Update thread message count
        if (thread) {
          const { count } = await supabase
            .from("email_messages")
            .select("*", { count: "exact", head: true })
            .eq("thread_id", thread.id);

          await supabase.from("email_threads")
            .update({ message_count: count || 0 })
            .eq("id", thread.id);
        }
      } catch (err: unknown) {
        mensagensFalhadas += 1;
        log.error(`Error processing message ${msgId}`, { error: err instanceof Error ? err.message : String(err) });
      }
    }

    // Falhou alguma mensagem: preserva o cursor e devolve 200. O 200 e
    // deliberado (ver o comentario do reauth acima) -- o que garante a nova
    // tentativa e o cursor PARADO: a proxima notificacao do Pub/Sub e o cron
    // de 1 minuto partem do mesmo history_id e tornam a ver a mensagem.
    const processadas = newMessageIds.size - mensagensFalhadas - mensagensAusentes;
    if (mensagensFalhadas > 0) {
      log.warn("Mensagem nao persistida; cursor preservado para nova tentativa", { falhas: mensagensFalhadas, ausentes: mensagensAusentes, total: newMessageIds.size });
      log.done(200, { processed: processadas, falhas: mensagensFalhadas, ausentes: mensagensAusentes, cursor_preservado: true });
      return jsonResponse({ acknowledged: true, processed: processadas, falhas: mensagensFalhadas, ausentes: mensagensAusentes, cursor_preservado: true }, 200, req);
    }

    // Update history_id — CAS pelo valor LIDO no início (igual a
    // resetGmailHistoryCursor): se o sync por cron rodou concorrente e já
    // moveu o cursor, esta escrita não pode retroceder o cursor novo e
    // causar reprocessamento ou perda de eventos.
    const { data: historyUpdateRows, error: historyUpdateError } = await supabase.from("gmail_accounts").update({
      history_id: latestHistoryId || newHistoryId.toString(),
      last_sync_at: new Date().toISOString(),
    }).eq("id", account.id).eq("history_id", account.history_id).select("id");
    if (historyUpdateError) {
      log.error("Failed to persist Gmail history cursor", { error: historyUpdateError.message });
    } else if (!historyUpdateRows?.length) {
      log.info("History cursor moved by another flow; keeping newer cursor");
    }

    log.done(200, { processed: processadas, ausentes: mensagensAusentes });
    return jsonResponse({ acknowledged: true, processed: processadas, ausentes: mensagensAusentes }, 200, req);
  } catch (error) {
    log.error("Gmail Webhook error", { error: error instanceof Error ? error.message : String(error) });
    log.done(200);
    return jsonResponse({ acknowledged: true }, 200, req);
  }
}

if (import.meta.main) {
  serve(async (req) => withContractHeaders(req, await handleGmailWebhook(req)));
}
