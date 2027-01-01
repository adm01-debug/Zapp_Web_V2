/**
 * deep-link-draft — rascunho de mensagem entregue por referência (E339 / #4086).
 *
 * Contrato (issue #4086, emissor externo):
 *   POST /functions/v1/deep-link-draft
 *   Authorization: Bearer <JWT do usuário do emissor>
 *   body  { telefone, texto, origem?, ref? }
 *   201   { referencia, url? }           (nunca devolve o texto; `url` só com
 *                                         ZAPP_PUBLIC_URL configurada)
 *
 * Abertura (quem clicou no link, logado no Zapp):
 *   POST /functions/v1/deep-link-draft
 *   Authorization: Bearer <JWT do atendente>
 *   body  { draft: "<32 hex>" }
 *   200   { texto }   |  404 { erro: "rascunho_indisponivel" }
 *
 * Regras:
 *   - autorização ANTES de parsear o corpo; sem JWT válido e usuário ativo → 401;
 *   - o emissor recebe só a referência; o texto sai no corpo da resposta de
 *     abertura, uma única vez, para o destinatário logado, antes do prazo;
 *   - inválida, vencida, usada ou de outro destinatário → mesma recusa genérica;
 *   - o texto nunca é logado nem devolvido no erro.
 */
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import {
  checkRateLimit,
  errorResponse,
  getClientIP,
  handleCors,
  internalErrorResponse,
  jsonResponse,
  Logger,
  requireEnv,
} from "../_shared/validation.ts";

const TEXTO_MAX = 2000;
const DESTINATARIO = /^[0-9]{8,15}$/;
const REFERENCIA = /^[0-9a-f]{32}$/;
const RECUSA = "rascunho_indisponivel";

type Usuario = { id: string };

function comoTexto(valor: unknown): string | null {
  return typeof valor === "string" ? valor : null;
}

function normalizarTelefone(valor: unknown): string | null {
  const bruto = comoTexto(valor);
  if (!bruto) return null;
  const digitos = bruto.replace(/\D/g, "");
  return DESTINATARIO.test(digitos) ? digitos : null;
}

function opcionalCurto(valor: unknown, max: number): string | null {
  const texto = comoTexto(valor)?.trim();
  if (!texto) return null;
  return texto.slice(0, max);
}

async function usuarioAutenticado(req: Request, log: Logger): Promise<Usuario | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const url = requireEnv("SUPABASE_URL");
  const anon = createClient(url, requireEnv("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data, error } = await anon.auth.getUser();
  if (error || !data?.user) return null;
  const admin = createClient(url, requireEnv("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: perfil, error: erroPerfil } = await admin
    .from("profiles")
    .select("is_active")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (erroPerfil) {
    log.error("perfil_indisponivel", { erro: erroPerfil.message });
    return null;
  }
  if (!perfil || perfil.is_active !== true) return null;
  return { id: data.user.id };
}

export async function handleRequest(req: Request): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  const log = new Logger("deep-link-draft");
  if (req.method !== "POST") return errorResponse("metodo nao permitido", 405, req);

  const ip = getClientIP(req);
  const { allowed } = checkRateLimit(`deep-link-draft:${ip}`, 60, 60_000);
  if (!allowed) return errorResponse("muitas chamadas", 429, req, 60);

  try {
    const usuario = await usuarioAutenticado(req, log);
    if (!usuario) return errorResponse("nao autorizado", 401, req);

    let corpo: Record<string, unknown>;
    try {
      const lido: unknown = await req.json();
      if (!lido || typeof lido !== "object" || Array.isArray(lido)) {
        return errorResponse("corpo invalido", 400, req);
      }
      corpo = lido as Record<string, unknown>;
    } catch {
      return errorResponse("JSON invalido", 400, req);
    }

    const admin = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false },
    });

    // Abertura por referência: o destinatário logado vê se é a vez dele.
    const draft = comoTexto(corpo.draft);
    if (draft !== null) {
      const referencia = draft.toLowerCase();
      if (!REFERENCIA.test(referencia)) return jsonResponse({ erro: RECUSA }, 404, req);
      const { data, error } = await admin.rpc("abrir_rascunho_deep_link", {
        p_usuario: usuario.id,
        p_referencia: referencia,
      });
      if (error) return internalErrorResponse(error, req);
      if (typeof data !== "string" || data.length === 0) return jsonResponse({ erro: RECUSA }, 404, req);
      return jsonResponse({ texto: data }, 200, req);
    }

    // Emissão: o texto completo vai para o banco; o emissor recebe só a referência.
    const telefone = normalizarTelefone(corpo.telefone ?? corpo.destinatario);
    const texto = comoTexto(corpo.texto);
    if (!telefone) return errorResponse("destinatario invalido", 400, req);
    if (texto === null || texto.trim().length === 0) return errorResponse("texto obrigatorio", 400, req);
    if (texto.length > TEXTO_MAX) return errorResponse(`texto acima de ${TEXTO_MAX} caracteres`, 400, req);

    const { data, error } = await admin.rpc("criar_rascunho_deep_link", {
      p_autor: usuario.id,
      p_destinatario: telefone,
      p_texto: texto,
      p_origem: opcionalCurto(corpo.origem, 80),
      p_ref: opcionalCurto(corpo.ref, 200),
    });
    if (error) return internalErrorResponse(error, req);
    if (typeof data !== "string" || !REFERENCIA.test(data)) return internalErrorResponse(new Error("referencia invalida"), req);
    const base = (Deno.env.get("ZAPP_PUBLIC_URL") ?? "").replace(/\/+$/, "");
    const url = base ? `${base}/?view=inbox&draft=${data}` : undefined;
    return jsonResponse({ referencia: data, ...(url ? { url } : {}) }, 201, req);
  } catch (err) {
    return internalErrorResponse(err, req);
  }
}

if (import.meta.main) Deno.serve(handleRequest);
