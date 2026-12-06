/**
 * IA-122 — duração e canais do áudio, lidos dos BYTES (não do que o cliente diz).
 *
 * Os arquivos são montados byte a byte no próprio teste (WAV PCM e frames MPEG
 * Layer III), sem fixture binária: dá para ver exatamente o que cada caso prova.
 */
import { assert, assertEquals, assertGreater } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { readAudioMetadata } from "../ai-audio-metadata.ts";

/** WAV PCM com `segundos` de áudio em `canais` × `taxa` Hz, 16 bits. */
function wav(segundos: number, canais: number, taxa: number): Uint8Array {
  const bytesPorAmostra = 2;
  const dados = Math.round(segundos * taxa * canais * bytesPorAmostra);
  const b = new Uint8Array(44 + dados);
  const asc = (i: number, s: string) => { for (let k = 0; k < s.length; k++) b[i + k] = s.charCodeAt(k); };
  const u32 = (i: number, v: number) => { b[i] = v & 0xff; b[i+1] = (v >> 8) & 0xff; b[i+2] = (v >> 16) & 0xff; b[i+3] = (v >> 24) & 0xff; };
  const u16 = (i: number, v: number) => { b[i] = v & 0xff; b[i+1] = (v >> 8) & 0xff; };

  asc(0, "RIFF"); u32(4, 36 + dados); asc(8, "WAVE");
  asc(12, "fmt "); u32(16, 16); u16(20, 1); u16(22, canais);
  u32(24, taxa); u32(28, taxa * canais * bytesPorAmostra);
  u16(32, canais * bytesPorAmostra); u16(34, 8 * bytesPorAmostra);
  asc(36, "data"); u32(40, dados);
  return b;
}

/** Cabeçalho de frame MPEG-1 Layer III (128 kbps, 44,1 kHz, estéreo). */
const FRAME_MP3 = [0xff, 0xfb, 0x90, 0x64];
const TAMANHO_FRAME_MP3 = Math.floor((144000 * 128) / 44100); // 417 bytes

function mp3Cbr(frames: number): Uint8Array {
  const b = new Uint8Array(TAMANHO_FRAME_MP3 * frames);
  for (let f = 0; f < frames; f++) b.set(FRAME_MP3, f * TAMANHO_FRAME_MP3);
  return b;
}

Deno.test("WAV: mede a duracao pelo bloco data (5 s, mono, 8 kHz)", () => {
  const meta = readAudioMetadata(wav(5, 1, 8000), "wav");
  assert(meta.durationSeconds !== null);
  assert(Math.abs(meta.durationSeconds - 5) < 0.001, `duracao ${meta.durationSeconds}`);
  assertEquals(meta.channels, 1);
  assertEquals(meta.sampleRate, 8000);
});

Deno.test("WAV: le canais e taxa de um estéreo de 44,1 kHz", () => {
  const meta = readAudioMetadata(wav(2, 2, 44100), "wav");
  assert(meta.durationSeconds !== null);
  assert(Math.abs(meta.durationSeconds - 2) < 0.001);
  assertEquals(meta.channels, 2);
  assertEquals(meta.sampleRate, 44100);
});

Deno.test("WAV: detecta audio longo (a lacuna que o limite de bytes nao pegava)", () => {
  const meta = readAudioMetadata(wav(1800, 1, 8000), "wav");
  assert(meta.durationSeconds !== null);
  assert(Math.abs(meta.durationSeconds - 1800) < 1);
});

Deno.test("WAV: arquivo truncado (cabecalho sem data) devolve null, nao chute", () => {
  const b = wav(1, 1, 8000).slice(0, 40);
  assertEquals(readAudioMetadata(b, "wav").durationSeconds, null);
});

Deno.test("WAV: bytes que nao sao RIFF devolvem tudo null", () => {
  assertEquals(readAudioMetadata(new Uint8Array(64), "wav"), {
    durationSeconds: null, channels: null, sampleRate: null,
  });
});

Deno.test("MP3: mede a duracao CBR pela primeira frame", () => {
  const meta = readAudioMetadata(mp3Cbr(100), "mp3");
  assertEquals(meta.sampleRate, 44100);
  assertEquals(meta.channels, 2);
  assert(meta.durationSeconds !== null);
  assert(Math.abs(meta.durationSeconds - (100 * 1152) / 44100) < 0.01, `duracao ${meta.durationSeconds}`);
});

Deno.test("MP3: pula a tag ID3v2 antes de achar a frame", () => {
  const id3 = new Uint8Array(10);
  id3.set([0x49, 0x44, 0x33, 3, 0, 0]); // "ID3", versão 3
  id3[9] = 20; // 20 bytes de tag
  const b = new Uint8Array(id3.length + 20 + TAMANHO_FRAME_MP3 * 10);
  b.set(id3, 0);
  b.set(FRAME_MP3, 30);
  const meta = readAudioMetadata(b, "mp3");
  assertGreater(meta.durationSeconds ?? 0, 0);
  assertEquals(meta.sampleRate, 44100);
});

Deno.test("MP3: bytes que nao sao MPEG devolvem null (nao inventa duracao)", () => {
  assertEquals(readAudioMetadata(new Uint8Array(200), "mp3").durationSeconds, null);
});

Deno.test("MP3: mono e lido do modo do canal", () => {
  const b = new Uint8Array(TAMANHO_FRAME_MP3 * 5);
  b.set([0xff, 0xfb, 0x90, 0xc4], 0); // 0xc4 = modo mono
  assertEquals(readAudioMetadata(b, "mp3").channels, 1);
});