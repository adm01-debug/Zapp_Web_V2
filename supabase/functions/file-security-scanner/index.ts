/**
 * file-security-scanner — veredito de malware para o arquivo que o atendente
 * quer enviar no WhatsApp (E019, contrato `file-security-scanner@v1`).
 *
 * O antivírus é um ClamAV PRÓPRIO (stack em `docs/security/clamav/`): nenhum
 * arquivo sai para serviço de terceiro. Só a CARGA (`data_base64`) entra pelo
 * corpo; nome do arquivo, caminho no bucket e credencial NUNCA aparecem no log.
 *
 * Veredito FALHA FECHADA: infectado, antivírus fora do ar, timeout, credencial
 * recusada ou resposta fora do contrato bloqueiam o envio. Só liberam com aviso
 * o antivírus ainda não configurado e o arquivo acima de 32 MiB.
 */
import { handleCors, errorResponse, jsonResponse, Logger, requireAuth, enforceRateLimit } from "../_shared/validation.ts";
import { FileSecurityRequestSchema, FILE_SECURITY_CONTRACT_VERSION } from "../_shared/schemas.ts";

const MAX_BYTES = 32 * 1024 * 1024;
const TIMEOUT_MS = 30_000;

export type Veredito = "limpo" | "malicioso" | "suspeito" | "indisponivel" | "liberado_com_aviso";

export interface RespostaScanner {
  contract: typeof FILE_SECURITY_CONTRACT_VERSION;
  veredito: Veredito;
  /** Só preenchido quando o envio é permitido. */
  liberado: boolean;
  /** Motivo legível para a tela (sem detalhe interno). */
  motivo: string | null;
  /** Detecções por categoria (malicioso/suspeito/indeterminado). */
  deteccoes: { malicioso: number; suspeito: number; suspeito_total: number } | null;
  /** Sem laudo externo no ClamAV: sempre nulo (mantido pelo contrato v1). */
  analise_id: string | null;
}

const VEREDITOS: Record<Veredito, { liberado: boolean; motivo: string | null; status: number }> = {
  limpo: { liberado: true, motivo: null, status: 200 },
  malicioso: { liberado: false, motivo: "O arquivo foi identificado como malicioso por antivírus e não pode ser enviado.", status: 422 },
  suspeito: { liberado: false, motivo: "O arquivo tem detecções suspeitas e não pode ser enviado até ser revisado.", status: 422 },
  indisponivel: { liberado: false, motivo: "Não foi possível verificar o arquivo agora. Tente enviar novamente em alguns instantes.", status: 503 },
  liberado_com_aviso: { liberado: true, motivo: "O arquivo foi liberado sem verificação antivírus.", status: 200 },
};

function base64ParaBytes(base64: string): Uint8Array {
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

/** Copia para um ArrayBuffer proprio: `Blob` recusa o buffer compartilhado. */
function copiar(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copia = new Uint8Array(new ArrayBuffer(bytes.length));
  copia.set(bytes);
  return copia;
}

interface Consulta {
  veredito: Veredito;
  deteccoes: RespostaScanner["deteccoes"];
  analise_id: string | null;
}

/**
 * Traduz a resposta de `POST /v2/scan` (ajilach/clamav-rest): lista de
 * `{ Status, Description, FileName }`, HTTP 200 = limpo e 406 = infectado.
 * Qualquer outra combinação devolve `null` (falha fechada).
 */
function lerVarredura(status: number, json: unknown): Consulta | null {
  if (status !== 200 && status !== 406) return null;
  if (!Array.isArray(json) || json.length === 0) return null;
  const situacoes = json.map((item) => (item as { Status?: unknown } | null)?.Status);
  const infectados = situacoes.filter((s) => s === "FOUND").length;
  if (infectados > 0) {
    return { veredito: "malicioso", deteccoes: { malicioso: infectados, suspeito: 0, suspeito_total: infectados }, analise_id: null };
  }
  if (status === 200 && situacoes.every((s) => s === "OK")) {
    return { veredito: "limpo", deteccoes: { malicioso: 0, suspeito: 0, suspeito_total: 0 }, analise_id: null };
  }
  return null;
}

export { base64ParaBytes, lerVarredura };

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const log = new Logger("file-security-scanner");
  if (req.method !== "POST") return errorResponse("Method not allowed", 405, req);

  // 1. Autenticação antes de qualquer efeito (rate limit, Storage, auditoria).
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;

  const rl = await enforceRateLimit(`file-security-scanner:${auth.userId}`, 30, 60_000, { req });
  if (!rl.allowed) return errorResponse("Rate limit exceeded", 429, req, 60);

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return errorResponse("Corpo JSON inválido", 400, req);
  }
  const parsed = FileSecurityRequestSchema.safeParse(corpo);
  if (!parsed.success) {
    const primeiro = parsed.error.issues[0];
    return errorResponse(`Requisição inválida: ${primeiro?.path.join(".") || "corpo"}`, 400, req);
  }

  let bytes: Uint8Array;
  try {
    bytes = base64ParaBytes(parsed.data.data_base64);
  } catch {
    return errorResponse("data_base64 inválido", 400, req);
  }
  if (bytes.length === 0) return errorResponse("Arquivo vazio", 400, req);

  const responder = (veredito: Veredito, consulta: Consulta | null, motivoExtra?: string) => {
    const base = VEREDITOS[veredito];
    const corpoResposta: RespostaScanner = {
      contract: FILE_SECURITY_CONTRACT_VERSION,
      veredito,
      liberado: base.liberado,
      motivo: motivoExtra ?? base.motivo,
      deteccoes: consulta?.deteccoes ?? null,
      analise_id: consulta?.analise_id ?? null,
    };
    return jsonResponse(corpoResposta, base.status, req);
  };

  // 2. Acima do limite configurado no antivírus: libera com aviso (recurso, não falha).
  if (bytes.length > MAX_BYTES) {
    log.warn("arquivo acima do limite do antivírus", { bytes: bytes.length });
    return responder("liberado_com_aviso", null, "Arquivo maior que 32 MiB: não é possível verificar antivírus. Enviado sem verificação.");
  }

  const url = Deno.env.get("CLAMAV_SCAN_URL")?.trim().replace(/\/+$/, "");
  const credencial = Deno.env.get("CLAMAV_SCAN_AUTH")?.trim();
  if (!url || !credencial) {
    // Antivírus ainda não instalado neste ambiente. Não é falha do arquivo.
    log.warn("CLAMAV_SCAN_URL/CLAMAV_SCAN_AUTH ausentes; liberando com aviso");
    return responder("liberado_com_aviso", null, "Verificação antivírus não está configurada neste ambiente. Enviado sem verificação.");
  }
  // Sem HTTPS a credencial e o arquivo do cliente trafegariam abertos.
  if (!url.startsWith("https://")) {
    log.error("CLAMAV_SCAN_URL sem HTTPS; envio bloqueado");
    return responder("indisponivel", null);
  }

  // 3. A carga vai só para o antivírus da própria empresa, sem nome de arquivo.
  const form = new FormData();
  form.append("file", new Blob([copiar(bytes)]), "upload");
  try {
    const res = await fetch(`${url}/v2/scan`, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(credencial)}` },
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const texto = await res.text();
    let json: unknown = null;
    try { json = texto ? JSON.parse(texto) : null; } catch { json = null; }
    const consulta = lerVarredura(res.status, json);
    if (!consulta) {
      log.error("resposta inesperada do antivírus", { status: res.status });
      return responder("indisponivel", null);
    }
    return responder(consulta.veredito, consulta);
  } catch (err) {
    log.error("antivírus inalcançável", { error: err instanceof Error ? err.message : String(err) });
    return responder("indisponivel", null);
  }
});
