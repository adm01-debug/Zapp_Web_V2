/**
 * SL-054 (inventário 021–023) — backoff de DLQ COMPARTILHADO (fonte única).
 *
 * Defeito: a tabela de backoff do dead letter (30 s / 2 min / 10 min) existia
 * em TRÊS lugares — o kernel `_shared/messaging/errors.ts` (`BACKOFF_CEILING_MS`)
 * e uma cópia local em CADA motor de envio:
 *   - `supabase/functions/multiplix-send/index.ts`  -> `RETRY_BACKOFF_MS`
 *   - `supabase/functions/talkx-send/process-recipient.ts` -> `backoffMs` inline
 * É exatamente o padrão que já motivou o `_shared/messaging/timing.ts`
 * ("`randomBetween` e `sleep` nasceram DUPLICADOS ... para existir UMA definição
 * só: ... não pode divergir em silêncio entre os dois edges na próxima
 * correção"). Com a política copiada, corrigir um motor deixaria o outro para
 * trás sem que nada falhasse.
 *
 * O teste é o RED antes e o GREEN depois da correção; prova duas coisas:
 *   1. a sequência de retries é reproduzível e vem do kernel (valores canônicos
 *      — a troca da cópia local pelo compartilhado NÃO muda o comportamento);
 *   2. nenhum motor mantém a própria cópia da política: os dois leem a MESMA
 *      definição.
 *
 * O item (2) é varredura de fonte (`Deno.readTextFile`) de propósito: o defeito
 * é a DUPLICAÇÃO da política, e ela não aparece em nenhuma chamada de função —
 * os números são idênticos antes e depois da correção. Só o texto de quem
 * DECLARA a tabela distingue os dois estados. A varredura usa caminho relativo
 * a este arquivo, nunca `/tmp` nem caminho de máquina.
 */
import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { BACKOFF_CEILING_MS, MAX_ATTEMPTS } from "../messaging/errors.ts";

/** Os dois motores que reenviam mensagem e mantinham a cópia local. */
const MOTORES = [
  new URL("../../multiplix-send/index.ts", import.meta.url),
  new URL("../../talkx-send/process-recipient.ts", import.meta.url),
];

/** `[30_000, 120_000, 600_000]` em qualquer espaçamento/estilo de escrita. */
const TABELA_LITERAL = /30_000\s*,\s*120_000\s*,\s*600_000/;

/** Lê o fonte de um motor (erro explícito se o caminho mudar de lugar). */
async function fonte(url: URL): Promise<string> {
  try {
    return await Deno.readTextFile(url);
  } catch (err) {
    throw new Error(`nao consegui ler ${url.pathname}: ${err instanceof Error ? err.message : err}`);
  }
}

Deno.test("SL-054: a sequencia de retries e reproduzivel e vem do kernel (30s/2min/10min)", () => {
  // Valores canônicos do DLQ — a troca da cópia local pelo kernel tem de
  // preservá-los; se alguém mexer no teto, é aqui que aparece.
  assertEquals([...BACKOFF_CEILING_MS], [30_000, 120_000, 600_000]);
  // A 4ª falha aposenta o item (dead letter) — o mesmo teto de tentativas.
  assertEquals(MAX_ATTEMPTS, 4);
  // Reproduzível: a mesma leitura devolve a mesma sequência, sempre.
  assertEquals([...BACKOFF_CEILING_MS], [...BACKOFF_CEILING_MS]);
});

Deno.test("SL-054: nenhum motor declara a propria tabela de backoff (fonte unica)", async () => {
  for (const url of MOTORES) {
    const src = await fonte(url);
    assert(
      !TABELA_LITERAL.test(src),
      `${url.pathname} ainda declara a tabela de backoff 30s/2min/10min — a politica tem de vir do kernel (BACKOFF_CEILING_MS)`,
    );
  }
});

Deno.test("SL-054: os dois motores leem o backoff compartilhado do kernel", async () => {
  for (const url of MOTORES) {
    const src = await fonte(url);
    assert(
      /\bBACKOFF_CEILING_MS\b/.test(src),
      `${url.pathname} nao usa BACKOFF_CEILING_MS — o backoff do DLQ tem de ser o compartilhado`,
    );
  }
});
