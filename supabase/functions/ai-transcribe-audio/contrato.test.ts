/**
 * IA-121 — contrato único da transcrição: idiomas, formatos e erros.
 *
 * Aceite (PLANO_IA_200_ETAPAS): cada idioma e formato anunciado tem teste de
 * contrato, e a falha é compreensível (PT-BR) quando não é suportado.
 *
 * Chama o handler REAL com deps injetadas (sem rede, banco ou env real), no
 * padrão de index.test.ts.
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/ai-transcribe-audio/contrato.test.ts
 */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ALLOWED_LANGUAGES, TranscribeAudioSchema } from "../_shared/schemas.ts";
import { handleTranscribeAudio, resolveTranscriptionAudioFormat, type TranscribeAudioDeps } from "./index.ts";
import { montarPromptTranscricao } from "./openrouter-stt.ts";

const AUDIO_URL = "https://local.test/storage/v1/object/public/whatsapp-media/audio.ogg";
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, 0x00, 0x00]);

interface Chamadas {
  elevenlabs: FormData[];
  openrouter: { messages?: { content?: { type: string; text?: string }[] }[] }[];
}

function fetchCaptura(chamadas: Chamadas): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("elevenlabs.io")) {
      chamadas.elevenlabs.push(init?.body as FormData);
      return Promise.resolve(Response.json({ text: "oi" }));
    }
    chamadas.openrouter.push(JSON.parse(String(init?.body)));
    return Promise.resolve(
      Response.json({
        choices: [{ message: { content: "oi" } }],
        usage: { prompt_tokens: 10, completion_tokens: 1 },
      }),
    );
  }) as typeof fetch;
}

function deps(
  chamadas: Chamadas,
  overrides: Partial<TranscribeAudioDeps> = {},
): TranscribeAudioDeps {
  return {
    authorize: () => Promise.resolve({ kind: "service", userId: null }),
    rateLimit: () => ({ allowed: true }),
    clientIp: "127.0.0.1",
    env: (key) => (key === "ELEVENLABS_API_KEY" ? "test-key" : undefined),
    loadTranscription: () => Promise.resolve(null),
    saveTranscription: () => Promise.resolve(true),
    downloadAudio: () => Promise.resolve({ buffer: OGG.buffer as ArrayBuffer, contentType: "audio/ogg" }),
    fetch: fetchCaptura(chamadas),
    ...overrides,
  };
}

function req(body: Record<string, unknown>): Request {
  return new Request("https://edge.test/ai-transcribe-audio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const vazio = (): Chamadas => ({ elevenlabs: [], openrouter: [] });

// ─── Idiomas ────────────────────────────────────────────────────────────────

for (const idioma of ALLOWED_LANGUAGES) {
  Deno.test(`IA-121: idioma anunciado '${idioma}' é aceito e chega ao provedor como language_code`, async () => {
    assertEquals(TranscribeAudioSchema.safeParse({ audioUrl: AUDIO_URL, languageCode: idioma }).success, true);

    const chamadas = vazio();
    const res = await handleTranscribeAudio(
      req({ audioUrl: AUDIO_URL, messageId: "msg-1", languageCode: idioma }),
      deps(chamadas),
    );
    assertEquals(res.status, 200);
    assertEquals(chamadas.elevenlabs.length, 1);
    assertEquals(chamadas.elevenlabs[0].get("language_code"), idioma);
  });

  Deno.test(`IA-121: prompt do fallback nomeia '${idioma}' em PT-BR, sem o código cru`, () => {
    const prompt = montarPromptTranscricao(idioma);
    assert(!prompt.includes(`o idioma ${idioma}`), `prompt ainda cita o código cru: ${prompt}`);
  });
}

Deno.test("IA-121: sem languageCode o provedor principal recebe 'por'", async () => {
  const chamadas = vazio();
  const res = await handleTranscribeAudio(req({ audioUrl: AUDIO_URL, messageId: "msg-1" }), deps(chamadas));
  assertEquals(res.status, 200);
  assertEquals(chamadas.elevenlabs[0].get("language_code"), "por");
});

Deno.test("IA-121: sem languageCode o prompt do fallback pede português do Brasil (não 'o idioma por')", async () => {
  const chamadas = vazio();
  const res = await handleTranscribeAudio(
    req({ audioUrl: AUDIO_URL, messageId: "msg-1" }),
    deps(chamadas, {
      env: (key) => (key === "OPENROUTER_API_KEY" ? "or-key-de-teste" : undefined),
    }),
  );
  assertEquals(res.status, 200);
  assertEquals(chamadas.elevenlabs.length, 0);
  const texto = chamadas.openrouter[0].messages?.[0]?.content?.[0]?.text ?? "";
  assert(texto.includes("português do Brasil"), `prompt do fallback: ${texto}`);
  assert(!texto.includes("o idioma por"), "o default 'por' não pode virar 'o idioma por'");
});

Deno.test("IA-121: idioma fora da lista → 422 VALIDATION_ERROR com mensagem PT-BR, sem chamar provedor", async () => {
  const chamadas = vazio();
  const res = await handleTranscribeAudio(
    req({ audioUrl: AUDIO_URL, messageId: "msg-1", languageCode: "xx" }),
    deps(chamadas),
  );
  assertEquals(res.status, 422);
  const body = await res.json() as {
    error: { code: string; fields: { path: string; message: string }[] };
  };
  assertEquals(body.error.code, "VALIDATION_ERROR");
  const campo = body.error.fields.find((f) => f.path === "languageCode");
  assert(campo, `campo languageCode ausente: ${JSON.stringify(body.error.fields)}`);
  assert(campo.message.startsWith("Idioma não suportado"), `mensagem: ${campo.message}`);
  assert(campo.message.includes("por"), "a mensagem lista os idiomas aceitos");
  assertEquals(chamadas.elevenlabs.length + chamadas.openrouter.length, 0);
});

Deno.test("IA-121: URL inválida → 422 com mensagem PT-BR", async () => {
  const chamadas = vazio();
  const res = await handleTranscribeAudio(req({ audioUrl: "nao-e-url" }), deps(chamadas));
  assertEquals(res.status, 422);
  const body = await res.json() as { error: { fields: { path: string; message: string }[] } };
  assertEquals(body.error.fields.find((f) => f.path === "audioUrl")?.message, "URL do áudio inválida");
});

// ─── Formatos (magic bytes) ─────────────────────────────────────────────────

const FORMATOS: { nome: string; bytes: number[]; mime: string; arquivo: string }[] = [
  { nome: "ogg/opus", bytes: [0x4f, 0x67, 0x67, 0x53, 0x00, 0x02], mime: "audio/ogg", arquivo: "audio.ogg" },
  { nome: "mp3 (ID3)", bytes: [0x49, 0x44, 0x33, 0x04, 0x00], mime: "audio/mpeg", arquivo: "audio.mp3" },
  { nome: "mp3 (frame sync)", bytes: [0xff, 0xfb, 0x90, 0x64], mime: "audio/mpeg", arquivo: "audio.mp3" },
  {
    nome: "wav",
    bytes: [0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45],
    mime: "audio/wav",
    arquivo: "audio.wav",
  },
  {
    nome: "m4a (ftyp M4A)",
    bytes: [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20],
    mime: "audio/mp4",
    arquivo: "audio.m4a",
  },
  { nome: "webm (EBML)", bytes: [0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00], mime: "audio/webm", arquivo: "audio.webm" },
];

for (const f of FORMATOS) {
  Deno.test(`IA-121: formato ${f.nome} é reconhecido pelos magic bytes e vai como ${f.mime}`, async () => {
    // metadado propositalmente errado: os bytes decidem
    const formato = resolveTranscriptionAudioFormat("audio.bin", "application/octet-stream", new Uint8Array(f.bytes));
    assertEquals(formato.source, "magic");
    assertEquals(formato.mimeType, f.mime);
    assertEquals(formato.fileName, f.arquivo);

    const chamadas = vazio();
    const res = await handleTranscribeAudio(
      req({ audioUrl: AUDIO_URL, messageId: "msg-1" }),
      deps(chamadas, {
        downloadAudio: () =>
          Promise.resolve({ buffer: new Uint8Array(f.bytes).buffer as ArrayBuffer, contentType: "application/octet-stream" }),
      }),
    );
    assertEquals(res.status, 200);
    const file = chamadas.elevenlabs[0].get("file") as File;
    assertEquals(file.type, f.mime);
    assertEquals(file.name, f.arquivo);
  });
}

// ─── Limite de tamanho ──────────────────────────────────────────────────────

Deno.test("IA-121: áudio acima de 25 MB depois do download → 400 com mensagem PT-BR, sem provedor", async () => {
  const chamadas = vazio();
  const grande = new Uint8Array(25 * 1024 * 1024 + 1);
  grande.set(OGG, 0);
  const res = await handleTranscribeAudio(
    req({ audioUrl: AUDIO_URL, messageId: "msg-1" }),
    deps(chamadas, {
      downloadAudio: () => Promise.resolve({ buffer: grande.buffer as ArrayBuffer, contentType: "audio/ogg" }),
    }),
  );
  assertEquals(res.status, 400);
  const body = await res.json() as { error?: string };
  assertEquals(body.error, "Arquivo de áudio grande demais (máximo 25 MB)");
  assertEquals(chamadas.elevenlabs.length + chamadas.openrouter.length, 0);
});
