// Mídia recebida que não ficou guardada no Storage.
//
// De setembro a dezembro de 2026 o bucket recusou todo documento recebido e ninguém soube: o erro
// só ia para o log e a mensagem ficava com o link temporário do WhatsApp, que vence em semanas.
// Aqui a falha deixa rastro em dois lugares:
//   * `messages.media_meta.arquivo` = { status: 'nao_guardado', motivo, em } — sem nome, telefone
//     nem conteúdo;
//   * um aviso por dia para cada administrador, com a contagem do dia, que cresce no mesmo aviso.
// Arquivo grande demais tem aviso próprio, na hora, para os administradores e para quem atende o
// contato, com o nome do arquivo: é preciso pedir ao cliente de outro jeito.
// Nada aqui derruba o webhook: a mensagem já está gravada.
import { isRecord } from "./evolution-helpers.ts";
import type { EvolutionDbClient } from "./evolution-types.ts";

/** Chave dentro de `messages.media_meta`. */
export const STORED_FILE_META_KEY = "arquivo";
export const NOT_STORED_STATUS = "nao_guardado";
const NOTIFICATION_TYPE = "media_not_stored";

/** A mensagem no banco: conexão + identificador do WhatsApp + direção (índice único real). */
export interface MediaMessageRef {
  connectionId: string;
  externalId: string;
  sender: "agent" | "contact";
}

export interface NotStoredMedia extends MediaMessageRef {
  messageType: string;
  reason?: string;
  /** Só no recebimento: quem mandou o quê, e quem atende (perfil), para o aviso de arquivo grande. */
  received?: { contactId: string; contactName?: string | null; assignedTo?: string | null; fileName?: string | null; bytes?: number };
}

/** Motivos que tentar de novo não resolve: o arquivo passa do que o Zapp ou o Storage aceita. */
const TOO_LARGE_REASONS = new Set(["arquivo_grande", "arquivo_acima_do_limite", "armazenamento_recusou_413"]);

/** Endereço do nosso Storage, e não o link temporário do WhatsApp. */
export function isStoredMediaUrl(url: unknown): url is string {
  return typeof url === "string" && url.includes("/storage/v1/");
}

/** `media_meta` sem a marca de não guardado; o resto fica como está. */
export function withoutNotStoredMark(meta: unknown): Record<string, unknown> {
  if (!isRecord(meta)) return {};
  const { [STORED_FILE_META_KEY]: _mark, ...rest } = meta;
  return rest;
}

function selectMessage(supabase: EvolutionDbClient, ref: MediaMessageRef) {
  return supabase.from("messages").select("id, media_url, media_meta")
    .eq("whatsapp_connection_id", ref.connectionId).eq("external_id", ref.externalId).eq("sender", ref.sender)
    .maybeSingle();
}

/**
 * O servidor do WhatsApp repete o aviso da mesma mensagem. Se a repetição não conseguir guardar o
 * arquivo, vale o endereço que a primeira já guardou — a gravação da mensagem troca `media_url`
 * pelo que receber. Falha de leitura devolve null: segue como se não houvesse arquivo.
 */
export async function findStoredMediaUrl(supabase: EvolutionDbClient, ref: MediaMessageRef): Promise<string | null> {
  try {
    const { data: row, error } = await selectMessage(supabase, ref);
    return !error && row && isStoredMediaUrl(row.media_url) ? row.media_url : null;
  } catch {
    return null;
  }
}

/** O arquivo ficou guardado: tira a marca de uma tentativa anterior e garante o endereço. */
export async function confirmStoredMedia(supabase: EvolutionDbClient, ref: MediaMessageRef, url: string): Promise<void> {
  try {
    const { data: row, error } = await selectMessage(supabase, ref);
    if (error) throw new Error(`mensagem: ${error.code ?? "erro"}`);
    if (!row) return;
    const marked = isRecord(row.media_meta) && STORED_FILE_META_KEY in row.media_meta;
    if (!marked && isStoredMediaUrl(row.media_url)) return;
    const { error: updateError } = await supabase.from("messages").update({
      ...(isStoredMediaUrl(row.media_url) ? {} : { media_url: url }),
      ...(marked ? { media_meta: withoutNotStoredMark(row.media_meta) } : {}),
    }).eq("id", row.id);
    if (updateError) throw new Error(`mensagem: ${updateError.code ?? "erro"}`);
  } catch (err) {
    console.error("[MEDIA] confirmacao de arquivo guardado falhou:", err instanceof Error ? err.message : "erro");
  }
}

/** Dia no fuso da empresa (UTC-3, sem horário de verão): `yyyy-mm-dd` e o início em UTC. */
export function businessDay(now: Date): { day: string; startIso: string } {
  const day = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return { day, startIso: `${day}T03:00:00.000Z` };
}

export function notStoredMessage(count: number): string {
  return count === 1
    ? "Hoje, 1 arquivo recebido ou enviado pelo WhatsApp não ficou guardado no Zapp. O link do WhatsApp vence em poucas semanas."
    : `Hoje, ${count} arquivos recebidos ou enviados pelo WhatsApp não ficaram guardados no Zapp. O link do WhatsApp vence em poucas semanas.`;
}

async function adminUserIds(supabase: EvolutionDbClient): Promise<string[]> {
  const { data, error } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
  if (error) throw new Error(`administradores: ${error.code ?? "erro"}`);
  return ((data ?? []) as { user_id: string }[]).map((admin) => admin.user_id);
}

export function largeFileMessage({ fileName, bytes, contactName }: NonNullable<NotStoredMedia["received"]>): string {
  const size = bytes ? ` (${Math.ceil(bytes / 1048576)} MB)` : "";
  return `O arquivo ${fileName ? `"${fileName}"` : "recebido"}${size}${contactName ? `, de ${contactName},` : ""} é grande demais e não ficou guardado no Zapp. ` +
    "Baixe pelo celular ou peça ao cliente por outro caminho, como e-mail ou link.";
}

/** Avisa na hora quem pode pedir o arquivo de novo. Repetição do mesmo aviso do servidor não avisa outra vez. */
async function notifyLargeFile(supabase: EvolutionDbClient, media: NotStoredMedia, received: NonNullable<NotStoredMedia["received"]>): Promise<void> {
  const recipients = new Set(await adminUserIds(supabase));
  if (received.assignedTo) {
    const { data, error } = await supabase.from("profiles").select("user_id").eq("id", received.assignedTo).maybeSingle();
    if (error) console.error(`[MEDIA] atendente do aviso: ${error.code ?? "erro"}`);
    else if (data?.user_id) recipients.add(data.user_id as string);
  }
  for (const userId of recipients) {
    const { error } = await supabase.from("notifications").insert({
      user_id: userId,
      title: "Arquivo grande demais para o Zapp",
      type: NOTIFICATION_TYPE,
      dedupe_key: `large-file:${media.connectionId}:${media.externalId}`,
      message: largeFileMessage(received),
      metadata: { contact_id: received.contactId, contact_name: received.contactName ?? null },
    });
    if (error && error.code !== "23505") throw new Error(`aviso: ${error.code ?? "erro"}`);
  }
}

async function notifyAdmins(supabase: EvolutionDbClient, now: Date): Promise<void> {
  const { day, startIso } = businessDay(now);
  const { count, error: countError } = await supabase.from("messages")
    .select("id", { count: "exact", head: true })
    .eq(`media_meta->${STORED_FILE_META_KEY}->>status`, NOT_STORED_STATUS)
    .not("media_url", "like", "%/storage/v1/%")
    .gte("created_at", startIso);
  if (countError) throw new Error(`contagem: ${countError.code ?? "erro"}`);
  const total = Math.max(1, count ?? 1);

  const dedupeKey = `media-not-stored:${day}`;
  for (const userId of await adminUserIds(supabase)) {
    const notice = { message: notStoredMessage(total), metadata: { day, count: total } };
    const { error } = await supabase.from("notifications").insert({
      user_id: userId,
      title: "Arquivos que não ficaram guardados",
      type: NOTIFICATION_TYPE,
      dedupe_key: dedupeKey,
      ...notice,
    });
    if (!error) continue;
    // 23505: o aviso de hoje já existe — só a contagem muda, sem avisar de novo.
    if (error.code !== "23505") throw new Error(`aviso: ${error.code ?? "erro"}`);
    const { error: updateError } = await supabase.from("notifications").update(notice)
      .eq("user_id", userId).eq("dedupe_key", dedupeKey);
    if (updateError) throw new Error(`aviso: ${updateError.code ?? "erro"}`);
  }
}

/**
 * Só marca a mensagem. Devolve false se não havia o que marcar: a mensagem já tem o arquivo guardado
 * (reenvio do webhook) ou não existe. Arquivo grande é marcado ANTES de tentar guardar — se a função
 * cair no meio, a marca é o que resta.
 */
export async function markNotStored(
  supabase: EvolutionDbClient,
  media: NotStoredMedia,
  now: Date = new Date(),
): Promise<boolean> {
  try {
    const { data: row, error } = await selectMessage(supabase, media);
    if (error) throw new Error(`mensagem: ${error.code ?? "erro"}`);
    if (!row || isStoredMediaUrl(row.media_url)) return false;

    const meta = isRecord(row.media_meta) ? row.media_meta : {};
    const { error: markError } = await supabase.from("messages").update({
      media_meta: {
        ...meta,
        [STORED_FILE_META_KEY]: {
          status: NOT_STORED_STATUS,
          motivo: media.reason ?? "desconhecido",
          em: now.toISOString(),
        },
      },
    }).eq("id", row.id);
    if (markError) throw new Error(`marca: ${markError.code ?? "erro"}`);
    return true;
  } catch (err) {
    console.error("[MEDIA] registro de arquivo nao guardado falhou:", err instanceof Error ? err.message : "erro");
    return false;
  }
}

/** Marca a mensagem e avisa os administradores; arquivo grande avisa também quem atende. */
export async function registerNotStoredMedia(
  supabase: EvolutionDbClient,
  media: NotStoredMedia,
  now: Date = new Date(),
): Promise<void> {
  if (!(await markNotStored(supabase, media, now))) return;
  console.error(`[MEDIA] nao_guardado tipo=${media.messageType} motivo=${media.reason ?? "desconhecido"}`);
  try {
    if (media.received && TOO_LARGE_REASONS.has(media.reason ?? "")) await notifyLargeFile(supabase, media, media.received);
    else await notifyAdmins(supabase, now);
  } catch (err) {
    console.error("[MEDIA] aviso de arquivo nao guardado falhou:", err instanceof Error ? err.message : "erro");
  }
}
