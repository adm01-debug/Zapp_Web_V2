/**
 * file-security-scanner — veredito de malware para o arquivo que o atendente
 * quer enviar no WhatsApp (E019, contrato `file-security-scanner@v1`).
 *
 * Só a CARGA (`data_base64`) entra pelo corpo; nome do arquivo, caminho no
 * bucket e chave do provedor NUNCA aparecem no log nem na trilha de auditoria.
 *
 * Veredito FALHA FECHADA: malicioso, suspeito, serviço indisponível, timeout,
 * resposta fora do contrato e hash inalcançável bloqueiam o envio. O único
 * caminho que libera com aviso é a falta de recurso declarado — segredo
 * ausente/recusado (403 do serviço) e arquivo acima de 32 MiB (limite de upload
 * direto do VirusTotal). Qualquer outro erro é falha técnica, não motivo de
 * liberação.
 */
import { handleCors, errorResponse, jsonResponse, Logger, requireAuth, enforceRateLimit } from "../_shared/validation.ts";
import { FileSecurityRequestSchema, FILE_SECURITY_CONTRACT_VERSION } from "../_shared/schemas.ts";

const VIRUSTOTAL_API = "https://www.virustotal.com/api/v3";
const MAX_BYTES = 32 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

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
  /** Nome interno do arquivo no VirusTotal, para o atendente consultar o laudo. */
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

/** Copia para um ArrayBuffer proprio: `subtree.digest` e `Blob` recusam o buffer compartilhado. */
function copiar(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copia = new Uint8Array(new ArrayBuffer(bytes.length));
  copia.set(bytes);
  return copia;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", copiar(bytes));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface Consulta {
  veredito: Veredito;
  deteccoes: RespostaScanner["deteccoes"];
  analise_id: string | null;
}

/** Traduz a resposta de `files/{hash}`. 404 = arquivo desconhecido → sobe para análise. */
function lerArquivo(json: unknown): Consulta | null {
  const atributos = (json as { data?: { attributes?: Record<string, unknown> } } | null)?.data?.attributes;
  if (!atributos || typeof atributos !== "object") return null;
  const stats = (atributos.last_analysis_stats ?? {}) as Record<string, unknown>;
  const numero = (v: unknown) => (typeof v === "number" ? v : 0);
  const malicioso = numero(stats.malicious);
  const suspeito = numero(stats.suspicious);
  const total = numero(stats["suspicious"]) + numero(stats["undetected"]) + numero(stats["harmless"]) + malicioso + numero(stats["timeout"]) + numero(stats["failure"]);
  const deteccoes = { malicioso, suspeito, suspeito_total: malicioso + suspeito };
  const analise_id = typeof atributos.last_analysis_id === "string" ? atributos.last_analysis_id : null;
  if (malicioso > 0) return { veredito: "malicioso", deteccoes, analise_id };
  if (suspeito > 0) return { veredito: "suspeito", deteccoes, analise_id };
  // Ainda sem laudo completo (motor pendente) não é "limpo": falha fechado.
  if (total === 0) return null;
  return { veredito: "limpo", deteccoes, analise_id };
}

/** Traduz o aceite do upload (`data.id` = analisador + `data.type` = "analysis"). */
function lerAceiteAnalise(json: unknown): Consulta | null {
  const data = (json as { data?: { id?: unknown } } | null)?.data;
  const id = typeof data?.id === "string" ? data.id : null;
  if (!id) return null;
  // Acabou de subir: nenhum laudo existe ainda. Tratar como suspeito seria esconder
  // a informação; tratar como limpo seria liberar o que ninguém examinou.
  return { veredito: "indisponivel", deteccoes: null, analise_id: id };
}

export { base64ParaBytes, sha256Hex, lerArquivo, lerAceiteAnalise };

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const log = new Logger("file-security-scanner");
  if (req.method !== "POST") return errorResponse("Method not allowed", 405, req);

  // 1. Autenticação antes de qualquer efeito (rate limit, Storage, auditoria).
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;

  const rl = await enforceRateLimit(`file-security-scanner:${auth.userId}`, 5, 60_000, { req });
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

  // 2. Limite de upload direto do VirusTotal: libera com aviso (recurso, não falha).
  if (bytes.length > MAX_BYTES) {
    log.warn("arquivo acima do limite do provedor", { bytes: bytes.length });
    return responder("liberado_com_aviso", null, "Arquivo maior que 32 MiB: não é possível verificar antivírus. Enviado sem verificação.");
  }

  const apiKey = Deno.env.get("VIRUSTOTAL_API_KEY")?.trim();
  if (!apiKey) {
    // Segredo não configurado = recurso ausente. Não é falha do arquivo.
    log.warn("VIRUSTOTAL_API_KEY ausente; liberando com aviso");
    return responder("liberado_com_aviso", null, "Verificação antivírus não está configurada neste ambiente. Enviado sem verificação.");
  }

  const hash = await sha256Hex(bytes);
  const chamar = async (caminho: string, init: RequestInit = {}): Promise<{ status: number; json: unknown } | null> => {
    try {
      const res = await fetch(`${VIRUSTOTAL_API}/${caminho}`, {
        ...init,
        headers: { "x-apikey": apiKey, ...(init.headers as Record<string, string> | undefined) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const texto = await res.text();
      let json: unknown = null;
      try { json = texto ? JSON.parse(texto) : null; } catch { json = null; }
      return { status: res.status, json };
    } catch (err) {
      log.error("falha ao consultar o provedor", { caminho, error: err instanceof Error ? err.message : String(err) });
      return null;
    }
  };

  // 3. Consulta por hash: nada é enviado ao provedor além do resumo.
  const porHash = await chamar(`files/${hash}`);
  if (!porHash) return responder("indisponivel", null);
  if (porHash.status === 200) {
    const consulta = lerArquivo(porHash.json);
    if (!consulta) return responder("indisponivel", null);
    return responder(consulta.veredito, consulta);
  }
  // 401/403: chave recusada. 429/5xx: serviço indisponível. Ambos são falha fechada,
  // exceto a recusa da chave, que é ausência de recurso declarada no contrato.
  if (porHash.status === 401 || porHash.status === 403) {
    log.warn("chave do provedor recusada; liberando com aviso", { status: porHash.status });
    return responder("liberado_com_aviso", null, "A verificação antivírus está indisponível (credencial recusada). Enviado sem verificação.");
  }
  if (porHash.status !== 404) return responder("indisponivel", null);

  // 4. Arquivo desconhecido: sobe a carga para análise e falha fechado até o laudo.
  const form = new FormData();
  form.append("file", new Blob([copiar(bytes)]), "upload");
  const subida = await chamar("files", { method: "POST", body: form });
  if (!subida || (subida.status !== 200 && subida.status !== 201)) return responder("indisponivel", null);
  const aceite = lerAceiteAnalise(subida.json);
  log.info("carga enviada para análise", { bytes: bytes.length });
  return responder("indisponivel", aceite, "O arquivo foi submetido à análise antivírus e ainda não tem laudo. Aguarde alguns minutos e envie novamente.");
});
