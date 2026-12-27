import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { Logger, requireEnv } from "./validation.ts";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

export interface GmailMessagePart {
  mimeType: string;
  /** Posicao da parte na arvore MIME. Fixa para a mensagem, ao contrario de
   *  `body.attachmentId`, que a API renova a cada `messages.get`. */
  partId?: string;
  filename?: string;
  body?: { data?: string; size: number; attachmentId?: string };
  parts?: GmailMessagePart[];
  headers?: Array<{ name: string; value: string }>;
}

export interface GmailMessage {
  id: string;
  threadId: string;
  labelIds: string[];
  snippet: string;
  historyId: string;
  internalDate: string;
  payload: {
    headers: Array<{ name: string; value: string }>;
    mimeType: string;
    body?: { data?: string; size: number; attachmentId?: string };
    parts?: GmailMessagePart[];
  };
}

interface GmailMessageList { messages?: Array<{ id: string }>; nextPageToken?: string }
interface GmailLabelList { labels?: Array<{ id: string; name: string; type: string; color?: { backgroundColor?: string }; messagesTotal?: number; messagesUnread?: number }> }
interface GmailTokens { access_token: string; refresh_token: string }
interface GmailAccountForToken { id: string; token_expires_at: string; updated_at?: string | null }

// ── Refresh do token do Gmail: UMA cópia em todo o projeto ────────────────
// Todo caminho que renova o access_token passa por aqui: `ensureValidToken`
// (gmail-cron-sync, gmail-sync, gmail-send, gmail-webhook) e o seam
// `deps.google.refreshToken` do gmail-oauth. Antes existiam 4 POSTs duplicados
// em oauth2.googleapis.com/token, e os dois edges com cópia própria engoliam o
// corpo da recusa ("Failed to refresh token"), então o token revogado virava
// erro genérico em vez de 'reauth_required'. O corpo do erro (invalid_grant /
// unauthorized_client) é preservado na mensagem — é o que isGmailReauthError
// usa — e nunca carrega token.
export interface GmailRefreshedTokens { access_token: string; refresh_token?: string; expires_in: number }

export interface GmailAccountDueFields {
  is_active?: boolean | null;
  sync_status?: string | null;
  next_attempt_at?: string | null;
  updated_at?: string | null;
}

export interface GmailSyncClaimSnapshot extends GmailAccountDueFields {
  id: string;
  history_id?: string | null;
  updated_at?: string | null;
  error_count?: number | null;
}

export interface GmailSyncClaim {
  /** Timestamp returned by Postgres' updated_at trigger for this claim. */
  updatedAt: string;
  errorCount?: number | null;
}

export const GMAIL_RETRY_BASE_DELAY_MS = 60_000;
export const GMAIL_RETRY_MAX_DELAY_MS = 60 * 60_000;
export const GMAIL_SYNC_CLAIM_STALE_MS = 5 * 60_000;

/** Exponential retry delay: 1m, 2m, 4m… capped at 1h. */
export function gmailRetryDelayMs(consecutiveFailures: number): number {
  const failures = Number.isFinite(consecutiveFailures)
    ? Math.max(1, Math.floor(consecutiveFailures))
    : 1;
  const maxExponent = Math.ceil(Math.log2(GMAIL_RETRY_MAX_DELAY_MS / GMAIL_RETRY_BASE_DELAY_MS));
  const exponent = Math.min(failures - 1, maxExponent);
  return Math.min(GMAIL_RETRY_MAX_DELAY_MS, GMAIL_RETRY_BASE_DELAY_MS * (2 ** exponent));
}

export function gmailNextAttemptAt(consecutiveFailures: number, nowMs = Date.now()): string {
  return new Date(nowMs + gmailRetryDelayMs(consecutiveFailures)).toISOString();
}

/** Seleciona contas ativas e elegíveis para retry, sem adiar estado malformado. */
export function selectGmailAccountsDue<T extends GmailAccountDueFields>(
  accounts: readonly T[],
  nowMs = Date.now(),
): T[] {
  return accounts.filter((account) => {
    if (account.is_active === false || account.sync_status === 'reauth_required') return false;
    if (account.sync_status === 'syncing') {
      const claimedAt = Date.parse(account.updated_at ?? '');
      // A recent claim is active. Only reclaim a lease whose timestamp proves
      // it has aged out; malformed timestamps fail closed instead of racing.
      if (!Number.isFinite(claimedAt) || nowMs - claimedAt < GMAIL_SYNC_CLAIM_STALE_MS) return false;
    }
    if (!account.next_attempt_at) return true;
    const nextAttemptMs = Date.parse(account.next_attempt_at);
    return !Number.isFinite(nextAttemptMs) || nextAttemptMs <= nowMs;
  });
}

/**
 * Atomically claim a due account using fields already present in the schema.
 * The update trigger supplies a fresh `updated_at` value that fences later
 * success/failure writes; concurrent workers that read the same snapshot get
 * zero rows after the first worker changes sync_status to `syncing`.
 */
export async function claimGmailAccountSync(
  supabase: SupabaseClient,
  account: GmailSyncClaimSnapshot,
): Promise<GmailSyncClaim | null> {
  if (account.sync_status === "reauth_required") return null;
  if (account.sync_status === "syncing") {
    const claimedAt = Date.parse(account.updated_at ?? "");
    if (!Number.isFinite(claimedAt) || Date.now() - claimedAt < GMAIL_SYNC_CLAIM_STALE_MS) return null;
  }
  let query = supabase.from("gmail_accounts")
    .update({ sync_status: "syncing" })
    .eq("id", account.id)
    .eq("is_active", account.is_active ?? true);
  query = account.sync_status == null
    ? query.is("sync_status", null)
    : query.eq("sync_status", account.sync_status);
  query = account.history_id == null
    ? query.is("history_id", null)
    : query.eq("history_id", account.history_id);
  if (account.updated_at) query = query.eq("updated_at", account.updated_at);
  if (account.next_attempt_at == null) query = query.is("next_attempt_at", null);
  else query = query.eq("next_attempt_at", account.next_attempt_at);
  const { data, error } = await query.select("updated_at");
  if (error) throw new Error("Failed to claim Gmail account sync");
  const updatedAt = (data?.[0] as { updated_at?: unknown } | undefined)?.updated_at;
  if (!data?.length) return null;
  if (typeof updatedAt !== "string") throw new Error("Gmail sync claim missing updated_at fence");
  return { updatedAt, errorCount: account.error_count };
}

export const GMAIL_REAUTH_HTTP_STATUS = 409;

export function gmailReauthErrorPayload(): { code: 'reauth_required'; error: string } {
  return { code: 'reauth_required', error: GMAIL_REAUTH_MESSAGE };
}

export async function requestGmailTokenRefresh(refreshToken: string, clientId: string, clientSecret: string): Promise<GmailRefreshedTokens> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token" }),
  });
  if (!response.ok) throw new Error(`Gmail token refresh rejected (${response.status}): ${await response.text()}`);
  return await response.json() as GmailRefreshedTokens;
}

export function getHeader(headers: Array<{ name: string; value: string }>, name: string): string {
  return headers.find(header => header.name.toLowerCase() === name.toLowerCase())?.value || "";
}

export function decodeBase64Url(data: string): string {
  const base64 = data.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(data.length / 4) * 4, "=");
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(base64), character => character.charCodeAt(0)));
  } catch {
    return atob(base64);
  }
}

export function extractBody(payload: GmailMessage["payload"]): { text: string; html: string } {
  let text = "";
  let html = "";
  const processPart = (part: GmailMessagePart) => {
    if (part.mimeType === "text/plain" && part.body?.data && !text) text = decodeBase64Url(part.body.data);
    else if (part.mimeType === "text/html" && part.body?.data && !html) html = decodeBase64Url(part.body.data);
    part.parts?.forEach(processPart);
  };
  if (payload.body?.data) {
    if (payload.mimeType === "text/html") html = decodeBase64Url(payload.body.data);
    else text = decodeBase64Url(payload.body.data);
  }
  payload.parts?.forEach(processPart);
  return { text, html };
}

export function extractAttachments(payload: GmailMessage["payload"]): Array<{ filename: string; mimeType: string; attachmentId: string; partId: string | null; size: number }> {
  const attachments: Array<{ filename: string; mimeType: string; attachmentId: string; partId: string | null; size: number }> = [];
  const processPart = (part: GmailMessagePart) => {
    if (part.filename && part.body?.attachmentId) attachments.push({ filename: part.filename, mimeType: part.mimeType, attachmentId: part.body.attachmentId, partId: part.partId ?? null, size: part.body.size || 0 });
    part.parts?.forEach(processPart);
  };
  payload.parts?.forEach(processPart);
  return attachments;
}

export function parseGmailAddressList(header: string): Array<{ name: string; address: string }> {
  const tokens: string[] = [];
  let token = "";
  let quoted = false;
  let angleDepth = 0;
  for (const character of header) {
    if (character === '"') quoted = !quoted;
    if (!quoted && character === '<') angleDepth += 1;
    if (!quoted && character === '>') angleDepth = Math.max(0, angleDepth - 1);
    if (character === ',' && !quoted && angleDepth === 0) { if (token.trim()) tokens.push(token.trim()); token = ""; }
    else token += character;
  }
  if (token.trim()) tokens.push(token.trim());
  return tokens.map(value => {
    const match = value.match(/^(?:"([^"]+)"|([^<]+?))?\s*<([^>]+)>$/);
    if (match) return { name: (match[1] || match[2] || "").trim(), address: match[3].trim().toLowerCase() };
    return { name: "", address: value.replace(/^mailto:/i, "").trim().toLowerCase() };
  }).filter(item => item.address.includes('@'));
}

export async function getTokens(supabase: SupabaseClient, accountId: string): Promise<GmailTokens> {
  const { data, error } = await supabase.rpc("get_gmail_tokens", { p_account_id: accountId });
  if (error || !data?.length) throw new Error("Failed to retrieve tokens");
  return data[0] as GmailTokens;
}

export async function storeTokens(supabase: SupabaseClient, accountId: string, accessToken: string, refreshToken?: string | null): Promise<void> {
  const { error } = await supabase.rpc("store_gmail_tokens", { p_account_id: accountId, p_access_token: accessToken, p_refresh_token: refreshToken ?? null });
  if (error) throw new Error("Failed to persist refreshed Gmail token");
}

export async function ensureValidToken(
  supabase: SupabaseClient,
  account: GmailAccountForToken,
  log: Logger,
  onUpdatedAt?: (updatedAt: string) => void,
): Promise<string> {
  const storedTokens = await getTokens(supabase, account.id);
  if (Date.now() < new Date(account.token_expires_at).getTime() - 5 * 60 * 1000) return storedTokens.access_token;
  log.info("Refreshing Gmail token");
  const tokens = await requestGmailTokenRefresh(storedTokens.refresh_token, requireEnv("GOOGLE_CLIENT_ID"), requireEnv("GOOGLE_CLIENT_SECRET"));
  const newExpiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
  await storeTokens(supabase, account.id, tokens.access_token, tokens.refresh_token || null);
  const { data, error } = await supabase.from("gmail_accounts").update({ token_expires_at: newExpiresAt }).eq("id", account.id).select("updated_at");
  if (error) throw new Error("Failed to persist Gmail token expiration");
  const updatedAt = (data?.[0] as { updated_at?: unknown } | undefined)?.updated_at;
  // A cron/manual sync claim uses updated_at as its fencing token. Refreshing
  // the OAuth credentials is another UPDATE, so carry forward its server value
  // to keep the owning sync's later CAS valid.
  if (typeof updatedAt === "string") {
    account.updated_at = updatedAt;
    onUpdatedAt?.(updatedAt);
  }
  return tokens.access_token;
}

/**
 * Erro de HTTP da API do Gmail com o status preservado. Sem o status, quem
 * chama nao consegue separar ausencia DEFINITIVA (404: a mensagem foi apagada
 * de vez) de falha recuperavel (timeout, 429, 5xx) -- e tratar as duas igual
 * trava o cursor para sempre no primeiro e-mail apagado.
 */
export class GmailHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "GmailHttpError";
  }
}

/** 404 em GET /messages/{id}: a mensagem nao existe mais e reler nunca vai recupera-la. */
export function isGmailMessageGone(error: unknown): boolean {
  return error instanceof GmailHttpError && error.status === 404;
}

export async function gmailFetch<T = Record<string, unknown>>(accessToken: string, path: string): Promise<T> {
  const response = await fetch(`${GMAIL_API}${path}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  // Mensagem identica a de antes: ha log e teste que casam com este texto.
  if (!response.ok) throw new GmailHttpError(response.status, `Gmail API error (${response.status}): ${await response.text()}`);
  return response.json() as Promise<T>;
}

export async function syncLabels(supabase: SupabaseClient, accountId: string, accessToken: string): Promise<void> {
  const data = await gmailFetch<GmailLabelList>(accessToken, "/labels");
  for (const label of data.labels || []) {
    const { error } = await supabase.from("email_labels").upsert({ gmail_account_id: accountId, gmail_label_id: label.id, name: label.name, label_type: label.type === "system" ? "system" : "user", color: label.color?.backgroundColor || null, message_count: label.messagesTotal || 0, unread_count: label.messagesUnread || 0 }, { onConflict: "gmail_account_id,gmail_label_id" });
    if (error) throw new Error(`Failed to persist Gmail label ${label.id}`);
  }
}

export async function reconcileEmailThreads(supabase: SupabaseClient, accountId: string, localThreadIds: string[]): Promise<void> {
  for (const threadId of [...new Set(localThreadIds.filter(Boolean))]) {
    const { data: messages, error } = await supabase.from("email_messages").select("from_name,from_address,subject,snippet,internal_date,label_ids,is_read,is_starred").eq("gmail_account_id", accountId).eq("thread_id", threadId).is("arquivado_em", null).order("internal_date", { ascending: false });
    if (error) throw new Error(`Failed to reconcile local thread ${threadId}`);
    if (!messages?.length) {
      // O banco troca este DELETE por arquivamento (gatilho email_arquiva_sem_apagar): a conversa
      // sai das telas e fica guardada.
      const deletion = await supabase.from("email_threads").delete().eq("gmail_account_id", accountId).eq("id", threadId);
      if (deletion.error) throw new Error(`Failed to remove empty local thread ${threadId}`);
      continue;
    }
    const latest = messages[0];
    const aggregateLabels = [...new Set(messages.flatMap(message => message.label_ids || []))];
    const update = await supabase.from("email_threads").update({
      subject: latest.subject || "", snippet: latest.snippet || "", last_message_at: latest.internal_date,
      last_from_name: latest.from_name || null, last_from_address: latest.from_address || null,
      label_ids: aggregateLabels, message_count: messages.length,
      is_unread: messages.some(message => !message.is_read), is_starred: messages.some(message => message.is_starred),
      is_important: aggregateLabels.includes("IMPORTANT"), status: aggregateLabels.includes("INBOX") ? "open" : "archived",
    }).eq("gmail_account_id", accountId).eq("id", threadId);
    if (update.error) throw new Error(`Failed to update local thread ${threadId}`);
  }
}

/**
 * Persiste no banco local o resultado de uma ação do Gmail que devolve a
 * mensagem com os `labelIds` atualizados (ex.: `trash`). Atualiza
 * `email_messages.label_ids/is_read/is_starred` da mensagem e recalcula
 * `label_ids/is_unread/is_starred/status` da thread dona — os mesmos campos
 * que o handler de `modify-thread-labels` mantém. Devolve `false` quando
 * alguma escrita local falha, para o handler responder
 * `local_persistence_failed` sem derrubar a ação que o Gmail já executou.
 */
export async function persistGmailMessageLabels(
  supabase: SupabaseClient,
  accountId: string,
  gmailMessageId: string,
  labelIds: string[],
  localThreadId: string | null,
): Promise<boolean> {
  const messageUpdate = await supabase.from("email_messages")
    .update({ label_ids: labelIds, is_read: !labelIds.includes("UNREAD"), is_starred: labelIds.includes("STARRED") })
    .eq("gmail_message_id", gmailMessageId).eq("gmail_account_id", accountId);
  if (messageUpdate.error) return false;
  if (!localThreadId) return true;

  const { data: messages, error: readError } = await supabase.from("email_messages")
    .select("label_ids,is_read,is_starred")
    .eq("gmail_account_id", accountId).eq("thread_id", localThreadId).is("arquivado_em", null);
  if (readError) return false;
  const rows = (messages || []) as Array<{ label_ids?: string[] | null; is_read?: boolean | null; is_starred?: boolean | null }>;
  const aggregateLabels = [...new Set(rows.flatMap(row => row.label_ids || []))];
  const threadUpdate = await supabase.from("email_threads")
    .update({
      label_ids: aggregateLabels,
      is_unread: rows.some(row => !row.is_read),
      is_starred: rows.some(row => row.is_starred),
      status: aggregateLabels.includes("INBOX") ? "open" : "archived",
    })
    .eq("id", localThreadId).eq("gmail_account_id", accountId);
  return !threadUpdate.error;
}

export async function syncMessageIds(supabase: SupabaseClient, accountId: string, accessToken: string, log: Logger, messageIds: string[]) {
  const { data: gmailAccount, error: accountError } = await supabase.from("gmail_accounts").select("email_address").eq("id", accountId).single();
  if (accountError || !gmailAccount?.email_address) throw new Error("Gmail account address unavailable during sync");
  const accountEmail = gmailAccount.email_address.toLowerCase();
  const results: Array<{ id: string; threadId: string; subject: string }> = [];
  const failed: Array<{ id: string; error: string }> = [];
  // Mensagem apagada entre o history e a leitura. NAO entra em `failed`: quem
  // chama usa `failed > 0` para preservar o cursor, e um e-mail que nao existe
  // mais nunca sairia dessa fila -- travaria toda a sincronizacao seguinte.
  const ausentes: Array<{ id: string }> = [];
  const affectedLocalThreadIds = new Set<string>();

  for (const messageId of [...new Set(messageIds)]) {
    try {
      const message = await gmailFetch<GmailMessage>(accessToken, `/messages/${messageId}?format=full`);
      const headers = message.payload.headers;
      const from = parseGmailAddressList(getHeader(headers, "From"))[0] || { name: "", address: getHeader(headers, "From").trim().toLowerCase() };
      const to = parseGmailAddressList(getHeader(headers, "To"));
      const cc = parseGmailAddressList(getHeader(headers, "Cc"));
      const { text, html } = extractBody(message.payload);
      const attachments = extractAttachments(message.payload);
      const internalDate = new Date(Number(message.internalDate)).toISOString();
      const subject = getHeader(headers, "Subject");
      if (!message.id || !message.threadId || internalDate === 'Invalid Date') throw new Error("Invalid Gmail message payload");

      const threadResult = await supabase.from("email_threads").upsert({ gmail_account_id: accountId, gmail_thread_id: message.threadId, subject, snippet: message.snippet, label_ids: message.labelIds, last_message_at: internalDate }, { onConflict: "gmail_account_id,gmail_thread_id" }).select("id,contact_id").single();
      if (threadResult.error || !threadResult.data?.id) throw new Error("Failed to persist Gmail thread");
      const localThread = threadResult.data;
      affectedLocalThreadIds.add(localThread.id);
      const isOutbound = from.address === accountEmail;
      const messageResult = await supabase.from("email_messages").upsert({
        thread_id: localThread.id, gmail_message_id: message.id, gmail_account_id: accountId,
        from_address: from.address, from_name: from.name, to_addresses: to.map(item => item.address), cc_addresses: cc.map(item => item.address),
        reply_to_address: parseGmailAddressList(getHeader(headers, "Reply-To"))[0]?.address || null,
        subject, body_text: text, body_html: html, snippet: message.snippet, label_ids: message.labelIds,
        is_read: !message.labelIds.includes("UNREAD"), is_starred: message.labelIds.includes("STARRED"), has_attachments: attachments.length > 0,
        in_reply_to: getHeader(headers, "In-Reply-To") || null, references_header: getHeader(headers, "References") || null,
        message_id_header: getHeader(headers, "Message-ID") || null, internal_date: internalDate, direction: isOutbound ? "outbound" : "inbound",
      }, { onConflict: "gmail_account_id,gmail_message_id" }).select("id").single();
      if (messageResult.error || !messageResult.data?.id) throw new Error("Failed to persist Gmail message");

      for (const attachment of attachments) {
        // A chave de conflito e o `partId`, nao o `attachmentId`: a API renova o
        // segundo a cada `messages.get`, entao o upsert nunca casava e cada
        // re-sincronizacao inseria o anexo de novo (84.790 linhas para 245 e-mails).
        const attachmentResult = await supabase.from("email_attachments").upsert({ email_message_id: messageResult.data.id, gmail_attachment_id: attachment.attachmentId, gmail_part_id: attachment.partId, filename: attachment.filename, mime_type: attachment.mimeType, size_bytes: attachment.size }, { onConflict: "email_message_id,gmail_part_id" });
        if (attachmentResult.error) throw new Error(`Failed to persist attachment ${attachment.attachmentId}`);
      }

      if (!localThread.contact_id) {
        const contactEmail = isOutbound ? to[0]?.address : from.address;
        if (contactEmail) {
          const contactResult = await supabase.from("contacts").select("id").ilike("email", contactEmail).maybeSingle();
          if (contactResult.data?.id) await supabase.from("email_threads").update({ contact_id: contactResult.data.id }).eq("gmail_account_id", accountId).eq("id", localThread.id);
        }
      }
      results.push({ id: message.id, threadId: message.threadId, subject });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (isGmailMessageGone(error)) {
        log.warn(`Mensagem ${messageId} nao existe mais no Gmail; cursor pode avancar`, { messageId });
        ausentes.push({ id: messageId });
        continue;
      }
      log.error(`Error syncing message ${messageId}`, { error: errorMessage });
      failed.push({ id: messageId, error: errorMessage });
    }
  }

  await reconcileEmailThreads(supabase, accountId, [...affectedLocalThreadIds]);
  // Account-level status/backoff is committed by the caller, which owns the
  // sync claim and its updated_at fencing token. Updating gmail_accounts here
  // would invalidate that token and could let a stale worker overwrite a newer
  // success after a partial message failure.
  return { synced: results.length, failed: failed.length, failures: failed, messages: results, ausentes: ausentes.length };
}

const GMAIL_MESSAGES_MAX_PAGES = 100;

export async function syncMessages(supabase: SupabaseClient, accountId: string, accessToken: string, log: Logger, query = "", maxResults = 50) {
  const totals = {
    synced: 0, failed: 0,
    failures: [] as Array<{ id: string; error: string }>,
    messages: [] as Array<{ id: string; threadId: string; subject: string }>,
  };
  const seenPageTokens = new Set<string>();
  let pageToken: string | undefined;
  let pages = 0;
  do {
    const params = new URLSearchParams({ maxResults: String(maxResults) });
    if (query) params.set("q", query);
    if (pageToken) params.set("pageToken", pageToken);
    const listData = await gmailFetch<GmailMessageList>(accessToken, `/messages?${params.toString()}`);
    const result = await syncMessageIds(supabase, accountId, accessToken, log, (listData.messages || []).map(message => message.id));
    totals.synced += result.synced;
    totals.failed += result.failed;
    totals.failures.push(...result.failures);
    totals.messages.push(...result.messages);
    pages += 1;
    if (listData.nextPageToken) {
      if (seenPageTokens.has(listData.nextPageToken)) throw new Error("Gmail messages sync received a repeated page token");
      seenPageTokens.add(listData.nextPageToken);
    }
    pageToken = listData.nextPageToken;
    if (pageToken && pages >= GMAIL_MESSAGES_MAX_PAGES) throw new Error("Gmail messages sync exceeded the safe pagination limit");
  } while (pageToken);
  return { ...totals, pages };
}

export type GmailHistoryResetOutcome = "reset" | "conflict";

// Reset do cursor por history 404 com compare-and-swap: só limpa se o
// history_id da linha ainda for o que o chamador leu. 0 linhas = outro fluxo
// já moveu o cursor → "conflict", sem sobrescrever o cursor novo.
export async function resetGmailHistoryCursor(supabase: SupabaseClient, accountId: string, historyIdLido: string): Promise<GmailHistoryResetOutcome> {
  const { data, error } = await supabase.from("gmail_accounts").update({
    sync_status: "pending",
    history_id: null,
    last_error: "History ID expired - full resync needed",
  }).eq("id", accountId).eq("history_id", historyIdLido).select("id");
  if (error) throw new Error("Failed to reset Gmail history cursor");
  return data && data.length > 0 ? "reset" : "conflict";
}

export async function runGmailFullSync(
  supabase: SupabaseClient,
  accountId: string,
  accessToken: string,
  log: Logger,
  query = "in:inbox",
  maxResults = 50,
  claim?: GmailSyncClaim,
) {
  const result = await syncMessages(supabase, accountId, accessToken, log, query, maxResults);
  if (result.failed > 0) {
    const previousErrorCount = Math.max(0, claim?.errorCount ?? 0);
    await recordGmailAccountFailure(
      supabase,
      accountId,
      new Error(`${result.failed} mensagens falharam na sincronização`),
      previousErrorCount + 1,
      previousErrorCount,
      claim,
    );
    return result;
  }
  const profile = await gmailFetch<{ historyId?: string }>(accessToken, "/profile");
  if (!profile.historyId) throw new Error("Gmail profile response missing historyId");
  let updateQuery = supabase.from("gmail_accounts").update({
    sync_status: "synced", history_id: profile.historyId,
    last_sync_at: new Date().toISOString(), last_error: null,
    // sincronizar de novo zera a espera crescente das falhas transitórias
    error_count: 0, next_attempt_at: null,
  }).eq("id", accountId);
  if (claim) updateQuery = updateQuery.eq("updated_at", claim.updatedAt);
  const { data, error } = claim ? await updateQuery.select("id") : await updateQuery;
  if (error) throw new Error("Failed to persist Gmail sync cursor");
  if (claim && !data?.length) throw new Error("Gmail sync claim lost before full sync commit");
  return result;
}

// ── Classificação da falha de conta (R2/Gmail reauth) ──────────────────────
// O refresh recusado pelo Google (`invalid_grant`, `unauthorized_client`) ou o
// token revogado/expirado exigem RECONECTAR a conta — não é falha transitória.
// Essas contas passam a `sync_status = 'reauth_required'` (estado explícito que
// o front lê para dizer "reconecte"), e as demais falhas ficam em `error` com a
// contagem de tentativas. Qualquer sincronização bem-sucedida volta a gravar
// `synced` e limpa `last_error`.
export type GmailAccountFailure = "reauth_required" | "error";

export const GMAIL_REAUTH_MESSAGE = "Sessão do Gmail expirada — reconecte a conta";

const GMAIL_REAUTH_MARKERS = ["invalid_grant", "unauthorized_client", "expired or revoked", "revoked"];

export function isGmailReauthError(error: unknown): boolean {
  const message = (error instanceof Error ? error.message : String(error ?? "")).toLowerCase();
  return GMAIL_REAUTH_MARKERS.some(marker => message.includes(marker));
}

// `last_error` é exibido na interface: nunca leva token nem endereço/e-mail completo.
export function sanitizeGmailErrorMessage(raw: string): string {
  return String(raw ?? "")
    .replace(/[^\s@]+@[^\s@]+/g, "[email]")
    .replace(/\b(ya29\.[A-Za-z0-9._-]+|1\/\/[A-Za-z0-9._-]+)\b/g, "[token]")
    .slice(0, 200);
}

export async function recordGmailAccountFailure(
  supabase: SupabaseClient,
  accountId: string,
  error: unknown,
  attempts: number,
  previousErrorCount = Math.max(0, attempts - 1),
  claim?: GmailSyncClaim,
): Promise<GmailAccountFailure> {
  const status: GmailAccountFailure = isGmailReauthError(error) ? "reauth_required" : "error";
  const detail = sanitizeGmailErrorMessage(error instanceof Error ? error.message : String(error ?? ""));
  const base = status === "reauth_required"
    ? GMAIL_REAUTH_MESSAGE
    : `${Math.max(1, attempts)} tentativa(s) de sincronização falharam`;
  const lastError = detail && !base.includes(detail) ? `${base}: ${detail}` : base;
  const failureCount = Number.isFinite(previousErrorCount)
    ? Math.max(0, Math.floor(previousErrorCount)) + 1
    : 1;
  const failureState = status === "reauth_required"
    ? { sync_status: status, last_error: lastError, next_attempt_at: null }
    : {
      sync_status: status,
      last_error: lastError,
      error_count: failureCount,
      next_attempt_at: gmailNextAttemptAt(failureCount),
    };
  let updateQuery = supabase.from("gmail_accounts")
    .update({ ...failureState, last_sync_at: new Date().toISOString() })
    .eq("id", accountId);
  if (claim) updateQuery = updateQuery.eq("updated_at", claim.updatedAt);
  const { data, error: updateError } = claim ? await updateQuery.select("id") : await updateQuery;
  if (updateError) throw new Error("Failed to record Gmail account failure state");
  if (claim && !data?.length) throw new Error("Gmail sync claim lost before failure state commit");
  return status;
}
