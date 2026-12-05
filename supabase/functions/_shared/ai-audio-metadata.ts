/**
 * IA-122 — metadados de duração e canais do áudio, lidos do próprio arquivo.
 *
 * A auditoria registrou que o teto era só de MIME e de bytes: um arquivo de
 * 4 MiB em 44,1 kHz estéreo passa pelo limite e ainda assim é longo demais
 * (mais de uma hora de áudio, que nenhum provedor aceita bem e que custa
 * caro). Aqui a duração e os canais são CONFERIDOS nos bytes, sem confiar em
 * nada que o cliente diga.
 *
 * WAV: o cabeçalho `fmt ` e o `data` dão a conta exata (taxa, canais, bits).
 * MP3: a duração sai da primeira frame (CBR) ou do Xing/Info (VBR). Quando o
 * arquivo não traz a informação suficiente, devolve `null` — nunca um número
 * inventado, para o chamador não recusar áudio válido com base em chute.
 *
 * Depende só de `Uint8Array`: importável no vitest, sem `esm.sh`.
 */

/** Metadados que o provedor precisa conhecer antes de receber o áudio. */
export interface AudioMetadata {
  /** Duração em segundos; `null` quando o arquivo não permite calcular. */
  durationSeconds: number | null;
  /** Número de canais; `null` quando não dá para determinar. */
  channels: number | null;
  /** Taxa de amostragem em Hz; `null` quando não dá para determinar. */
  sampleRate: number | null;
}

const SEM_METADADOS: AudioMetadata = { durationSeconds: null, channels: null, sampleRate: null };

function u16le(b: Uint8Array, i: number): number {
  return i + 1 < b.length ? b[i] | (b[i + 1] << 8) : 0;
}

function u32le(b: Uint8Array, i: number): number {
  return i + 3 < b.length
    ? (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0
    : 0;
}

function u32be(b: Uint8Array, i: number): number {
  return i + 3 < b.length
    ? ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
    : 0;
}

function asciiEm(b: Uint8Array, i: number, texto: string): boolean {
  if (i + texto.length > b.length) return false;
  for (let k = 0; k < texto.length; k++) {
    if (b[i + k] !== texto.charCodeAt(k)) return false;
  }
  return true;
}

/** Percorre os chunks do RIFF até achar `fmt ` e `data` (na ordem do arquivo). */
function lerWav(b: Uint8Array): AudioMetadata {
  let canais: number | null = null;
  let taxa: number | null = null;
  let bitsPorAmostra = 16;
  let offset = 12; // depois de "RIFF" + tamanho + "WAVE"

  while (offset + 8 <= b.length) {
    const id = offset;
    const tamanho = u32le(b, offset + 4);
    const corpo = offset + 8;

    if (asciiEm(b, id, "fmt ") && corpo + 16 <= b.length) {
      canais = u16le(b, corpo + 2) || null;
      taxa = u32le(b, corpo + 4) || null;
      bitsPorAmostra = u16le(b, corpo + 14) || 16;
    } else if (asciiEm(b, id, "data")) {
      // O tamanho declarado pode passar do que foi baixado: vale o menor.
      const disponivel = Math.min(tamanho, b.length - corpo);
      const bytesPorSegundo = (taxa ?? 0) * (canais ?? 0) * (bitsPorAmostra / 8);
      const duracao = bytesPorSegundo > 0 ? disponivel / bytesPorSegundo : null;
      return { durationSeconds: duracao, channels: canais, sampleRate: taxa };
    }

    // Chunks são alinhados em par: tamanho ímpar avança um byte extra.
    offset = corpo + tamanho + (tamanho % 2);
    if (tamanho === 0) break;
  }

  return { durationSeconds: null, channels: canais, sampleRate: taxa };
}

/** Tabelas do MPEG-1/2/2.5 Layer III: taxa de bits (kbps) e taxa de amostragem (Hz). */
const MP3_BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const MP3_BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const MP3_SAMPLE_RATES = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 25: [11025, 12000, 8000] };

interface Mp3Frame {
  offset: number;
  bitrateKbps: number;
  sampleRate: number;
  canais: number;
  tamanho: number;
}

/** Acha a primeira frame MPEG Layer III válida (pula ID3v2 quando existir). */
function primeiraFrameMp3(b: Uint8Array): Mp3Frame | null {
  let inicio = 0;
  if (asciiEm(b, 0, "ID3") && b.length >= 10) {
    // Tag ID3v2: tamanho está em "syncsafe" (7 bits por byte).
    const tamanho = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
    inicio = 10 + tamanho;
  }
  for (let i = inicio; i + 4 <= b.length; i++) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) continue;
    const versaoBits = (b[i + 1] >> 3) & 0x03;
    if (versaoBits === 1) continue; // reservado
    const versao = versaoBits === 3 ? 1 : versaoBits === 2 ? 2 : 25;
    const layerBits = (b[i + 1] >> 1) & 0x03;
    if (layerBits !== 1) continue; // só Layer III
    const bitrateIdx = (b[i + 2] >> 4) & 0x0f;
    const sampleIdx = (b[i + 2] >> 2) & 0x03;
    if (bitrateIdx === 0 || bitrateIdx === 15 || sampleIdx === 3) continue;
    const bitrateKbps = (versao === 1 ? MP3_BITRATES_V1_L3 : MP3_BITRATES_V2_L3)[bitrateIdx];
    const sampleRate = MP3_SAMPLE_RATES[versao][sampleIdx];
    const canais = ((b[i + 3] >> 6) & 0x03) === 3 ? 1 : 2;
    if (!bitrateKbps || !sampleRate) continue;
    const tamanho = versao === 1
      ? Math.floor((144000 * bitrateKbps) / sampleRate)
      : Math.floor((72000 * bitrateKbps) / sampleRate);
    if (tamanho <= 0) continue;
    return { offset: i, bitrateKbps, sampleRate, canais, tamanho };
  }
  return null;
}

/** Duração do VBR pela tag Xing/Info: frames × amostras por frame / taxa. */
function duracaoPorXing(b: Uint8Array, frame: Mp3Frame): number | null {
  // A tag fica logo depois do cabeçalho, na área de dados laterais da frame.
  const lado = frame.canais === 1 ? 17 : 32;
  const inicioSide = frame.offset + 4;
  const candidatos = [inicioSide, inicioSide + lado];
  for (const pos of candidatos) {
    if (asciiEm(b, pos, "Xing") || asciiEm(b, pos, "Info")) {
      const flags = u32be(b, pos + 4);
      if ((flags & 0x0001) === 0) return null; // sem contagem de frames
      const frames = u32be(b, pos + 8);
      if (!frames) return null;
      const amostrasPorFrame = 1152;
      return (frames * amostrasPorFrame) / frame.sampleRate;
    }
  }
  return null;
}

/**
 * Lê duração, canais e taxa de amostragem do áudio. Nunca lança: arquivo
 * estranho ou truncado devolve `null` por campo.
 */
export function readAudioMetadata(bytes: Uint8Array, formato: "mp3" | "wav"): AudioMetadata {
  try {
    if (!bytes || bytes.length < 12) return SEM_METADADOS;

    if (formato === "wav") {
      if (!asciiEm(bytes, 0, "RIFF") || !asciiEm(bytes, 8, "WAVE")) return SEM_METADADOS;
      return lerWav(bytes);
    }

    const frame = primeiraFrameMp3(bytes);
    if (!frame) return SEM_METADADOS;
    const vbr = duracaoPorXing(bytes, frame);
    // CBR: o resto do arquivo dividido pela taxa da primeira frame.
    const duracaoCbr = (bytes.length - frame.offset) / ((frame.bitrateKbps * 1000) / 8);
    return {
      durationSeconds: vbr ?? duracaoCbr,
      channels: frame.canais,
      sampleRate: frame.sampleRate,
    };
  } catch {
    return SEM_METADADOS;
  }
}