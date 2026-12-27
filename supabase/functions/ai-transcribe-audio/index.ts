import { requireAiIdentityOrService, type AiIdentity } from "../_shared/ai-auth.ts";
import {
  assertDictationObjectOwnership,
  assertMessageVisibleToCaller,
  resolveAuthorizedAudioUrl,
  type AudioObjectAuthzResult,
  type DictationObjectAuthzResult,
} from "../_shared/ai-audio-authz.ts";
import {
  checkRateLimit,
  errorResponse,
  getClientIP,
  handleCors,
  jsonResponse,
  Logger,
} from "../_shared/validation.ts";
import {
  parseBody,
  TranscribeAudioSchema,
  validationErrorResponse,
} from "../_shared/schemas.ts";
import { parseApprovedStorageUrl } from "../_shared/ssrf.ts";
import { logAiUsageDetached } from "../_shared/ai-usage.ts";
import { parseModelOutput, TranscriptionProviderOutput } from "../_shared/ai-response-contracts.ts";
import {
  transcreverViaOpenRouter,
  OPENROUTER_STT_MODEL_PADRAO,
} from "./openrouter-stt.ts";
import {
  DEEPSEEK_ASR_MODELO,
  deepSeekAceita,
  transcreverViaDeepSeek,
} from "./deepseek-stt.ts";
import { classificarRecusa, SEM_REGISTRO, type Servico, type ServicosFora, servicosForaNoBanco } from "../_shared/servico-fora.ts";
import { CABECALHO_DA_RETOMADA, retomarParados } from "./retomada.ts";
import { detectMediaKind } from "../_shared/messaging/media.ts";
import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.87.1";

const MAX_AUDIO_SIZE = 25 * 1024 * 1024; // 25MB
/** G4 — teto do download do objeto do Storage (o proxy corta em 60 s). */
export const DOWNLOAD_TIMEOUT_MS = 20_000;
/** G4 — teto da chamada de STT ao provedor pago. */
export const STT_TIMEOUT_MS = 60_000;
/** Modelo pedido ao provedor (o efetivo é o que a resposta trouxer). */
const STT_MODEL = "scribe_v2";
const APPROVED_AUDIO_BUCKETS = [
  "whatsapp-media",
  "audio-messages",
  "audio-memes",
] as const;

// Teto por usuário por minuto no caminho de UI (memória do isolate).
const USER_PER_MINUTE = 10;
// Teto por IP no caminho de SERVIÇO (worker de entrada). O webhook manda TODA a
// auto-transcrição da MESMA origem, então o teto de usuário (10/min) estrangulava
// a 11ª transcrição do minuto. O teto de serviço é 60/min — configurável pelo
// `servicePerMinute` de `_shared/ai-auth.ts` — e vive lá, não aqui.
const SERVICE_PER_MINUTE = 60;

// G4 — envolve a promessa do provedor com o teto da função: sem isso, um STT
// pendurado prende o isolate. O `signal` aborta o `fetch`; a promessa rejeita
// com `TimeoutError`, que o chamador traduz em 504.
function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new DOMException("The operation was aborted.", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(signal.reason ?? new DOMException("The operation was aborted.", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

// G4 — `AbortSignal.timeout` rejeita com `TimeoutError`; um `fetch` abortado por
// outro motivo rejeita com `AbortError`. Os dois significam "o provedor não
// respondeu a tempo" e viram 504 — qualquer outro erro continua 500.
function isTimeoutError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "TimeoutError" || error.name === "AbortError";
  }
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

type DownloadAudioResult =
  | { buffer: ArrayBuffer; contentType: string }
  // G4 — o erro carrega o `status` para o 504 de timeout chegar ao cliente com
  // o status certo (antes todo erro de download virava 400).
  | { error: string; status?: number };

/**
 * Only accepts an exact URL for the project's approved media buckets.
 * Service-role storage reads must never be reachable through an arbitrary URL.
 */
async function downloadAudio(
  audioUrl: string,
  log: Logger,
): Promise<DownloadAudioResult> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return { error: "Audio storage is unavailable" };
  }

  const storageObject = parseApprovedStorageUrl(
    audioUrl,
    supabaseUrl,
    APPROVED_AUDIO_BUCKETS,
  );
  if (!storageObject) return { error: "Untrusted audio URL" };
  const { bucket, path } = storageObject;

  const sb = createClient(supabaseUrl, serviceKey);

  // G4 — TAMANHO ANTES DE BAIXAR: o metadado do objeto é lido primeiro (via
  // `info`), para um arquivo acima do teto ser recusado SEM trazer os bytes à
  // memória nem ao provedor. Se `info` falhar, o download segue — o teto real
  // continua sendo conferido pelo `byteLength` depois do download (nenhuma
  // recusa é afrouxada por essa consulta opcional).
  let declaredSize: number | undefined;
  try {
    const info = await sb.storage.from(bucket).info(path);
    if (typeof info.data?.size === "number") declaredSize = info.data.size;
  } catch (error) {
    log.error("Storage info failed; falling back to post-download size check", {
      bucket,
      path,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  const sizeRefusal = decideAudioSizeRefusal(declaredSize);
  if (sizeRefusal) {
    log.warn("Rejected oversized audio from storage metadata", { bucket, path, size: declaredSize });
    return sizeRefusal;
  }

  log.info("Downloading approved storage audio", { bucket, path, size: declaredSize ?? null });
  let data: Blob | null = null;
  let error: { message: string } | null = null;
  try {
    // G4 — o download tem teto: um Storage lento não segura o handler.
    const result = await abortable<{ data: Blob | null; error: { message: string } | null }>(
      sb.storage.from(bucket).download(path),
      AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    );
    data = result.data;
    error = result.error;
  } catch (err) {
    if (isTimeoutError(err)) {
      log.error("Storage download timed out", { bucket, path });
      return { error: "Tempo esgotado ao baixar o áudio", status: 504 };
    }
    throw err;
  }
  if (error || !data) {
    log.error("Storage download failed", { error: error?.message });
    return { error: "Audio storage download failed" };
  }
  const buffer = await data.arrayBuffer();
  if (buffer.byteLength > MAX_AUDIO_SIZE) {
    return { error: "Arquivo de áudio grande demais (máximo 25 MB)" };
  }
  return { buffer, contentType: data.type || "audio/ogg" };
}

/** Estado da transcrição em `messages` — a fonte da verdade é o SERVIDOR. */
export interface TranscriptionState {
  transcription: string | null;
  status: string | null;
}

/** Gravação do estado da transcrição (`processing` → `completed`/`failed`). */
export type TranscriptionWrite = {
  transcription?: string | null;
  /**
   * `unavailable`: nenhum provedor podia atender agora (chave recusada, sem
   * credito, sem acesso). Repetir na hora nao muda o resultado; a mensagem volta
   * pela retomada (`retomada.ts`) quando algum provedor voltar. A trava do webhook
   * (`evolution-webhook-messages.ts`) so reivindica `null`/`pending`/`failed`,
   * entao este status para o laco de reentrega em vez de pagar a mesma chamada
   * recusada a cada evento. `failed` continua sendo o estado de falha que VALE
   * repetir (429, 400, timeout, resposta vazia). `rejected`: o provedor barrou o
   * conteudo DESTE audio; ninguem o repete sozinho.
   */
  status: "processing" | "completed" | "failed" | "unavailable" | "rejected";
};

/**
 * Refazer t_eeac9ac7 — decisão pura de recusa por tamanho via metadado (`info`
 * do Storage): devolve `true` quando o tamanho declarado passa do teto, para
 * recusar ANTES de baixar. Exportada só para teste; o caminho real continua
 * dentro de `downloadAudio`, que chama esta função.
 */
/** Recusa de tamanho pelo metadado do objeto (antes de baixar). */
export type SizeRefusal = { error: string; status: 413 };

export function decideAudioSizeRefusal(declaredSize: number | null | undefined): SizeRefusal | null {
  if (declaredSize == null || declaredSize <= MAX_AUDIO_SIZE) return null;
  return { error: "Arquivo de áudio grande demais (máximo 25 MB)", status: 413 };
}

interface ConsumoDeTranscricao {
  userId: string | null;
  status: "success" | "error";
  errorMessage: string | null;
  httpStatus: number | null;
  durationMs: number;
  audioBytes: number;
  /** Motivo DECLARADO pelo provedor no corpo da recusa, truncado. */
  providerDetail?: string | null;
}

/**
 * G4 — ledger do consumo PAGO de STT.
 *
 * A rota `/v1/speech-to-text` cobra por SEGUNDO e não devolve a quantidade que
 * faturou: por isso a unidade é declarada em `billing_unit: "second"` e
 * `usage_unknown` marca que a ausência do número NÃO é zero (tratar ausência
 * como zero foi recusa de revisão repetida). O registro sai por tentativa —
 * uma linha por chamada paga, inclusive a que estourou o tempo.
 */
async function registrarConsumoDeTranscricao(args: ConsumoDeTranscricao): Promise<void> {
  await logAiUsageDetached({
    functionName: "ai-transcribe-audio",
    userId: args.userId,
    model: STT_MODEL,
    durationMs: args.durationMs,
    status: args.status,
    errorMessage: args.errorMessage,
    usageUnknown: true,
    metadata: {
      provider: "elevenlabs",
      endpoint: "/v1/speech-to-text",
      billing_unit: "second",
      input_bytes: args.audioBytes,
      http_status: args.httpStatus,
      // O codigo HTTP sozinho nao separa "chave invalida" de "escopo faltando"
      // ou "credito esgotado" — e a acao do dono e OPOSTA em cada caso. O corpo
      // da recusa e a unica fonte desse motivo e ate agora so ia para o log da
      // edge, que nao tem tela e expira. Aqui ele fica no ledger, que ja tem.
      provider_detail: args.providerDetail ?? null,
    },
  });
}

/**
 * Cliente service-role para LER/GRAVAR o estado da transcrição da mensagem.
 * Só existe no servidor: o cliente de tela nunca grava `transcription` (fica só
 * leitura + realtime). Sem env configurada não há cliente e o handler apenas não
 * persiste (o texto ainda é devolvido na resposta).
 */
function transcriptionStoreClient(): SupabaseClient | null {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey);
}

/**
 * Lê o estado atual da mensagem. Serve à IDEMPOTÊNCIA: uma re-execução (retry do
 * webhook, F5 do cliente) reusa o texto já gravado em vez de pagar o provedor de
 * novo.
 */
async function loadTranscriptionState(
  messageId: string,
  log: Logger,
): Promise<TranscriptionState | null> {
  const sb = transcriptionStoreClient();
  if (!sb) return null;
  const { data, error } = await sb
    .from("messages")
    .select("id, transcription, transcription_status")
    .eq("id", messageId)
    .maybeSingle();
  if (error) {
    log.error("Transcription state read failed", { messageId, error: error.message });
    return null;
  }
  if (!data) return null;
  const row = data as {
    transcription?: string | null;
    transcription_status?: string | null;
  };
  return {
    transcription: typeof row.transcription === "string" ? row.transcription : null,
    status: typeof row.transcription_status === "string" ? row.transcription_status : null,
  };
}

/** Grava o estado da transcrição com service_role (o servidor é a única fonte). */
async function saveTranscriptionState(
  messageId: string,
  write: TranscriptionWrite,
  log: Logger,
): Promise<boolean> {
  const sb = transcriptionStoreClient();
  if (!sb) return false;
  const { error } = write.transcription !== undefined
    ? await sb
      .from("messages")
      .update({ transcription_status: write.status, transcription: write.transcription })
      .eq("id", messageId)
    : await sb
      .from("messages")
      .update({ transcription_status: write.status })
      .eq("id", messageId);
  if (error) {
    log.error("Transcription state write failed", {
      messageId,
      status: write.status,
      error: error.message,
    });
    return false;
  }
  return true;
}

/** Tipo de arquivo que será enviado ao provedor de transcrição. */
export interface TranscriptionAudioFormat {
  mimeType: string;
  fileName: string;
  /** De onde veio a decisão: magic bytes do ARQUIVO ou metadado declarado. */
  source: "magic" | "metadata";
}

/** Extensão de arquivo para o mime REAL reconhecido pelos magic bytes. */
const EXTENSION_BY_MIME: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/mp4": "m4a",
  "audio/flac": "flac",
  "audio/aac": "aac",
  "audio/webm": "webm",
};

/**
 * Containers que o detector classifica como vídeo, mas que neste endpoint são
 * áudio: WebM gravado pelo navegador e MP4/M4A (`ftyp`) do WhatsApp/iOS.
 */
const AUDIO_CONTAINER_BY_VIDEO_MIME: Record<string, string> = {
  "video/webm": "audio/webm",
  "video/mp4": "audio/mp4",
};

/** Tipo declarado (content-type informado + extensão da URL) — fallback. */
function formatFromMetadata(
  audioUrl: string,
  contentType: string,
): { mimeType: string; fileName: string } {
  if (contentType.includes("ogg") || audioUrl.includes(".ogg")) {
    return { mimeType: "audio/ogg", fileName: "audio.ogg" };
  }
  if (contentType.includes("webm") || audioUrl.includes(".webm")) {
    return { mimeType: "audio/webm", fileName: "audio.webm" };
  }
  if (contentType.includes("wav") || audioUrl.includes(".wav")) {
    return { mimeType: "audio/wav", fileName: "audio.wav" };
  }
  if (
    contentType.includes("m4a") || contentType.includes("mp4") ||
    audioUrl.includes(".m4a")
  ) {
    return { mimeType: "audio/mp4", fileName: "audio.m4a" };
  }
  if (contentType.includes("mpeg") || audioUrl.includes(".mp3")) {
    return { mimeType: "audio/mpeg", fileName: "audio.mp3" };
  }
  return { mimeType: "audio/mpeg", fileName: "audio.mp3" };
}

/**
 * SL-195a — escolhe o tipo enviado ao STT pelos MAGIC BYTES do arquivo.
 *
 * O `content-type` informado e a extensão da URL são entradas NÃO confiáveis: um
 * `.mp3`/`audio/mpeg` que serve um OGG era enviado ao provedor com o tipo
 * errado. O detector real (`detectMediaKind`) decide primeiro; só quando ele não
 * reconhece um ÁUDIO conhecido (assinatura desconhecida ou de outro tipo) o
 * metadado declarado é usado.
 *
 * Os containers EBML/WebM e ISO-BMFF/MP4 (`ftyp`) são classificados como VÍDEO
 * pelo detector por serem ambíguos; neste endpoint, que só transcreve áudio, eles
 * são a gravação de áudio do navegador (`audio/webm`) e o áudio M4A do
 * WhatsApp/iOS (`audio/mp4` + `audio.m4a`).
 *
 * Só vale o resultado do detector que é um áudio conhecido (`EXTENSION_BY_MIME`):
 * assinatura de outro tipo (imagem, PDF, texto...) com metadado de áudio cai no
 * metadado declarado — nunca sai um mime arbitrário nem `audio.bin`.
 *
 * Não precisa do arquivo inteiro: os primeiros bytes já carregam a assinatura.
 */
export function resolveTranscriptionAudioFormat(
  audioUrl: string,
  contentType: string,
  bytes: Uint8Array,
): TranscriptionAudioFormat {
  const detected = detectMediaKind(bytes);
  const detectedMime = detected
    ? (AUDIO_CONTAINER_BY_VIDEO_MIME[detected.mime] ?? detected.mime)
    : null;
  const extension = detectedMime ? EXTENSION_BY_MIME[detectedMime] : undefined;
  if (detectedMime && extension) {
    // SL-195a: os magic bytes do ARQUIVO vencem o `content-type` informado e a
    // extensão da URL — os dois são entradas não confiáveis (um `.mp3` que serve
    // OGG era enviado como audio/mpeg).
    return { mimeType: detectedMime, fileName: `audio.${extension}`, source: "magic" };
  }
  const { mimeType, fileName } = formatFromMetadata(audioUrl, contentType);
  return { mimeType, fileName, source: "metadata" };
}

/**
 * Seam de teste (mesmo padrão das outras edge functions): tudo que o handler
 * precisa do mundo externo (auth, rate limit, env, download do objeto e o
 * `fetch` ao provedor) pode ser injetado. Em produção nada é passado e o handler
 * usa as implementações reais — por isso o teste chama o handler REAL.
 */
interface FallbackOpenRouterArgs {
  req: Request;
  log: Logger;
  apiKey: string;
  audioBytes: Uint8Array;
  mimeType: string;
  languageCode: string | null;
  messageId: string | null;
  userId: string | null;
  persistState: (write: TranscriptionWrite) => Promise<boolean>;
  /** Por que o provedor principal não atendeu (`elevenlabs_ausente`, `elevenlabs_fora_credito`, `elevenlabs_http_401`). */
  motivoEntrada: string;
  sttTimeoutMs?: number;
  fetch?: typeof fetch;
  servicos: ServicosFora;
}

/**
 * Transcrição pelo OpenRouter quando o provedor principal não pode atender.
 *
 * Só é chamado quando o ElevenLabs está AUSENTE, fora da ordem ou recusou a
 * chamada (401/402/403). Recusa de áudio (400) e rate limit (429) NÃO caem aqui: repetir em
 * outro provedor duplicaria o custo sem resolver a causa.
 *
 * Diferente do ElevenLabs, esta rota devolve `usage` com tokens reais: a linha do
 * ledger mede o que foi gasto em vez de declarar `usage_unknown`.
 */
async function responderComOpenRouter(args: FallbackOpenRouterArgs): Promise<Response> {
  const { req, log } = args;
  const modelo = Deno.env.get("OPENROUTER_STT_MODEL")?.trim() || OPENROUTER_STT_MODEL_PADRAO;
  const sinal = AbortSignal.timeout(args.sttTimeoutMs ?? STT_TIMEOUT_MS);
  const inicio = Date.now();

  const resultado = await transcreverViaOpenRouter({
    audio: args.audioBytes,
    mimeType: args.mimeType,
    idioma: args.languageCode,
    apiKey: args.apiKey,
    modelo,
    fetchImpl: args.fetch,
    signal: sinal,
  });
  const duracao = Date.now() - inicio;

  if (resultado.ok) {
    // `Number.isFinite` no lugar de comparar com `null`: a régua de lint trata
    // `algoToken !== null` como comparação de credencial (falso positivo).
    const tokensMedidos = Number.isFinite(resultado.tokensIn) && Number.isFinite(resultado.tokensOut);
    await logAiUsageDetached({
      functionName: "ai-transcribe-audio",
      userId: args.userId,
      model: resultado.modelo,
      inputTokens: resultado.tokensIn ?? undefined,
      outputTokens: resultado.tokensOut ?? undefined,
      durationMs: duracao,
      status: "success",
      usageUnknown: !tokensMedidos,
      metadata: {
        provider: "openrouter",
        endpoint: "/api/v1/chat/completions",
        billing_unit: "token",
        fallback_from: args.motivoEntrada,
        input_bytes: args.audioBytes.byteLength,
      },
    });
    await args.servicos.atendeu("openrouter");
    await args.persistState({ transcription: resultado.texto, status: "completed" });
    log.done(200, { transcriptionLength: resultado.texto.length, provider: "openrouter" });
    return jsonResponse(
      {
        transcription: resultado.texto,
        messageId: args.messageId,
        words: [],
        audio_events: [],
        speakers: [],
      },
      200,
      req,
    );
  }

  await logAiUsageDetached({
    functionName: "ai-transcribe-audio",
    userId: args.userId,
    model: modelo,
    durationMs: duracao,
    status: "error",
    errorMessage: `openrouter_${resultado.motivo}_${resultado.httpStatus ?? "sem_http"}`,
    usageUnknown: true,
    metadata: {
      provider: "openrouter",
      endpoint: "/api/v1/chat/completions",
      billing_unit: "token",
      fallback_from: args.motivoEntrada,
      http_status: resultado.httpStatus,
      input_bytes: args.audioBytes.byteLength,
      // `openrouter-stt` ja trunca o corpo da recusa em 300; ate aqui ele era
      // descartado e o motivo da segunda ponta se perdia junto com o da primeira.
      provider_detail: resultado.detalhe,
    },
  });
  // Producao 14/11 -> 02/12: 5.331 chamadas, 100% HTTP 401 nos DOIS provedores e
  // zero transcricoes. Cada evento do webhook reivindicava a mesma mensagem de
  // novo porque `failed` e reivindicavel, somando ~600 chamadas por dia contra
  // uma chave que ninguem ia aceitar. Os dois provedores sem poder atender e
  // `unavailable`; o resto continua `failed` e volta a ser tentado.
  const recusa = resultado.motivo === "http" ? classificarRecusa("openrouter", resultado.httpStatus, resultado.detalhe) : null;
  if (recusa && recusa !== "conteudo") {
    await args.servicos.recusou("openrouter", args.apiKey, recusa, resultado.httpStatus);
  }
  await args.persistState({ status: recusa === null ? "failed" : recusa === "conteudo" ? "rejected" : "unavailable" });
  log.error("OpenRouter STT falhou", {
    motivo: resultado.motivo,
    httpStatus: resultado.httpStatus,
    detalhe: resultado.detalhe,
  });
  return jsonResponse(
    {
      error:
        "Não foi possível transcrever o áudio: nenhum provedor de transcrição aceitou a chamada.",
    },
    502,
    req,
  );
}

export interface TranscribeAudioDeps {
  /** Serviços fora da ordem (default: registro em `feature_flags`). */
  servicos?: ServicosFora;
  /** Puxa áudios antigos depois de uma transcrição automática que deu certo. */
  retomar?: () => void;
  /** Resolve a identidade do chamador (default: `requireAiIdentityOrService`). */
  authorize?: (req: Request) => Promise<AiIdentity | Response>;
  /** Rate limit local por IP (default: `checkRateLimit`). */
  rateLimit?: (key: string, max: number, windowMs: number) => { allowed: boolean };
  /** IP do chamador (default: `getClientIP(req)`). */
  clientIp?: string;
  /** Leitura de env (default: `Deno.env.get`, que NAO lanca: ver a guarda de credencial). */
  env?: (key: string) => string | undefined;
  /** Download do objeto autorizado (default: `downloadAudio`). */
  downloadAudio?: (audioUrl: string, log: Logger) => Promise<DownloadAudioResult>;
  /** Checagem de visibilidade da mensagem (default: `assertMessageVisibleToCaller`). */
  assertMessageVisible?: (
    req: Request,
    messageId?: string | null,
  ) => Promise<AudioObjectAuthzResult>;
  /** CV-070 — Checagem de ownership do arquivo de ditado (default: `assertDictationObjectOwnership`). */
  assertDictationOwnership?: (
    req: Request,
    audioUrl: string,
  ) => Promise<DictationObjectAuthzResult>;
  /** Leitura do estado da transcrição (default: service-role em `messages`). */
  loadTranscription?: (
    messageId: string,
    log: Logger,
  ) => Promise<TranscriptionState | null>;
  /** Gravação do estado da transcrição (default: service-role em `messages`). */
  saveTranscription?: (
    messageId: string,
    write: TranscriptionWrite,
    log: Logger,
  ) => Promise<boolean>;
  /** `fetch` para o provedor de STT (default: o global). */
  fetch?: typeof fetch;
  /** G4 — teto da chamada de STT em ms (default: `STT_TIMEOUT_MS`). */
  sttTimeoutMs?: number;
}

declare const EdgeRuntime: { waitUntil?: (promise: Promise<unknown>) => void } | undefined;

/** Puxa áudios antigos sem segurar a resposta de quem chamou. Falha aqui nunca afeta a transcrição. */
function retomarEmSegundoPlano(log: Logger): void {
  const db = transcriptionStoreClient();
  if (!db) return;
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-transcribe-audio`;
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const tarefa = retomarParados({
    db,
    transcrever: async ({ messageId, audioUrl }) => {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}`, [CABECALHO_DA_RETOMADA]: "1" },
        body: JSON.stringify({ messageId, audioUrl }),
        signal: AbortSignal.timeout(STT_TIMEOUT_MS + DOWNLOAD_TIMEOUT_MS),
      });
      const corpo = await r.json().catch(() => null) as { audio_seconds?: unknown } | null;
      return { http: r.status, segundos: typeof corpo?.audio_seconds === "number" ? corpo.audio_seconds : null };
    },
  }).then(
    (n) => { if (n > 0) log.info("Audios antigos transcritos", { quantidade: n }); },
    (erro) => log.warn("Retomada de audios antigos falhou", { error: erro instanceof Error ? erro.message : String((erro as { message?: unknown })?.message ?? erro) }),
  );
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime?.waitUntil?.(tarefa);
}

export async function handleTranscribeAudio(
  req: Request,
  deps: TranscribeAudioDeps = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const authorize = deps.authorize ??
    ((r: Request) =>
      requireAiIdentityOrService(r, "ai-transcribe-audio", {
        perUserPerMinute: USER_PER_MINUTE,
        servicePerMinute: SERVICE_PER_MINUTE,
      }));

  // IA-011/IA-012: caminho de usuário com identidade verificada + cota; caminho de
  // serviço (evolution-webhook, auto-transcrição) reconhecido por comparação em
  // tempo constante e limitado por IP. A comparação `===` que existia aqui vazava
  // o segredo pelo tempo de resposta e não tinha limite nenhum.
  const identity = await authorize(req);
  if (identity instanceof Response) return identity;

  const log = new Logger("ai-transcribe-audio");
  // Grava o estado com service_role. Fica fora do `try` para o `catch` também
  // marcar `failed` (nunca deixar a mensagem presa em `processing`).
  let persistState: (write: TranscriptionWrite) => Promise<boolean> = () =>
    Promise.resolve(false);

  try {
    // Teto por IP SÓ no caminho de USUÁRIO (painel). O caminho de SERVIÇO
    // (evolution-webhook) chega todo da MESMA origem e era estrangulado aqui a
    // cada 11ª transcrição do minuto — cada recusa ainda marcava a mensagem como
    // `failed`. Quem limita o serviço é o `servicePerMinute` (60/min) aplicado
    // dentro de `requireAiIdentityOrService`, que já passou acima.
    if (identity.kind === "user") {
      const rateLimit = deps.rateLimit ?? checkRateLimit;
      const ip = deps.clientIp ?? getClientIP(req);
      const { allowed } = rateLimit(`transcribe:${ip}`, USER_PER_MINUTE, 60_000);
      if (!allowed) {
        return errorResponse(
          "Limite de transcrições excedido. Tente novamente em 1 minuto.",
          429,
          req,
        );
      }
    }

    const parsed = parseBody(TranscribeAudioSchema, await req.json());
    if (!parsed.success) return validationErrorResponse(parsed, req);

    const {
      audioUrl: requestedAudioUrl,
      messageId,
      languageCode,
      enableDiarization,
      tagAudioEvents,
    } = parsed.data;

    // IA-014: antes de baixar com service_role, provar com o JWT do chamador que
    // a mensagem é visível para ele. No caminho de serviço (worker de entrada) a
    // autorização do objeto pertence ao pipeline que já validou a origem.
    // CV-070: quando `messageId` está ausente no caminho de usuário, é ditado do
    // próprio vendedor — a autorização verifica que o primeiro segmento do path
    // no bucket é o userId do JWT.
    let audioUrl = requestedAudioUrl;
    if (identity.kind === "user") {
      if (messageId) {
        // Caminho convencional: transcrição de mensagem recebida.
        // `deps` só é usado pelo teste offline (SL-195a). Sem injeção — o caminho de
        // PRODUÇÃO — a chamada real fica literal no código, porque o contrato de
        // ordem do repositório (tests/contracts/ai-endpoints-auth.contract.test.ts)
        // lê o FONTE: exige a checagem de visibilidade ANTES do download do objeto.
        const objectAuthz = deps.assertMessageVisible
          ? await deps.assertMessageVisible(req, messageId)
          : await assertMessageVisibleToCaller(req, messageId);
        if (!objectAuthz.ok) {
          return errorResponse(objectAuthz.error, objectAuthz.status, req);
        }
        // R2-API-027: a `media_url` do registro é a ÚNICA fonte autorizada do objeto
        // no caminho de usuário. Mensagem visível sem mídia não tem objeto para
        // transcrever: recusar em vez de baixar a URL escolhida pelo cliente.
        const authorized = resolveAuthorizedAudioUrl(objectAuthz.mediaUrl);
        if (!authorized.ok) {
          return errorResponse(authorized.error, authorized.status, req);
        }
        audioUrl = authorized.url;
      } else {
        // CV-070 — Ditado por voz: sem messageId, verifica que o arquivo pertence
        // ao próprio chamador (primeiro segmento do path = userId do JWT).
        const dictAuthz = deps.assertDictationOwnership
          ? await deps.assertDictationOwnership(req, requestedAudioUrl)
          : await assertDictationObjectOwnership(req, requestedAudioUrl);
        if (!dictAuthz.ok) {
          return errorResponse(dictAuthz.error, dictAuthz.status, req);
        }
        // audioUrl permanece como requestedAudioUrl — ownership confirmado acima
      }
    }

    const saveState = deps.saveTranscription ?? saveTranscriptionState;
    const loadState = deps.loadTranscription ?? loadTranscriptionState;
    // Só a transcrição AUTOMÁTICA que deu certo puxa áudios antigos, e a própria retomada não puxa outra.
    const retomada = identity.kind === "service" && req.headers.has(CABECALHO_DA_RETOMADA);
    const retomar = deps.retomar ?? (deps.env ? () => {} : () => retomarEmSegundoPlano(log));
    persistState = async (write: TranscriptionWrite) => {
      const gravou = messageId ? await saveState(messageId, write, log) : false;
      if (write.status === "completed" && identity.kind === "service" && !retomada) retomar();
      return gravou;
    };

    // Servidor é a ÚNICA fonte da transcrição: o handler grava o estado em
    // `messages` (o cliente só lê/realtime). Uma re-execução (retry do webhook,
    // F5 do cliente) NÃO paga o provedor de novo — reusa o texto já gravado.
    if (messageId) {
      const existing = await loadState(messageId, log);
      const alreadyTranscribed = existing?.transcription?.trim();
      if (alreadyTranscribed) {
        log.info("Reusing stored transcription", {
          messageId,
          status: existing?.status,
        });
        return jsonResponse(
          {
            transcription: alreadyTranscribed,
            messageId,
            words: [],
            audio_events: [],
            speakers: [],
            reused: true,
          },
          200,
          req,
        );
      }
    }

    log.info("Starting transcription", { messageId, languageCode });
    // `requireEnv` LANCA quando a variavel falta, e aqui a ausencia e um estado
    // PREVISTO, nao um defeito: o fallback do OpenRouter e opcional e a guarda
    // logo abaixo existe justamente para decidir o que fazer sem credencial.
    // Com `requireEnv`, um projeto com so a ElevenLabs configurada quebrava
    // inteiro por causa da variavel do FALLBACK, com excecao nao tratada em vez
    // do estado terminal `unavailable` — e a guarda ficava inalcancavel. Nenhum
    // teste pegava porque todos injetam `deps.env`.
    const readEnv = deps.env ?? ((name: string) => Deno.env.get(name));
    // Teste que injeta `env` não fala com o banco; produção usa o registro real.
    const clienteDoRegistro = deps.env ? null : transcriptionStoreClient();
    const servicos = deps.servicos ?? (clienteDoRegistro ? servicosForaNoBanco(clienteDoRegistro) : SEM_REGISTRO);
    // Serviço fora da ordem vale como ausente até voltar (chave trocada ou prazo vencido).
    const motivoFora: Partial<Record<Servico, string>> = {};
    const naOrdem = async (servico: Servico, chave: string | undefined) => {
      if (!chave) return undefined;
      const motivo = await servicos.fora(servico, chave);
      if (motivo) motivoFora[servico] = motivo;
      return motivo ? undefined : chave;
    };
    // Áudio antigo só usa o DeepSeek: o teto de gasto da retomada é calculado pelo preço dele.
    const ELEVENLABS_API_KEY = retomada ? undefined : await naOrdem("elevenlabs", readEnv("ELEVENLABS_API_KEY"));
    // Fallback OpenRouter: a chave existe no projeto mas o provedor principal
    // pode estar sem credencial válida (é o caso de produção desde 14/11).
    const OPENROUTER_API_KEY = retomada ? undefined : await naOrdem("openrouter", readEnv("OPENROUTER_API_KEY"));
    // Principal para Ogg/WAV (decisão do dono, 21/12/2026); os demais formatos
    // seguem pelos provedores anteriores, porque o DeepSeek não os recebe.
    const DEEPSEEK_API_KEY = await naOrdem("deepseek", readEnv("DEEPSEEK_API_KEY"));
    if (!ELEVENLABS_API_KEY && !OPENROUTER_API_KEY && !DEEPSEEK_API_KEY) {
      // Sem nenhum provedor na ordem o retry imediato nunca da certo: estado
      // que o webhook nao reivindica; a retomada busca a mensagem depois.
      await persistState({ status: "unavailable" });
      return errorResponse("Transcription provider is unavailable", 500, req);
    }

    // Download audio (prefers service-role storage download for own URLs)
    // Sem injeção (caminho de PRODUÇÃO) a chamada real fica literal — é o que o
    // contrato de ordem acima confere no fonte.
    const downloadResult = deps.downloadAudio
      ? await deps.downloadAudio(audioUrl, log)
      : await downloadAudio(audioUrl, log);
    if ("error" in downloadResult) {
      const status = downloadResult.status ?? 400;
      // O `errorResponse` troca o corpo por "Internal server error" em 5xx
      // (convenção do repositório: corpo próprio em 5xx sai por `jsonResponse`,
      // como o ai-proxy faz com `AiRoutingError`). O 504 do download tem texto
      // em pt-BR que precisa chegar ao cliente.
      if (status >= 500) return jsonResponse({ error: downloadResult.error }, status, req);
      return errorResponse(downloadResult.error, status, req);
    }

    const { buffer: audioBuffer, contentType } = downloadResult;

    if (audioBuffer.byteLength > MAX_AUDIO_SIZE) {
      return errorResponse("Arquivo de áudio grande demais (máximo 25 MB)", 400, req);
    }

    // Determine correct MIME type and file extension — SL-195a: os magic bytes do
    // ARQUIVO decidem; `contentType` e extensão da URL só entram quando o
    // detector não reconhece um áudio conhecido.
    const { mimeType, fileName, source } = resolveTranscriptionAudioFormat(
      audioUrl,
      contentType,
      new Uint8Array(audioBuffer),
    );

    const audioBlob = new Blob([audioBuffer], { type: mimeType });
    log.info("Audio downloaded", {
      size: audioBlob.size,
      type: mimeType,
      originalType: contentType,
      typeSource: source,
    });

    // Fallback: o áudio já está em memória, então trocar de provedor não custa
    // outro download. Usado quando a chave principal falta ou é recusada.
    const transcreverPeloFallback = (motivo: string) =>
      responderComOpenRouter({
        req,
        log,
        apiKey: OPENROUTER_API_KEY as string,
        audioBytes: new Uint8Array(audioBuffer),
        mimeType,
        languageCode: languageCode ?? null,
        messageId: messageId ?? null,
        userId: identity.userId ?? null,
        persistState,
        motivoEntrada: motivo,
        servicos,
        sttTimeoutMs: deps.sttTimeoutMs,
        fetch: deps.fetch,
      });

    if (DEEPSEEK_API_KEY && deepSeekAceita(mimeType)) {
      await persistState({ status: "processing" });
      const inicio = Date.now();
      const resultado = await transcreverViaDeepSeek({
        audio: new Uint8Array(audioBuffer),
        mimeType,
        apiKey: DEEPSEEK_API_KEY,
        fetchImpl: deps.fetch,
        signal: AbortSignal.timeout(deps.sttTimeoutMs ?? STT_TIMEOUT_MS),
      });
      await logAiUsageDetached({
        functionName: "ai-transcribe-audio",
        userId: identity.userId ?? null,
        model: DEEPSEEK_ASR_MODELO,
        durationMs: Date.now() - inicio,
        status: resultado.ok ? "success" : "error",
        errorMessage: resultado.ok
          ? null
          : `deepseek_${resultado.motivo}_${resultado.httpStatus ?? "sem_http"}`,
        usageUnknown: !resultado.ok,
        metadata: {
          provider: "deepseek",
          endpoint: "/v1/tools/asr",
          billing_unit: "second",
          input_bytes: audioBuffer.byteLength,
          audio_seconds: resultado.ok ? resultado.segundos : null,
          http_status: resultado.ok ? 200 : resultado.httpStatus,
          provider_detail: resultado.ok ? null : resultado.detalhe,
        },
      });
      if (resultado.ok) {
        await servicos.atendeu("deepseek");
        await persistState({ transcription: resultado.texto, status: "completed" });
        log.done(200, { transcriptionLength: resultado.texto.length, provider: "deepseek" });
        return jsonResponse(
          {
            transcription: resultado.texto,
            messageId: messageId ?? null,
            words: [],
            audio_events: [],
            speakers: [],
            ...(retomada ? { audio_seconds: resultado.segundos } : {}),
          },
          200,
          req,
        );
      }
      log.error("DeepSeek STT falhou", { ...resultado });
      // Instabilidade é transitória: a mensagem volta a ser tentada. Recusa do
      // áudio, da credencial ou do saldo (4xx) segue para os provedores anteriores.
      const http = resultado.httpStatus;
      // Na retomada, resposta sem texto é do áudio (sem fala): não volta para a busca.
      if (resultado.motivo === "rede" || (resultado.motivo === "resposta" && !retomada) || http === 429 || (http ?? 0) >= 500) {
        await persistState({ status: "failed" });
        return jsonResponse({ error: "Não foi possível transcrever agora. Tente de novo em instantes." }, 502, req);
      }
      const recusa = classificarRecusa("deepseek", http, resultado.detalhe);
      if (recusa && recusa !== "conteudo") await servicos.recusou("deepseek", DEEPSEEK_API_KEY, recusa, http);
      else if (retomada) {
        // O serviço atende e recusou ESTE áudio: marca só ele, senão a retomada o traria de novo.
        await persistState({ status: "rejected" });
        return errorResponse("Audio refused by the transcription provider", 422, req);
      }
    }

    if (!ELEVENLABS_API_KEY) {
      if (!OPENROUTER_API_KEY) {
        // Só chega aqui com o DeepSeek recusando ou sem suporte ao formato, e sem
        // outro provedor: repetir não muda o resultado.
        const formatoRecusado = retomada && !!DEEPSEEK_API_KEY && !deepSeekAceita(mimeType);
        await persistState({ status: formatoRecusado ? "rejected" : "unavailable" });
        return errorResponse("Transcription provider is unavailable", 500, req);
      }
      log.warn("Sem chave do provedor principal; transcrevendo pelo OpenRouter", {
        messageId,
      });
      // Mesmo estado observável do caminho principal: o cliente vê `processing`
      // em vez de um silêncio até a resposta.
      await persistState({ status: "processing" });
      return await transcreverPeloFallback(motivoFora.elevenlabs ? `elevenlabs_fora_${motivoFora.elevenlabs}` : "elevenlabs_ausente");
    }

    const formData = new FormData();
    formData.append("file", audioBlob, fileName);
    formData.append("model_id", "scribe_v2");
    formData.append("language_code", languageCode ?? "por");
    formData.append("tag_audio_events", String(tagAudioEvents));
    formData.append("diarize", String(enableDiarization));

    // Estado observável pelo cliente (realtime) e guarda da idempotência.
    await persistState({ status: "processing" });

    const doFetch = deps.fetch ?? fetch;
    const sttTimeoutMs = deps.sttTimeoutMs ?? STT_TIMEOUT_MS;
    const sttSignal = AbortSignal.timeout(sttTimeoutMs);
    const sttStartedAt = Date.now();
    let response: Response;
    try {
      // G4 — a chamada PAGA ao provedor tem teto: `fetch` pendurado vira 504 em
      // vez de prender o handler. O `signal` também vai no `init` (abort nativo).
      response = await abortable(
        doFetch("https://api.elevenlabs.io/v1/speech-to-text", {
          method: "POST",
          headers: { "xi-api-key": ELEVENLABS_API_KEY },
          body: formData,
          signal: sttSignal,
        }),
        sttSignal,
      );
    } catch (error) {
      const timedOut = isTimeoutError(error);
      // A tentativa pode ter sido cobrada mesmo abortada: o consumo sai aqui também.
      await registrarConsumoDeTranscricao({
        userId: identity.userId,
        status: "error",
        errorMessage: timedOut
          ? "provider_timeout"
          : (error instanceof Error ? error.message : "provider_fetch_failed"),
        httpStatus: null,
        durationMs: Date.now() - sttStartedAt,
        audioBytes: audioBlob.size,
      });
      await persistState({ status: "failed" });
      if (timedOut) {
        log.error("ElevenLabs STT timed out", { timeoutMs: sttTimeoutMs });
        // `jsonResponse` em vez de `errorResponse`: o helper troca o corpo por
        // "Internal server error" em 5xx e o pt-BR não chegaria ao cliente.
        return jsonResponse({ error: "O provedor de transcrição demorou demais para responder" }, 504, req);
      }
      throw error;
    }

    // G4 — a chamada PAGA deixa linha no ledger, com o consumo DECLARADO como
    // desconhecido (`usage_unknown`): o provedor fatura por segundo e não devolve
    // a quantidade nesta rota. Uma linha por chamada, sucesso OU erro do provedor.
    // O corpo da recusa e lido ANTES do ledger: e a unica fonte do MOTIVO, e o
    // ledger e o unico lugar com tela. No caminho de SUCESSO o corpo nao e
    // tocado aqui — quem o consome e o `response.json()` adiante.
    const motivoDoProvedor = response.ok
      ? null
      : (await response.text().catch(() => "")).substring(0, 300);

    await registrarConsumoDeTranscricao({
      userId: identity.userId,
      status: response.ok ? "success" : "error",
      errorMessage: response.ok ? null : `elevenlabs_http_${response.status}`,
      httpStatus: response.status,
      durationMs: Date.now() - sttStartedAt,
      audioBytes: audioBlob.size,
      providerDetail: motivoDoProvedor,
    });

    if (!response.ok) {
      log.error("ElevenLabs STT error", {
        status: response.status,
        detail: motivoDoProvedor,
      });
      if (response.status === 429) {
        await persistState({ status: "failed" });
        return errorResponse("Rate limit exceeded.", 429, req);
      }
      const recusa = classificarRecusa("elevenlabs", response.status, motivoDoProvedor);
      if (recusa) {
        if (recusa !== "conteudo") await servicos.recusou("elevenlabs", ELEVENLABS_API_KEY, recusa, response.status);
        // Repetir no mesmo provedor não adianta agora. O fallback é o único caminho.
        if (OPENROUTER_API_KEY) {
          log.warn("ElevenLabs recusou a chamada; transcrevendo pelo OpenRouter", {
            status: response.status,
            motivo: recusa,
            messageId,
          });
          return await transcreverPeloFallback(`elevenlabs_http_${response.status}`);
        }
        // Sem fallback: o webhook nao reivindica; a retomada busca quando o provedor voltar.
        await persistState({ status: recusa === "conteudo" ? "rejected" : "unavailable" });
        return errorResponse("Transcription provider refused the request.", 401, req);
      }

      if (response.status === 400) {
        await persistState({ status: "failed" });
        return jsonResponse(
          {
            transcription: "",
            messageId,
            words: [],
            audio_events: [],
            speakers: [],
            fallback: true,
            error: "INVALID_AUDIO",
            errorMessage:
              "Não foi possível transcrever este áudio. O formato pode não ser suportado.",
          },
          200,
          req,
        );
      }
      await persistState({ status: "failed" });
      return errorResponse("Failed to transcribe audio", 500, req);
    }

    // IA-025: `text` ausente ou que não é string é saída inválida do provedor
    // — vira `failed`, nunca `completed` vazio. String vazia (áudio sem fala)
    // continua válida, como no caminho OpenRouter.
    const validated = parseModelOutput(TranscriptionProviderOutput, await response.json());
    if (!validated.ok) {
      log.error("Resposta do provedor de transcrição fora do contrato", {
        errors: validated.errors.map((e) => `${e.path || "(raiz)"}: ${e.message}`),
        messageId,
      });
      await persistState({ status: "failed" });
      return jsonResponse({ error: "Resposta do provedor de transcrição inválida" }, 502, req);
    }
    const data = validated.data as { text: string; words?: unknown[]; audio_events?: unknown[]; speakers?: unknown[] };
    const transcription = data.text;
    await servicos.atendeu("elevenlabs");
    // O SERVIDOR grava o texto: a re-execução reusa isto (não paga de novo).
    await persistState({ transcription, status: "completed" });
    log.done(200, { transcriptionLength: transcription.length });

    return jsonResponse(
      {
        transcription,
        messageId,
        words: data.words || [],
        audio_events: data.audio_events || [],
        speakers: data.speakers || [],
      },
      200,
      req,
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    log.error("Unhandled error", { error: msg });
    await persistState({ status: "failed" });
    // Refazer t_eeac9ac7 — 500 sem detalhe interno: a mensagem do provedor (ou
    // de qualquer erro inesperado) fica no log do servidor e o cliente recebe
    // texto fixo em pt-BR. Sai por `jsonResponse` porque o `errorResponse`
    // troca o corpo por "Internal server error" em 5xx (a recusa sugeria
    // `errorResponse`, mas com ele o pt-BR nunca chegaria ao cliente).
    return jsonResponse({ error: "Erro interno ao transcrever o áudio" }, 500, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleTranscribeAudio(req));
}
