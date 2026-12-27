// Mensagem de quem chega só com o identificador interno do WhatsApp (LID), sem telefone. Sem telefone
// não há contato, e a conversa certa não pode ser adivinhada. A mensagem inteira espera em
// `webhook_failures.replay_payload` (tabela que só o servidor lê) e entra na conversa, na hora
// original, assim que um aviso trouxer o LID junto do telefone. O identificador da mensagem é o do
// WhatsApp: se o servidor reenviar a mesma com o telefone, nada duplica.
import { isRecord, normalizePhone } from "./evolution-helpers.ts";
import type { EvolutionDbClient } from "./evolution-types.ts";
import {
  buildDeadLetterSnapshot, type HeldLidArgs, recordWebhookFailure, WEBHOOK_DEAD_LETTER_ENDPOINT,
} from "./webhook-dead-letter.ts";

export const HELD_REASON = "remetente so com identificador interno, sem telefone";

/** Pares já confirmados nesta instância da função: evita uma gravação por mensagem recebida. */
const learned = new Map<string, string>();
const LEARNED_LIMIT = 5_000;

const PAGE_SIZE = 50;
const MAX_PAGES = 40;

export interface DeliveryResult {
  /** Linhas da espera entregues nesta passada. */
  ids: string[];
  /** Algo ficou para trás: a próxima vez tem de tentar de novo. */
  failed: boolean;
}

export function isHeldMessage(value: unknown): value is HeldLidArgs {
  return isRecord(value) && ["p_lid", "p_connection_id", "p_external_id", "p_content", "p_message_type", "p_created_at"]
    .every((field) => typeof value[field] === "string" && value[field] !== "");
}

/** Telefone de um LID, quando outro aviso já trouxe os dois. */
export async function phoneFromKnownLid(supabase: EvolutionDbClient, lid: string | null | undefined): Promise<string | null> {
  if (!lid?.endsWith("@lid")) return null;
  try {
    const { data: known, error } = await supabase.from("contact_identity_map").select("jid").eq("lid", lid).maybeSingle();
    if (error) console.warn("[LID] contact_identity_map:", error.code ?? "erro");
    return !error && typeof known?.jid === "string" ? normalizePhone(known.jid) : null;
  } catch (err) {
    console.warn("[LID] contact_identity_map:", err instanceof Error ? err.message : "erro");
    return null;
  }
}

/** Guarda a mensagem inteira. O servidor repete o aviso: a segunda cópia não cria outra linha. */
export async function holdLidMessage(supabase: EvolutionDbClient, instance: string, held: HeldLidArgs): Promise<boolean> {
  // Se este LID já tinha sido aprendido aqui, a entrega precisa ser tentada de novo no próximo aviso.
  learned.delete(held.p_lid);
  const { data: already, error } = await supabase.from("webhook_failures").select("id")
    .eq("endpoint", WEBHOOK_DEAD_LETTER_ENDPOINT).eq("external_id", held.p_external_id).limit(1).maybeSingle();
  if (!error && already) return true;
  return await recordWebhookFailure(supabase, {
    externalId: held.p_external_id, eventType: "messages.upsert", instance, errorMessage: HELD_REASON,
    snapshot: buildDeadLetterSnapshot({
      event: "messages.upsert", instance, messageId: held.p_external_id, fromMe: false,
      messageType: held.p_message_type, messageTimestamp: held.p_created_at,
    }),
    replayArgs: held,
  });
}

/**
 * Entrega o que estava esperando por este LID. A linha só sai da espera depois de a mensagem estar
 * gravada; falha deixa tudo como está para a próxima vez. Nunca lança.
 */
export async function deliverHeldMessages(supabase: EvolutionDbClient, lid: string, phone: string): Promise<DeliveryResult> {
  const result: DeliveryResult = { ids: [], failed: false };
  const tried = new Set<string>();
  try {
    // De página em página até esvaziar; o que falhou não é tentado duas vezes na mesma passada.
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const { data: rows, error } = await supabase.from("webhook_failures").select("id, replay_payload")
        .eq("endpoint", WEBHOOK_DEAD_LETTER_ENDPOINT).eq("resolved", false).eq("replay_payload->>p_lid", lid)
        .order("error_at", { ascending: true }).limit(PAGE_SIZE + tried.size);
      if (error) throw new Error(error.code ?? "erro");
      const pending = ((rows ?? []) as { id: string; replay_payload: unknown }[]).filter((row) => !tried.has(row.id));
      if (pending.length === 0) break;
      for (const row of pending) {
        tried.add(row.id);
        if (!isHeldMessage(row.replay_payload)) continue;
        const { p_lid: _lid, ...args } = row.replay_payload;
        const { error: ingestError } = await supabase.rpc("ingest_inbound_message", { ...args, p_phone: phone });
        if (ingestError) {
          console.error("[LID] entrega falhou:", ingestError.code ?? "erro");
          result.failed = true;
          continue;
        }
        const { error: doneError } = await supabase.from("webhook_failures")
          .update({ resolved: true, resolved_at: new Date().toISOString() }).eq("id", row.id);
        if (doneError) { console.error("[LID] entregue, mas continua na lista:", doneError.code ?? "erro"); result.failed = true; }
        result.ids.push(row.id);
      }
    }
    if (result.ids.length > 0) console.log(`[LID] ${result.ids.length} mensagem(ns) entregue(s) ao contato`);
  } catch (err) {
    console.error("[LID] busca do que espera falhou:", err instanceof Error ? err.message : "erro");
    result.failed = true;
  }
  return result;
}

/**
 * Aprende que este LID é deste telefone e entrega o que estava esperando por ele. Nunca lança: a
 * mensagem que está chegando não pode se perder por causa disto. O par só conta como aprendido quando
 * nada ficou para trás, senão o próximo aviso tenta de novo.
 */
export async function learnLid(supabase: EvolutionDbClient, lid: string, phone: string): Promise<void> {
  if (learned.get(lid) === phone) return;
  try {
    const { error } = await supabase.from("contact_identity_map").upsert(
      { lid, jid: `${phone}@s.whatsapp.net`, last_seen: new Date().toISOString(), source: "evolution-go" },
      { onConflict: "lid", ignoreDuplicates: false },
    );
    if (error) { console.warn("[LID] par nao gravado:", error.code ?? "erro"); return; }
    const { failed } = await deliverHeldMessages(supabase, lid, phone);
    if (failed) return;
    if (learned.size >= LEARNED_LIMIT) learned.clear();
    learned.set(lid, phone);
  } catch (err) {
    console.error("[LID] aprendizado falhou:", err instanceof Error ? err.message : "erro");
  }
}

/** Só para teste. */
export function forgetLearnedLids(): void {
  learned.clear();
}
