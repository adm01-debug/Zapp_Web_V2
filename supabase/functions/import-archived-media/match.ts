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
  /** Mensagens que não estão no Zapp. */
  missing: string[];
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
/** Arquivos do mesmo tipo dentro desta janela podem ser trocados um pelo outro. */
const SAME_BURST = 20_000;

export function matchConversation(items: CopyItem[], stored: StoredItem[]): MatchResult {
  const copy = items.map((item) => ({ ...item, at: Date.parse(item.created_at) }));
  const ours = stored.map((item) => ({ ...item, at: Date.parse(item.created_at), hash: textHash(item.content), taken: false }));
  type Copy = typeof copy[number];
  type Ours = typeof ours[number];

  // Do mais certo para o menos certo. A cópia às vezes marca a chegada, não o envio, daí a folga.
  const rules: ((a: Copy, b: Ours, gap: number) => boolean)[] = [
    (a, b, gap) => a.text_hash !== EMPTY_HASH && a.text_hash === b.hash && gap <= 30 * MINUTE,
    (a, b, gap) => a.message_type === b.message_type && gap <= 5_000,
    (_a, _b, gap) => gap <= 5_000,
    (a, b, gap) => a.message_type !== "text" && a.message_type === b.message_type && gap <= 15 * MINUTE,
  ];
  const pairs: [Copy, Ours][] = [];
  let pending = copy;
  for (const rule of rules) {
    pending = pending.filter((a) => {
      let best: Ours | null = null;
      for (const b of ours) {
        if (b.taken || !rule(a, b, Math.abs(a.at - b.at))) continue;
        if (!best || Math.abs(a.at - b.at) < Math.abs(a.at - best.at)) best = b;
      }
      if (!best) return true;
      best.taken = true;
      pairs.push([a, best]);
      return false;
    });
  }

  const result: MatchResult = { missing: pending.map((a) => a.source_id), without_file: [], doubtful: 0 };
  for (const [a, b] of pairs) {
    if (!a.has_file || a.message_type === "text" || a.message_type !== b.message_type || isStoredMediaUrl(b.media_url)) continue;
    const near = (list: { at: number; message_type: string }[]) =>
      list.filter((x) => x.message_type === a.message_type && Math.abs(x.at - a.at) <= SAME_BURST).length;
    if (near(copy) === 1 && near(ours) === 1) result.without_file.push({ source_id: a.source_id, message_id: b.id });
    else result.doubtful += 1;
  }
  return result;
}
