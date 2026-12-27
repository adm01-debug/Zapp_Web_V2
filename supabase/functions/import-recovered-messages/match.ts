// Compara o que a cópia do outro canal tem com o que o Zapp tem, na mesma conversa. A cópia manda só
// horário, tipo e a assinatura do texto; o texto não precisa sair de lá para saber se algo faltou.
import { createHash } from "node:crypto";
import { isStoredMediaUrl } from "../_shared/media-not-stored.ts";

export interface CopyItem {
  source_id: string;
  created_at: string;
  message_type: string;
  text_hash: string;
  has_file?: boolean;
}

export interface StoredItem {
  id: string;
  created_at: string;
  message_type: string;
  content: string | null;
  media_url: string | null;
}

export interface MatchResult {
  /**
   * Mensagens que não estão no Zapp. `paired_ids` são as do Zapp, em volta do horário, que já casaram
   * com outra da cópia: quem grava não pode confundir o segundo "ok" com o primeiro.
   */
  missing: { source_id: string; paired_ids: string[] }[];
  /** Mensagens que estão, mas sem o arquivo, quando só há uma candidata possível. */
  without_file: { source_id: string; message_id: string }[];
  /** Sem o arquivo e com mais de uma candidata: uma pessoa decide. */
  doubtful: number;
}

export const EMPTY_HASH = textHash("");

export function textHash(text: string | null | undefined): string {
  return createHash("sha256").update((text ?? "").toLowerCase().replace(/\s+/g, "")).digest("hex");
}

const MINUTE = 60_000;
/** A cópia às vezes marca a chegada, não o envio. A função do banco usa a mesma folga. */
const SAME_TEXT = 30 * MINUTE;
/** Arquivos do mesmo tipo dentro desta janela podem ser trocados um pelo outro. */
const SAME_BURST = 20_000;

export function matchConversation(items: CopyItem[], stored: StoredItem[]): MatchResult {
  const copy = items.map((item) => ({ ...item, at: Date.parse(item.created_at) }));
  const ours = stored.map((item) => ({ ...item, at: Date.parse(item.created_at), hash: textHash(item.content) }));
  type Copy = typeof copy[number];
  type Ours = typeof ours[number];

  // A cópia não traz o identificador do WhatsApp: a identidade é texto, horário e posição. Do mais certo
  // para o menos certo; dentro de cada regra, o par mais próximo no tempo casa primeiro, para o "ok" das
  // 10h não ocupar o lugar do "ok" das 10h20.
  const rules: ((a: Copy, b: Ours, gap: number) => boolean)[] = [
    (a, b, gap) => a.text_hash !== EMPTY_HASH && a.text_hash === b.hash && gap <= SAME_TEXT,
    (a, b, gap) => a.message_type === b.message_type && gap <= 5_000,
    (_a, _b, gap) => gap <= 5_000,
    (a, b, gap) => a.message_type !== "text" && a.message_type === b.message_type && gap <= 15 * MINUTE,
  ];
  const pairOf = new Map<Copy, Ours>();
  const holderOf = new Map<Ours, Copy>();
  for (const rule of rules) {
    const options: { a: Copy; b: Ours; gap: number }[] = [];
    for (const a of copy) {
      if (pairOf.has(a)) continue;
      for (const b of ours) {
        const gap = Math.abs(a.at - b.at);
        if (!holderOf.has(b) && rule(a, b, gap)) options.push({ a, b, gap });
      }
    }
    options.sort((x, y) => x.gap - y.gap || x.a.at - y.a.at || x.b.at - y.b.at);
    const choices = new Map<Copy, Ours[]>();
    for (const { a, b } of options) choices.set(a, [...(choices.get(a) ?? []), b]);
    for (const { a, b } of options) {
      if (holderOf.has(b) || pairOf.has(a)) continue;
      holderOf.set(b, a);
      pairOf.set(a, b);
    }
    // Quem sobrou tenta de novo cedendo lugar: se quem ocupa o par ainda tem outro possível, troca. Sem
    // isso, uma mensagem que está no Zapp seria dada como perdida e entraria repetida.
    const settle = (a: Copy, seen: Set<Ours>): boolean => (choices.get(a) ?? []).some((b) => {
      if (seen.has(b)) return false;
      seen.add(b);
      const holder = holderOf.get(b);
      if (holder && !settle(holder, seen)) return false;
      holderOf.set(b, a);
      pairOf.set(a, b);
      return true;
    });
    for (const a of choices.keys()) if (!pairOf.has(a)) settle(a, new Set());
  }
  const pending = copy.filter((a) => !pairOf.has(a));

  const result: MatchResult = {
    missing: pending.map((a) => ({
      source_id: a.source_id,
      paired_ids: ours.filter((b) => holderOf.has(b) && Math.abs(a.at - b.at) <= SAME_TEXT).map((b) => b.id),
    })),
    without_file: [],
    doubtful: 0,
  };
  for (const [a, b] of pairOf) {
    if (!a.has_file || a.message_type === "text" || a.message_type !== b.message_type || isStoredMediaUrl(b.media_url)) continue;
    const near = (list: { at: number; message_type: string }[]) =>
      list.filter((x) => x.message_type === a.message_type && Math.abs(x.at - a.at) <= SAME_BURST).length;
    if (near(copy) === 1 && near(ours) === 1) result.without_file.push({ source_id: a.source_id, message_id: b.id });
    else result.doubtful += 1;
  }
  return result;
}
