/**
 * file-security-scanner — veredito de malware para o arquivo que o atendente
 * quer enviar no WhatsApp (E019, contrato `file-security-scanner@v1`).
 *
 * O antivírus é um ClamAV PRÓPRIO (stack em `docs/security/clamav/`): nenhum
 * arquivo sai para serviço de terceiro. O corpo do pedido são os BYTES do arquivo
 * (`application/octet-stream`), repassados em fluxo ao ClamAV sem guardar na
 * memória: a função tem 256 MB e um anexo pode ter 100 MB. Nome do arquivo,
 * caminho no bucket e credencial NUNCA aparecem no log.
 *
 * Veredito FALHA FECHADA: infectado, antivírus fora do ar, timeout, credencial
 * recusada ou resposta fora do contrato bloqueiam o envio. Só liberam com aviso
 * o antivírus ainda não configurado e o arquivo acima de 100 MiB.
 */
import { handleCors, errorResponse, jsonResponse, Logger, requireAuth, enforceRateLimit } from "../_shared/validation.ts";
import { FILE_SECURITY_CONTRACT_VERSION, FILE_SECURITY_MAX_BYTES } from "../_shared/schemas.ts";

// Abaixo do limite de ociosidade da Edge (150 s).
const TIMEOUT_MS = 120_000;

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

/**
 * Envelopa o fluxo do arquivo num multipart sem juntar os pedaços na memória.
 * `primeiro` é o pedaço já lido para saber se o corpo veio vazio.
 */
function multipartEmFluxo(primeiro: Uint8Array, resto: ReadableStreamDefaultReader<Uint8Array>) {
  const limite = `----scanner-${crypto.randomUUID()}`;
  const texto = new TextEncoder();
  const abre = texto.encode(
    `--${limite}\r\nContent-Disposition: form-data; name="file"; filename="upload"\r\n` +
      "Content-Type: application/octet-stream\r\n\r\n",
  );
  const fecha = texto.encode(`\r\n--${limite}--\r\n`);
  const corpo = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(abre);
      c.enqueue(primeiro);
    },
    async pull(c) {
      const { done, value } = await resto.read();
      if (done) {
        c.enqueue(fecha);
        c.close();
      } else {
        c.enqueue(value);
      }
    },
    cancel: (motivo) => resto.cancel(motivo),
  });
  return { corpo, tipo: `multipart/form-data; boundary=${limite}` };
}

interface Consulta {
  /** Nome da assinatura encontrada, para o registro do bloqueio. */
  assinatura?: string;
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
    const achado = json.find((item) => (item as { Status?: unknown } | null)?.Status === "FOUND") as { Description?: unknown };
    const assinatura = String(achado.Description ?? "").slice(0, 120);
    return { assinatura, veredito: "malicioso", deteccoes: { malicioso: infectados, suspeito: 0, suspeito_total: infectados }, analise_id: null };
  }
  if (status === 200 && situacoes.every((s) => s === "OK")) {
    return { veredito: "limpo", deteccoes: { malicioso: 0, suspeito: 0, suspeito_total: 0 }, analise_id: null };
  }
  return null;
}

export { lerVarredura, multipartEmFluxo };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Deixa rastro de quem tentou enviar um arquivo infectado, quando e em qual
 * conversa. Nunca muda o veredito: se gravar falhar, o envio continua bloqueado.
 * Nome do arquivo e conteúdo não entram no registro.
 */
async function registrarBloqueio(
  req: Request,
  userId: string,
  contatoInformado: string | null,
  assinatura: string | undefined,
  log: Logger,
) {
  try {
    const { createClient } = await import("npm:@supabase/supabase-js@2.87.1");
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const contato = contatoInformado && UUID.test(contatoInformado) ? contatoInformado : null;
    const { error } = await admin.from("audit_logs").insert({
      user_id: userId,
      action: "attachment_blocked_by_antivirus",
      entity_type: "contact",
      entity_id: contato,
      details: { assinatura: assinatura || null, bytes: Number(req.headers.get("content-length")) || null },
      user_agent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    }).abortSignal(AbortSignal.timeout(5_000));
    if (error) log.error("bloqueio não registrado", { code: error.code });
  } catch (err) {
    log.error("bloqueio não registrado", { error: err instanceof Error ? err.message : String(err) });
  }
}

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

  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/octet-stream")) {
    return errorResponse("Envie o arquivo como application/octet-stream", 400, req);
  }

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
  const tamanho = Number(req.headers.get("content-length") ?? 0);
  if (tamanho > FILE_SECURITY_MAX_BYTES) {
    log.warn("arquivo acima do limite do antivírus", { bytes: tamanho });
    await req.body?.cancel();
    return responder("liberado_com_aviso", null, "Arquivo maior que 100 MiB: não é possível verificar antivírus. Enviado sem verificação.");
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
  const leitor = req.body?.getReader();
  let primeiro: Uint8Array | undefined;
  try {
    while (leitor && !primeiro) {
      const { done, value } = await leitor.read();
      if (done) break;
      if (value.length > 0) primeiro = value;
    }
  } catch {
    return errorResponse("Falha ao ler o arquivo enviado", 400, req);
  }
  if (!leitor || !primeiro) return errorResponse("Arquivo vazio", 400, req);

  const envio = multipartEmFluxo(primeiro, leitor);
  try {
    const res = await fetch(`${url}/v2/scan`, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(credencial)}`, "content-type": envio.tipo },
      body: envio.corpo,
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
    if (consulta.veredito === "malicioso") {
      await registrarBloqueio(req, auth.userId, new URL(req.url).searchParams.get("contact_id"), consulta.assinatura, log);
    }
    return responder(consulta.veredito, consulta);
  } catch (err) {
    log.error("antivírus inalcançável", { error: err instanceof Error ? err.message : String(err) });
    return responder("indisponivel", null);
  }
});
