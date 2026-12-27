// import-archived-media — devolve à mensagem o arquivo que o Zapp não guardou, a partir de uma
// cópia de segurança que está em outra máquina.
//
// Quem chama é um script nosso (scripts/midia/importar-do-arquivo.mjs), nunca uma tela. A máquina
// da cópia não recebe chave de serviço: ela só tem o segredo desta função, e o segredo só permite
// preencher mídia que está FALTANDO. Sem o segredo configurado a função fica desligada — é assim
// que se liga e desliga a recuperação.
//
//   prepare → confere a mensagem e devolve um endereço de envio de uso único
//   (o script envia o arquivo direto ao Storage)
//   confirm → relê o arquivo no Storage, confere SHA-256, tamanho e formato e só então liga à mensagem
//   record  → registra o resultado sem arquivo (não encontrado, em dúvida, erro)
//   message → grava, na data original e sem disparar nada, a mensagem que o Zapp nunca recebeu; o
//             anexo dela, se houver, segue pelo prepare/confirm acima
//   check   → diz quais mensagens de uma conversa da cópia faltam aqui
//   report  → avisa os administradores do resultado da ronda diária; se o aviso não puder ser gravado,
//             responde erro, para a ronda falhar à vista de alguém
//
// Garantias: arquivo já guardado nunca é trocado; o link original fica em
// `messages.media_meta.recuperacao`; repetir a chamada não duplica nada; nenhum conteúdo, nome ou
// telefone entra em log ou resposta.

import { createHash } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, internalErrorResponse, jsonResponse, Logger, requireEnv } from "../_shared/validation.ts";
import { parseOrReject } from "../_shared/contract-kit.ts";
import { ImportArchivedMediaSchema } from "../_shared/request-contracts.ts";
import { conferirAssinatura, lerSegredos } from "../_shared/promo-tarefas/assinatura.ts";
import { documentBytesMatch, documentContentType, documentExtension, isValidMediaBytes } from "../_shared/evolution-media.ts";
import { isStoredMediaUrl, withoutNotStoredMark } from "../_shared/media-not-stored.ts";
import { matchConversation, type StoredItem } from "./match.ts";

export const RECOVERY_META_KEY = "recuperacao";
export const MAX_ARCHIVED_BYTES = 100 * 1024 * 1024;
const IMPORTABLE_TYPES = ["image", "video", "audio", "document"];
const HEAD_BYTES = 1024;
const MAX_COMPARED = 1_000;
const WINDOW_MS = 30 * 60_000;

export interface ArchivedMessage {
  id: string;
  contact_id: string | null;
  message_type: string;
  external_id: string | null;
  media_url: string | null;
  is_deleted: boolean | null;
  media_meta: Record<string, unknown> | null;
}

export interface StoredObject {
  size: number;
  contentType: string;
}

export interface ObjectDigest {
  sha256: string;
  bytes: number;
  head: Uint8Array;
}

export interface RecoveredMessage {
  connection_id: string;
  phone: string;
  name?: string | null;
  content: string;
  message_type: string;
  created_at: string;
  source: string;
  source_id: string;
}

export interface DailyReport {
  day: string;
  checked: number;
  missing: number;
  recovered: number;
  failures: number;
  problem?: string;
}

export interface ImportPorts {
  conversationMessages(phone: string, from: string, to: string): Promise<StoredItem[]>;
  notifyAdmins(dedupeKey: string, message: string, metadata: Record<string, unknown>): Promise<number>;
  importMessage(message: RecoveredMessage): Promise<{ message_id: string; outcome: string }>;
  loadMessage(id: string): Promise<ArchivedMessage | null>;
  findObject(bucket: string, path: string): Promise<StoredObject | null>;
  createUpload(bucket: string, path: string): Promise<string>;
  digestObject(bucket: string, path: string): Promise<ObjectDigest>;
  publicUrl(bucket: string, path: string): string;
  /** Só grava se `media_url` ainda for o que foi lido: quem guardou antes ganha. */
  updateMessage(row: ArchivedMessage, values: Record<string, unknown>): Promise<boolean>;
}

export interface ImportDeps {
  secrets?: string[];
  ports?: ImportPorts;
  now?: Date;
}

/** SHA-256 em fluxo: o arquivo não fica inteiro na memória da função. */
export async function digestStream(body: ReadableStream<Uint8Array>): Promise<ObjectDigest> {
  const hash = createHash("sha256");
  const head = new Uint8Array(HEAD_BYTES);
  let bytes = 0;
  for await (const chunk of body) {
    if (bytes < HEAD_BYTES) head.set(chunk.subarray(0, HEAD_BYTES - bytes), bytes);
    hash.update(chunk);
    bytes += chunk.length;
    if (bytes > MAX_ARCHIVED_BYTES) throw new Error("arquivo acima do limite");
  }
  return { sha256: hash.digest("hex"), bytes, head: head.slice(0, Math.min(bytes, HEAD_BYTES)) };
}

function buildPorts(): ImportPorts {
  const service = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
  return {
    async conversationMessages(phone, from, to) {
      const { data: variants, error: variantsError } = await service.rpc("phone_variants", { p_phone: phone });
      if (variantsError) throw new Error(`phone_variants: ${variantsError.code ?? "erro"}`);
      const { data: contacts, error: contactsError } = await service.from("contacts").select("id").in("phone", variants as string[]);
      if (contactsError) throw new Error(`contatos: ${contactsError.code ?? "erro"}`);
      if (!contacts?.length) return [];
      const { data, error } = await service.from("messages").select("id, created_at, message_type, content, media_url")
        .in("contact_id", contacts.map((c) => c.id)).eq("sender", "contact")
        .gte("created_at", from).lte("created_at", to).order("created_at").limit(MAX_COMPARED);
      if (error) throw new Error(`mensagens: ${error.code ?? "erro"}`);
      // Lista cortada faria mensagem presente parecer ausente.
      if ((data ?? []).length >= MAX_COMPARED) throw new Error("mensagens: janela grande demais");
      return (data ?? []) as StoredItem[];
    },
    async notifyAdmins(dedupeKey, message, metadata) {
      const { data: admins, error: adminsError } = await service.from("user_roles").select("user_id").eq("role", "admin");
      if (adminsError) throw new Error(`administradores: ${adminsError.code ?? "erro"}`);
      let warned = 0;
      for (const admin of (admins ?? []) as { user_id: string }[]) {
        const { error } = await service.from("notifications").insert({
          user_id: admin.user_id, title: "Mensagens que não tinham chegado ao Zapp", type: "warning",
          dedupe_key: dedupeKey, message, metadata,
        });
        // 23505: o aviso deste dia já existe.
        if (!error || error.code === "23505") warned += 1;
        else console.error("[import-archived-media] aviso:", error.code ?? "erro");
      }
      return warned;
    },
    async importMessage(message) {
      const { data, error } = await service.rpc("import_recovered_message", {
        p_connection_id: message.connection_id, p_phone: message.phone, p_name: message.name ?? null,
        p_content: message.content, p_message_type: message.message_type, p_created_at: message.created_at,
        p_source: message.source, p_source_id: message.source_id,
      });
      if (error) throw new Error(`import_recovered_message: ${error.code ?? "erro"}`);
      const row = (Array.isArray(data) ? data[0] : data) as { message_id: string; outcome: string } | null;
      if (!row?.message_id) throw new Error("import_recovered_message: sem retorno");
      return row;
    },
    async loadMessage(id) {
      const { data, error } = await service.from("messages")
        .select("id, contact_id, message_type, external_id, media_url, is_deleted, media_meta").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as ArchivedMessage | null;
    },
    async findObject(bucket, path) {
      const { data, error } = await service.storage.from(bucket).info(path);
      if (error) {
        const status = Number((error as { status?: number; statusCode?: string }).status ?? (error as { statusCode?: string }).statusCode);
        if (status === 404 || status === 400) return null;
        throw error;
      }
      return { size: Number(data.size ?? 0), contentType: data.contentType ?? "" };
    },
    async createUpload(bucket, path) {
      const { data, error } = await service.storage.from(bucket).createSignedUploadUrl(path, { upsert: false });
      if (error) throw error;
      return data.signedUrl;
    },
    async digestObject(bucket, path) {
      const { data, error } = await service.storage.from(bucket).createSignedUrl(path, 60);
      if (error) throw error;
      const response = await fetch(data.signedUrl, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok || !response.body) throw new Error(`leitura do arquivo: ${response.status}`);
      return digestStream(response.body);
    },
    publicUrl: (bucket, path) => service.storage.from(bucket).getPublicUrl(path).data.publicUrl,
    async updateMessage(row, values) {
      const query = service.from("messages").update(values, { count: "exact" }).eq("id", row.id);
      const { error, count } = await (row.media_url === null ? query.is("media_url", null) : query.eq("media_url", row.media_url));
      if (error) throw error;
      return count === 1;
    },
  };
}

function refusal(row: ArchivedMessage | null): { status: string; code: number } | null {
  if (!row) return { status: "mensagem_inexistente", code: 404 };
  if (isStoredMediaUrl(row.media_url)) return { status: "ja_guardado", code: 200 };
  if (row.is_deleted === true) return { status: "apagada", code: 409 };
  if (!IMPORTABLE_TYPES.includes(row.message_type) || !row.contact_id) return { status: "tipo_recusado", code: 409 };
  return null;
}

const MEDIA_CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  mp4: "video/mp4", webm: "video/webm", ogg: "audio/ogg", oga: "audio/ogg", mp3: "audio/mpeg", wav: "audio/wav",
};

/**
 * Onde o arquivo fica. Mesma pasta do recebimento (contato/tipo), que é a que as regras de acesso
 * conhecem; a assinatura no nome impede que um envio caia por cima de outro arquivo.
 */
export function objectFor(row: ArchivedMessage, sha256: string, fileName: string, mimetype: string | null | undefined) {
  const extension = documentExtension(fileName, mimetype);
  const contentType = row.message_type === "document"
    ? documentContentType(mimetype)
    : MEDIA_CONTENT_TYPES[extension] ?? "application/octet-stream";
  const name = (row.external_id ?? row.id).replace(/[^a-zA-Z0-9]/g, "");
  return {
    bucket: row.message_type === "audio" ? "audio-messages" : "whatsapp-media",
    path: `${row.contact_id}/${row.message_type}/${name}-${sha256.slice(0, 16)}.${extension}`,
    extension,
    contentType,
  };
}

/** Texto do aviso, sem nome, telefone nem conteúdo. null quando o dia fechou certo. */
export function reportMessage(report: DailyReport): string | null {
  const day = report.day.split("-").reverse().slice(0, 2).join("/");
  if (report.problem) return `A conferência de mensagens de ${day} não terminou: ${report.problem}. Pode faltar mensagem de cliente no Zapp.`;
  if (report.missing === 0 && report.failures === 0) return null;
  const pending = report.missing - report.recovered;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return `Em ${day}, ${plural(report.missing, "mensagem de cliente não tinha", "mensagens de cliente não tinham")} chegado ao Zapp. ` +
    `${plural(report.recovered, "foi recuperada", "foram recuperadas")}, na hora original` +
    (pending > 0 || report.failures > 0 ? `; ${plural(Math.max(pending, report.failures), "ainda falta", "ainda faltam")}.` : ".");
}

export async function handleImportArchivedMedia(req: Request, deps: ImportDeps = {}): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const log = new Logger("import-archived-media");
  try {
    if (req.method !== "POST") return jsonResponse({ status: "metodo_recusado" }, 405, req);
    const raw = await req.text();
    const signature = await conferirAssinatura({
      segredos: deps.secrets ?? lerSegredos(Deno.env.get("MEDIA_ARCHIVE_IMPORT_SECRET")),
      assinatura: req.headers.get("x-webhook-signature"),
      timestamp: req.headers.get("x-timestamp"),
      corpo: raw,
      agoraMs: deps.now?.getTime(),
    });
    if (signature.ok === false) {
      const code = signature.motivo === "sem_segredo" ? 503 : 401;
      log.done(code, { reason: signature.motivo });
      return jsonResponse({ status: signature.motivo === "sem_segredo" ? "desligada" : "negado" }, code, req);
    }

    let body: unknown;
    try { body = JSON.parse(raw); } catch { body = undefined; }
    const parsed = parseOrReject(req, body, ImportArchivedMediaSchema);
    if (parsed.ok === false) { log.done(422); return parsed.response; }
    const input = parsed.data;
    const ports = deps.ports ?? buildPorts();
    const at = (deps.now ?? new Date()).toISOString();
    const finish = (status: string, code = 200, extra: Record<string, unknown> = {}) => {
      log.done(code, { action: input.action, message_id: "message_id" in input ? input.message_id : extra.message_id, status });
      return jsonResponse({ status, ...extra }, code, req);
    };

    if (input.action === "check") {
      const times = input.items.map((item) => Date.parse(item.created_at));
      const stored = await ports.conversationMessages(
        input.phone,
        new Date(Math.min(...times) - WINDOW_MS).toISOString(),
        new Date(Math.max(...times) + WINDOW_MS).toISOString(),
      );
      return finish("comparado", 200, { ...matchConversation(input.items, stored) });
    }
    if (input.action === "report") {
      const text = reportMessage(input);
      if (!text) return finish("nada_a_avisar");
      const { action: _action, source, ...numbers } = input;
      const warned = await ports.notifyAdmins(`message-watch:${source}:${input.day}`, text, numbers);
      return warned > 0 ? finish("avisado") : finish("ninguem_avisado", 500);
    }
    if (input.action === "message") {
      const { action: _action, ...message } = input;
      const result = await ports.importMessage(message);
      return finish(result.outcome, 200, { message_id: result.message_id });
    }

    const row = await ports.loadMessage(input.message_id);
    const refused = refusal(row);
    if (refused || !row) return finish(refused?.status ?? "mensagem_inexistente", refused?.code ?? 404);

    if (input.action === "record") {
      const saved = await ports.updateMessage(row, {
        media_meta: { ...(row.media_meta ?? {}), [RECOVERY_META_KEY]: { status: input.result, origem: input.source, em: at } },
      });
      return finish(saved ? "registrado" : "mudou_no_caminho", saved ? 200 : 409);
    }

    const target = objectFor(row, input.sha256, input.file_name, input.mimetype);
    const stored = await ports.findObject(target.bucket, target.path);
    if (input.action === "prepare") {
      if (stored) return finish("ja_enviado");
      return finish("enviar", 200, {
        upload_url: await ports.createUpload(target.bucket, target.path), content_type: target.contentType,
      });
    }

    if (!stored) return finish("arquivo_ausente", 409);
    if (stored.contentType.split(";")[0].trim() !== target.contentType) return finish("tipo_diferente", 409);
    if (stored.size !== input.bytes) return finish("tamanho_diferente", 409);
    const digest = await ports.digestObject(target.bucket, target.path);
    if (digest.sha256 !== input.sha256 || digest.bytes !== input.bytes) return finish("assinatura_diferente", 409);
    const readable = row.message_type === "document"
      ? documentBytesMatch(digest.head, target.extension)
      : isValidMediaBytes(digest.head, row.message_type);
    if (!readable) return finish("formato_diferente", 409);

    const saved = await ports.updateMessage(row, {
      media_url: ports.publicUrl(target.bucket, target.path),
      media_type: row.message_type,
      media_mimetype: target.contentType,
      media_size: input.bytes,
      media_meta: {
        ...withoutNotStoredMark(row.media_meta),
        [RECOVERY_META_KEY]: {
          status: "recuperado", origem: input.source, origem_id: input.source_id, sha256: input.sha256, em: at,
          link_original: row.media_url,
        },
      },
    });
    return finish(saved ? "recuperado" : "mudou_no_caminho", saved ? 200 : 409);
  } catch (error) {
    log.error("falha na importação", { error: error instanceof Error ? error.message : "erro" });
    return internalErrorResponse(error, req);
  }
}

if (import.meta.main) Deno.serve((req) => handleImportArchivedMedia(req));
