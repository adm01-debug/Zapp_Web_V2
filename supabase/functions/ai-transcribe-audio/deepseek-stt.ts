/**
 * Transcrição pelo DeepSeek (decisão do dono, 21/12/2026): caminho principal dos
 * áudios de WhatsApp. A API recebe só Ogg Opus ou WAV, com no máximo 120 s por
 * chamada; áudio maior em Ogg é dividido aqui, sem recodificar.
 */
export const DEEPSEEK_ASR_ENDPOINT = "https://api.deepseek.com/v1/tools/asr";
export const DEEPSEEK_ASR_MODELO = "deepseek-asr";

/** Folga sobre o limite de 120 s da API. */
const SEGUNDOS_POR_PARTE = 110;
const AMOSTRAS_POR_SEGUNDO = 48_000; // granule do Opus é sempre 48 kHz
/** Teto de partes por áudio (~18 min, cabe no prazo da função): acima disso não é recado. */
const MAX_PARTES = 10;

export type TranscreverDeepSeekResultado =
  | { ok: true; texto: string; segundos: number }
  | { ok: false; motivo: "http" | "rede" | "resposta" | "longo"; httpStatus: number | null; detalhe: string };

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

function crcOgg(pagina: Uint8Array): number {
  let c = 0;
  for (const b of pagina) c = ((c << 8) ^ CRC[((c >>> 24) ^ b) & 0xff]) >>> 0;
  return c;
}

interface Pagina { bytes: Uint8Array; granule: bigint; continua: boolean }

/** Páginas do Ogg, ou `null` se o arquivo não for um Ogg Opus íntegro de um só fluxo. */
function lerPaginas(ogg: Uint8Array): Pagina[] | null {
  const v = new DataView(ogg.buffer, ogg.byteOffset, ogg.byteLength);
  const paginas: Pagina[] = [];
  let serie: number | null = null;
  for (let i = 0; i < ogg.length;) {
    if (i + 27 > ogg.length || v.getUint32(i) !== 0x4f676753) return null;
    const segmentos = ogg[i + 26];
    if (i + 27 + segmentos > ogg.length) return null;
    let fim = i + 27 + segmentos;
    for (let s = 0; s < segmentos; s++) fim += ogg[i + 27 + s];
    if (fim > ogg.length) return null;
    const estaSerie = v.getUint32(i + 14, true);
    if (serie !== null && serie !== estaSerie) return null;
    serie = estaSerie;
    paginas.push({
      bytes: ogg.subarray(i, fim),
      granule: v.getBigInt64(i + 6, true),
      continua: (ogg[i + 5] & 1) === 1,
    });
    i = fim;
  }
  return paginas;
}

/** Divide um Ogg Opus em arquivos válidos de até ~110 s. Curto ou irreconhecível: devolve o original. */
export function dividirOggOpus(ogg: Uint8Array, segundosPorParte = SEGUNDOS_POR_PARTE): Uint8Array[] {
  const paginas = lerPaginas(ogg);
  const inicioAudio = paginas?.findIndex((p) => p.granule > 0n) ?? -1;
  if (!paginas || inicioAudio < 1) return [ogg];
  const limite = BigInt(segundosPorParte * AMOSTRAS_POR_SEGUNDO);
  if (paginas[paginas.length - 1].granule <= limite) return [ogg];

  const cabecalho = paginas.slice(0, inicioAudio);
  const grupos: { base: bigint; paginas: Pagina[] }[] = [{ base: 0n, paginas: [] }];
  let anterior = 0n;
  for (const p of paginas.slice(inicioAudio)) {
    const atual = grupos[grupos.length - 1];
    // Só corta onde nenhum pacote atravessa a página.
    if (atual.paginas.length > 0 && !p.continua && p.granule - atual.base > limite) {
      grupos.push({ base: anterior, paginas: [p] });
    } else atual.paginas.push(p);
    if (p.granule > 0n) anterior = p.granule;
  }

  return grupos.map(({ base, paginas: doGrupo }) => {
    const saida = [...cabecalho, ...doGrupo].map((p, n, todas) => {
      const b = p.bytes.slice();
      const v = new DataView(b.buffer);
      if (n >= cabecalho.length) {
        if (p.granule > 0n) v.setBigInt64(6, p.granule - base, true);
        b[5] = (b[5] & ~4) | (n === todas.length - 1 ? 4 : 0); // fim do fluxo só na última
      }
      v.setUint32(18, n, true);
      v.setUint32(22, 0, true);
      v.setUint32(22, crcOgg(b), true);
      return b;
    });
    const junto = new Uint8Array(saida.reduce((s, b) => s + b.length, 0));
    let i = 0;
    for (const b of saida) { junto.set(b, i); i += b.length; }
    return junto;
  });
}

/** O DeepSeek recusa mp3, m4a e webm: esses seguem pelo provedor anterior. */
export function deepSeekAceita(mimeType: string): boolean {
  return mimeType === "audio/ogg" || mimeType === "audio/wav";
}

export async function transcreverViaDeepSeek(args: {
  audio: Uint8Array;
  mimeType: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<TranscreverDeepSeekResultado> {
  const partes = args.mimeType === "audio/ogg" ? dividirOggOpus(args.audio) : [args.audio];
  if (partes.length > MAX_PARTES) {
    return { ok: false, motivo: "longo", httpStatus: null, detalhe: `partes:${partes.length}` };
  }
  const doFetch = args.fetchImpl ?? fetch;
  const extensao = args.mimeType === "audio/wav" ? "wav" : "ogg";
  const textos: string[] = [];
  let duracaoMs = 0;
  for (const parte of partes) {
    const form = new FormData();
    form.append("file", new Blob([parte as BlobPart], { type: args.mimeType }), `audio.${extensao}`);
    let resposta: Response;
    try {
      resposta = await doFetch(DEEPSEEK_ASR_ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${args.apiKey}` },
        body: form,
        signal: args.signal,
      });
    } catch (erro) {
      return {
        ok: false, motivo: "rede", httpStatus: null,
        detalhe: erro instanceof Error ? erro.message : "fetch_failed",
      };
    }
    if (!resposta.ok) {
      const detalhe = (await resposta.text().catch(() => "")).substring(0, 300);
      return { ok: false, motivo: "http", httpStatus: resposta.status, detalhe };
    }
    const corpo = await resposta.json().catch(() => null) as { text?: unknown; duration_ms?: unknown } | null;
    if (typeof corpo?.text !== "string") {
      return { ok: false, motivo: "resposta", httpStatus: resposta.status, detalhe: "sem_texto" };
    }
    textos.push(corpo.text.trim());
    if (typeof corpo.duration_ms === "number") duracaoMs += corpo.duration_ms;
  }
  return { ok: true, texto: textos.filter(Boolean).join(" "), segundos: Math.ceil(duracaoMs / 1000) };
}
