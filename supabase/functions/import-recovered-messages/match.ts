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
  /**
   * Não se grava; vai para uma pessoa decidir. Ou falta uma e não dá para saber qual (há outra do mesmo
   * tipo a menos de 20 s, e só hora e tipo as separam), ou o mesmo texto já está na conversa segundos
   * antes ou depois, e pode ser a cópia que o registrou duas vezes.
   */
  missing_doubtful: { source_id: string; paired_ids: string[] }[];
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
  /** Pares feitos pelo texto, que identifica; os demais são só por hora e tipo. */
  const byText = new Set<Copy>();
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
    for (const { a, b } of options) {
      const known = choices.get(a);
      if (known) known.push(b); else choices.set(a, [b]);
    }
    for (const { a, b } of options) {
      if (holderOf.has(b) || pairOf.has(a)) continue;
      holderOf.set(b, a);
      pairOf.set(a, b);
    }
    // Quem sobrou tenta de novo cedendo lugar: se quem ocupa o par ainda tem outro possível, troca. Sem
    // isso, uma mensagem que está no Zapp seria dada como perdida e entraria repetida.
    const settle = (start: Copy) => {
      const wantedBy = new Map<Ours, Copy>();
      const queue = [start];
      for (const a of queue) {
        for (const b of choices.get(a) ?? []) {
          if (wantedBy.has(b)) continue;
          wantedBy.set(b, a);
          const holder = holderOf.get(b);
          if (holder) { queue.push(holder); continue; }
          for (let free: Ours | undefined = b; free;) {
            const taker: Copy = wantedBy.get(free)!;
            const left = pairOf.get(taker);
            holderOf.set(free, taker);
            pairOf.set(taker, free);
            free = left;
          }
          return;
        }
      }
    };
    for (const a of choices.keys()) if (!pairOf.has(a)) settle(a);
    if (rule === rules[0]) for (const a of pairOf.keys()) byText.add(a);
  }
  const pending = copy.filter((a) => !pairOf.has(a));

  const describe = (a: Copy) => ({
    source_id: a.source_id,
    paired_ids: ours.filter((b) => holderOf.has(b) && Math.abs(a.at - b.at) <= SAME_TEXT).map((b) => b.id),
  });
  // Se a vizinha também falta, ou foi reconhecida por um texto diferente, não há dúvida.
  const unsure = (a: Copy) => copy.some((x) =>
    x !== a && x.message_type === a.message_type && Math.abs(x.at - a.at) <= SAME_BURST && pairOf.has(x) && (!byText.has(x) || x.text_hash === a.text_hash));
  const result: MatchResult = {
    missing: pending.filter((a) => !unsure(a)).map(describe),
    missing_doubtful: pending.filter(unsure).map(describe),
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
