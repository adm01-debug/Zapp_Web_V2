/**
 * IA-133 — guarda comum de anexos: os bytes decidem o tipo.
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/ai-attachment-guard.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isActiveImageMime, looksBinary, sniffAudioFormat, sniffImageMime } from "../ai-attachment-guard.ts";

const ascii = (t: string) => new TextEncoder().encode(t);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const WEBP = new Uint8Array([...ascii("RIFF"), 0x10, 0, 0, 0, ...ascii("WEBP")]);
const WAV = new Uint8Array([...ascii("RIFF"), 0x10, 0, 0, 0, ...ascii("WAVE")]);

Deno.test("IA-133: sniffImageMime reconhece PNG/JPEG/GIF/WEBP pelos bytes", () => {
  assertEquals(sniffImageMime(PNG), "image/png");
  assertEquals(sniffImageMime(JPEG), "image/jpeg");
  assertEquals(sniffImageMime(ascii("GIF89a....")), "image/gif");
  assertEquals(sniffImageMime(ascii("GIF87a....")), "image/gif");
  assertEquals(sniffImageMime(WEBP), "image/webp");
});

Deno.test("IA-133: sniffImageMime recusa SVG, HTML, WAV e RIFF sem WEBP", () => {
  assertEquals(sniffImageMime(ascii("<svg xmlns='http://www.w3.org/2000/svg'>")), null);
  assertEquals(sniffImageMime(ascii("<html>")), null);
  assertEquals(sniffImageMime(WAV), null);
  assertEquals(sniffImageMime(ascii("RIFF")), null);
  assertEquals(sniffImageMime(new Uint8Array()), null);
});

Deno.test("IA-133: sniffAudioFormat reconhece mp3 (ID3 e frame sync) e wav; recusa AAC/OGG/HTML", () => {
  assertEquals(sniffAudioFormat(ascii("ID3\x03")), "mp3");
  assertEquals(sniffAudioFormat(new Uint8Array([0xff, 0xfb, 0x90, 0x64])), "mp3");
  assertEquals(sniffAudioFormat(WAV), "wav");
  assertEquals(sniffAudioFormat(new Uint8Array([0xff, 0xf1, 0x50, 0x80])), null, "ADTS/AAC não é mp3");
  assertEquals(sniffAudioFormat(ascii("OggS")), null);
  assertEquals(sniffAudioFormat(ascii("<html>")), null);
});

Deno.test("IA-133: SVG e +xml são conteúdo ativo", () => {
  assertEquals(isActiveImageMime("image/svg+xml"), true);
  assertEquals(isActiveImageMime("IMAGE/SVG+XML"), true);
  assertEquals(isActiveImageMime("image/png"), false);
});

Deno.test("IA-133: looksBinary pega PDF, ZIP, imagem e NUL; texto e UTF-16 com BOM passam", () => {
  assertEquals(looksBinary(ascii("%PDF-1.7")), true);
  assertEquals(looksBinary(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14])), true);
  assertEquals(looksBinary(PNG), true);
  assertEquals(looksBinary(new Uint8Array([0x61, 0x00, 0x62])), true);
  assertEquals(looksBinary(ascii("# Manual\n\nprazo de 5 dias, ação, preço")), false);
  assertEquals(looksBinary(new Uint8Array([0xff, 0xfe, 0x61, 0x00])), false);
  assertEquals(looksBinary(new Uint8Array()), false);
});
