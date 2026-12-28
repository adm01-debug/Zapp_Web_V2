// Mídia recebida que não ficou guardada no Storage.
//
// De setembro a dezembro de 2026 o bucket recusou todo documento recebido e ninguém soube: o erro
// só ia para o log e a mensagem ficava com o link temporário do WhatsApp, que vence em semanas.
// Aqui a falha deixa rastro em dois lugares:
//   * `messages.media_meta.arquivo` = { status: 'nao_guardado', motivo, em } — sem nome, telefone
//     nem conteúdo;
//   * um aviso por dia para cada administrador, com a contagem do dia, que cresce no mesmo aviso.
// Nada aqui derruba o webhook: a mensagem já está gravada.
import { isRecord } from "./evolution-helpers.ts";
import type { EvolutionDbClient } from "./evolution-types.ts";

/** Chave dentro de `messages.media_meta`. */
export const STORED_FILE_META_KEY = "arquivo";
export const NOT_STORED_STATUS = "nao_guardado";
const NOTIFICATION_TYPE = "media_not_stored";

export interface NotStoredMedia {
  connectionId: string;
  externalId: string;
  sender: "agent" | "contact";
  messageType: string;
  reason?: string;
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

async function notifyAdmins(supabase: EvolutionDbClient, now: Date): Promise<void> {
  const { day, startIso } = businessDay(now);
  const { count, error: countError } = await supabase.from("messages")
    .select("id", { count: "exact", head: true })
    .eq(`media_meta->${STORED_FILE_META_KEY}->>status`, NOT_STORED_STATUS)
    .gte("created_at", startIso);
  if (countError) throw new Error(`contagem: ${countError.code ?? "erro"}`);
  const total = Math.max(1, count ?? 1);

  const { data: admins, error: adminsError } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
  if (adminsError) throw new Error(`administradores: ${adminsError.code ?? "erro"}`);

  const dedupeKey = `media-not-stored:${day}`;
  for (const admin of (admins ?? []) as { user_id: string }[]) {
    const notice = { message: notStoredMessage(total), metadata: { day, count: total } };
    const { error } = await supabase.from("notifications").insert({
      user_id: admin.user_id,
      title: "Arquivos que não ficaram guardados",
      type: NOTIFICATION_TYPE,
      dedupe_key: dedupeKey,
      ...notice,
    });
    if (!error) continue;
    // 23505: o aviso de hoje já existe — só a contagem muda, sem avisar de novo.
    if (error.code !== "23505") throw new Error(`aviso: ${error.code ?? "erro"}`);
    const { error: updateError } = await supabase.from("notifications").update(notice)
      .eq("user_id", admin.user_id).eq("dedupe_key", dedupeKey);
    if (updateError) throw new Error(`aviso: ${updateError.code ?? "erro"}`);
  }
}

/** Marca a mensagem e avisa. Mensagem que já tem o arquivo guardado (reenvio do webhook) fica como está. */
export async function registerNotStoredMedia(
  supabase: EvolutionDbClient,
  media: NotStoredMedia,
  now: Date = new Date(),
): Promise<void> {
  try {
    const { data: row, error } = await supabase.from("messages").select("id, media_url, media_meta")
      .eq("whatsapp_connection_id", media.connectionId).eq("external_id", media.externalId).eq("sender", media.sender)
      .maybeSingle();
    if (error) throw new Error(`mensagem: ${error.code ?? "erro"}`);
    if (!row || (typeof row.media_url === "string" && row.media_url.includes("/storage/v1/"))) return;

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

    console.error(`[MEDIA] nao_guardado tipo=${media.messageType} motivo=${media.reason ?? "desconhecido"}`);
    await notifyAdmins(supabase, now);
  } catch (err) {
    console.error("[MEDIA] registro de arquivo nao guardado falhou:", err instanceof Error ? err.message : "erro");
  }
}
