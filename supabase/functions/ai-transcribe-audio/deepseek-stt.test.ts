import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { deepSeekAceita, DEEPSEEK_ASR_ENDPOINT, dividirOggOpus } from "./deepseek-stt.ts";
import { handleTranscribeAudio, type TranscribeAudioDeps } from "./index.ts";

/** Ogg sintético: 2 páginas de cabeçalho e uma página por segundo de áudio. */
function oggDe(segundos: number): Uint8Array {
  const pagina = (n: number, granule: number, corpo: number[], tipo: number) => {
    const b = new Uint8Array(28 + corpo.length);
    b.set([0x4f, 0x67, 0x67, 0x53, 0, tipo]);
    const v = new DataView(b.buffer);
    v.setBigInt64(6, BigInt(granule), true);
    v.setUint32(14, 7, true);
    v.setUint32(18, n, true);
    b[26] = 1;
    b[27] = corpo.length;
    b.set(corpo, 28);
    return [...b];
  };
  const tudo = [...pagina(0, 0, [1], 2), ...pagina(1, 0, [2], 0)];
  for (let s = 1; s <= segundos; s++) tudo.push(...pagina(s + 1, s * 48_000, [s % 251], s === segundos ? 4 : 0));
  return new Uint8Array(tudo);
}
const PAGINA = 29;

Deno.test("áudio curto ou irreconhecível não é dividido", () => {
  const curto = oggDe(60);
  assertEquals(dividirOggOpus(curto), [curto]);
  const lixo = new Uint8Array([1, 2, 3]);
  assertEquals(dividirOggOpus(lixo), [lixo]);
});

Deno.test("áudio longo vira partes válidas, sem perder nem repetir página", () => {
  const partes = dividirOggOpus(oggDe(300));
  assertEquals(partes.length, 3);
  const corpos: number[] = [];
  for (const parte of partes) {
    const v = new DataView(parte.buffer);
    const total = parte.length / PAGINA;
    assertEquals([parte[28], parte[PAGINA + 28]], [1, 2]); // cabeçalhos em toda parte
    for (let n = 0; n < total; n++) {
      assertEquals(v.getUint32(n * PAGINA + 18, true), n);
      if (n >= 2) corpos.push(parte[n * PAGINA + 28]);
    }
    assertEquals(v.getBigInt64(2 * PAGINA + 6, true), 48_000n); // tempo recomeça do zero
    assert(v.getBigInt64((total - 1) * PAGINA + 6, true) <= 110n * 48_000n);
    assertEquals(parte[(total - 1) * PAGINA + 5] & 4, 4);
  }
  assertEquals(corpos, Array.from({ length: 300 }, (_, i) => (i + 1) % 251));
});

Deno.test("só Ogg e WAV vão ao DeepSeek", () => {
  assertEquals(["audio/ogg", "audio/wav", "audio/mpeg", "audio/mp4", "audio/webm"].map(deepSeekAceita), [
    true, true, false, false, false,
  ]);
});

function cenario(respostas: Record<string, () => Response>, chaves: string[], audio = oggDe(3), tipo = "audio/ogg") {
  const urls: string[] = [];
  const estados: (string | null | undefined)[] = [];
  const deps: TranscribeAudioDeps = {
    authorize: () => Promise.resolve({ kind: "service", userId: null }),
    rateLimit: () => ({ allowed: true }),
    clientIp: "127.0.0.1",
    env: (k) => (chaves.includes(k) ? "chave" : undefined),
    loadTranscription: () => Promise.resolve(null),
    saveTranscription: (_id: string, w: { status?: string | null }) => {
      estados.push(w.status);
      return Promise.resolve(true);
    },
    downloadAudio: () => Promise.resolve({ buffer: audio.buffer as ArrayBuffer, contentType: tipo }),
    fetch: ((u: RequestInfo | URL) => {
      urls.push(String(u));
      const chave = Object.keys(respostas).find((k) => String(u).includes(k))!;
      return Promise.resolve(respostas[chave]());
    }) as typeof fetch,
  };
  const chamar = (cabecalhos: Record<string, string> = {}) =>
    handleTranscribeAudio(
      new Request("https://edge.test/ai-transcribe-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cabecalhos },
        body: JSON.stringify({
          audioUrl: "https://local.test/storage/v1/object/public/whatsapp-media/audio.ogg",
          messageId: "11111111-1111-4111-8111-111111111111",
        }),
      }),
      deps,
    );
  return { chamar, urls, estados };
}
const OK = () => Response.json({ text: "bom dia", duration_ms: 3000 });

Deno.test("DeepSeek é o principal: transcreve sem chamar os outros", async () => {
  const c = cenario({ "deepseek": OK }, ["DEEPSEEK_API_KEY", "ELEVENLABS_API_KEY", "OPENROUTER_API_KEY"]);
  const r = await c.chamar();
  assertEquals([r.status, (await r.json()).transcription], [200, "bom dia"]);
  assertEquals(c.urls, [DEEPSEEK_ASR_ENDPOINT]);
  assertEquals(c.estados, ["processing", "completed"]);
});

Deno.test("instabilidade do DeepSeek deixa a mensagem para nova tentativa", async () => {
  const c = cenario({ "deepseek": () => new Response("x", { status: 503 }) }, ["DEEPSEEK_API_KEY", "ELEVENLABS_API_KEY"]);
  assertEquals((await c.chamar()).status, 502);
  assertEquals(c.urls.length, 1);
  assertEquals(c.estados.at(-1), "failed");
});

Deno.test("credencial recusada no DeepSeek segue para o provedor anterior", async () => {
  const c = cenario(
    { "deepseek": () => new Response("x", { status: 401 }), "elevenlabs": () => Response.json({ text: "oi" }) },
    ["DEEPSEEK_API_KEY", "ELEVENLABS_API_KEY"],
  );
  assertEquals((await c.chamar()).status, 200);
  assertEquals(c.urls.length, 2);
});

Deno.test("sem outro provedor, recusa é estado terminal", async () => {
  const c = cenario({ "deepseek": () => new Response("x", { status: 401 }) }, ["DEEPSEEK_API_KEY"]);
  assertEquals((await c.chamar()).status, 500);
  assertEquals(c.estados.at(-1), "unavailable");
});

// ─── Retomada dos áudios antigos: só DeepSeek, e o defeito do áudio fica no áudio ───
const RETOMADA = { "x-transcricao-retomada": "1" };
const TODAS = ["DEEPSEEK_API_KEY", "ELEVENLABS_API_KEY", "OPENROUTER_API_KEY"];

Deno.test("retomada devolve a duração, que é a base do teto de gasto", async () => {
  const c = cenario({ "deepseek": OK }, TODAS);
  assertEquals((await (await c.chamar(RETOMADA)).json()).audio_seconds, 3);
  assertEquals("audio_seconds" in await (await c.chamar()).json(), false, "a resposta de sempre não muda");
});

Deno.test("retomada nunca usa outro serviço, e o áudio recusado sai da busca", async () => {
  for (const recusa of [
    () => new Response("bad audio", { status: 400 }),
    () => new Response("blocked by content filter", { status: 403 }),
    () => Response.json({ duration_ms: 3000 }),
  ]) {
    const c = cenario({ "deepseek": recusa }, TODAS);
    assertEquals((await c.chamar(RETOMADA)).status, 422);
    assertEquals(c.urls, [DEEPSEEK_ASR_ENDPOINT]);
    assertEquals(c.estados.at(-1), "rejected");
  }
});

Deno.test("retomada com o DeepSeek sem crédito ou com chave ruim: o áudio espera, sem culpa", async () => {
  for (const http of [401, 402]) {
    const c = cenario({ "deepseek": () => new Response("x", { status: http }) }, TODAS);
    assertEquals((await c.chamar(RETOMADA)).status, 500);
    assertEquals(c.urls, [DEEPSEEK_ASR_ENDPOINT]);
    assertEquals(c.estados.at(-1), "unavailable");
  }
});
