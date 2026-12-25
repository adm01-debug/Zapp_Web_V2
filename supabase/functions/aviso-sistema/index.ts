/**
 * `aviso-sistema` — porta assinada dos avisos aos colaboradores no chat interno.
 *
 * Outro SISTEMA chama (n8n, Promo 360...), sem usuario logado: verify_jwt=false e a
 * autenticacao e o HMAC de `${x-timestamp}.${corpo}` com o segredo do sistema em
 * `AVISO_SISTEMA_SEGREDO_<SISTEMA>` (varios por virgula = rotacao). Sem segredo
 * configurado, tudo e recusado. A gravacao e toda da RPC `enviar_aviso_sistema`.
 * Contrato: docs/integracoes/avisos-de-sistema.md.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  CABECALHO_ASSINATURA,
  CABECALHO_TIMESTAMP,
  conferirAssinatura,
} from "../_shared/promo-tarefas/assinatura.ts";

export const CABECALHO_SISTEMA = "x-sistema";
const CORPO_MAXIMO = 8_000;
const SEGREDO_MINIMO = 32;

export interface Aviso {
  chave: string;
  consultar: boolean;
  titulo: string | null;
  texto: string | null;
  colaboradorId: string | null;
  email: string | null;
}

export interface Deps {
  lerSegredo: (nome: string) => string | undefined;
  rpc: (args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
  agoraMs?: () => number;
}

function resposta(status: number, corpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
}

function recusa(status: number, erro: string): Response {
  return resposta(status, { ok: false, erro });
}

function texto(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim();
  return limpo.length > 0 && limpo.length <= maximo ? limpo : null;
}

export function lerAviso(corpo: string): Aviso | { erro: string } {
  let dados: Record<string, unknown>;
  try {
    dados = JSON.parse(corpo);
  } catch {
    return { erro: "json_invalido" };
  }
  if (dados === null || typeof dados !== "object" || Array.isArray(dados)) return { erro: "json_invalido" };

  const acao = dados.acao ?? "enviar";
  if (acao !== "enviar" && acao !== "consultar") return { erro: "acao_invalida" };
  const consultar = acao === "consultar";

  const chave = texto(dados.chave_de_repeticao, 120);
  if (chave === null) return { erro: "chave_de_repeticao_invalida" };

  const destino = (dados.destinatario ?? {}) as Record<string, unknown>;
  const colaboradorId = texto(destino.colaborador_id, 80);
  const email = texto(destino.email, 254);
  if ((colaboradorId === null) === (email === null)) return { erro: "destinatario_invalido" };

  if (consultar) return { chave, consultar, titulo: null, texto: null, colaboradorId, email };

  const titulo = texto(dados.titulo, 120);
  if (titulo === null || /[\r\n]/.test(titulo)) return { erro: "titulo_invalido" };
  const mensagem = texto(dados.texto, 700);
  if (mensagem === null) return { erro: "texto_invalido" };
  return { chave, consultar, titulo, texto: mensagem, colaboradorId, email };
}

export async function tratar(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== "POST") return recusa(405, "metodo_nao_permitido");

  const corpo = await req.text();
  if (corpo.length > CORPO_MAXIMO) return recusa(413, "corpo_grande_demais");

  // Sistema desconhecido, sem segredo e assinatura errada respondem igual.
  const sistema = req.headers.get(CABECALHO_SISTEMA) ?? "";
  if (!/^[a-z0-9_]{2,40}$/.test(sistema)) return recusa(401, "nao_autorizado");
  const segredos = (deps.lerSegredo(`AVISO_SISTEMA_SEGREDO_${sistema.toUpperCase()}`) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length >= SEGREDO_MINIMO);
  const assinatura = await conferirAssinatura({
    segredos,
    assinatura: req.headers.get(CABECALHO_ASSINATURA),
    timestamp: req.headers.get(CABECALHO_TIMESTAMP),
    corpo,
    agoraMs: deps.agoraMs?.(),
  });
  if (!assinatura.ok) return recusa(401, "nao_autorizado");

  const aviso = lerAviso(corpo);
  if ("erro" in aviso) return recusa(400, aviso.erro);

  const { data, error } = await deps.rpc({
    p_sistema: sistema,
    p_chave: aviso.chave,
    p_titulo: aviso.titulo,
    p_texto: aviso.texto,
    p_colaborador_id: aviso.colaboradorId,
    p_email: aviso.email,
    p_consultar: aviso.consultar,
  });
  if (error !== null) {
    console.error("[aviso-sistema] falha na gravacao:", error.code ?? "", error.message);
    return recusa(503, "indisponivel");
  }

  const saida = (data ?? {}) as Record<string, unknown>;
  switch (saida.resultado) {
    case "entregue":
    case "duplicado":
      return resposta(200, { ok: true, ...saida });
    case "sem_destinatario":
      return resposta(422, { ok: false, ...saida });
    case "desconhecido":
      return resposta(404, { ok: false, ...saida });
    default:
      console.error("[aviso-sistema] resultado inesperado da RPC");
      return recusa(503, "indisponivel");
  }
}

if (import.meta.main) {
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  Deno.serve((req) =>
    tratar(req, {
      lerSegredo: (nome) => Deno.env.get(nome),
      rpc: async (args) => await supabase.rpc("enviar_aviso_sistema", args),
    })
  );
}
