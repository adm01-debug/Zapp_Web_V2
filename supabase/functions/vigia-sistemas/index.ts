/**
 * vigia-sistemas: de hora em hora, pergunta a cada sistema da lista se ele está vivo e avisa o TI
 * no chat interno do Zapp e por e-mail. Quem vigia o sistema por dentro é o próprio sistema; aqui
 * se percebe quando ele, ou o vigia dele, para.
 *
 * Só o agendador chama (`x-cron-secret`, segredo próprio no Vault). A regra fica em `regra.ts`.
 * Aviso que falha num canal é tentado de novo na ronda seguinte, com a mesma chave: não duplica.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { timingSafeStringEqual, unauthorizedResponse } from "../_shared/cron-secret-auth.ts";
import { handleCors, internalErrorResponse, jsonResponse, Logger, requireEnv } from "../_shared/validation.ts";
import { decidir, type Estado, FORA_DO_AR, JA_LIGADO, type Leitura, lerCorpo, type Sistema } from "./regra.ts";

export const DESTINO = "ti@promobrindes.com.br";
export const SISTEMAS: readonly Sistema[] = [
  { nome: "finance", rotulo: "Finance", url: "https://bwwbeyolnnzppeuhgkcd.supabase.co/functions/v1/health", graves: ["agendador"] },
];

const PRAZO_MS = 10_000;
const TENTATIVAS = 3;
const PAUSA_MS = 5_000;

export interface Deps {
  supabase?: Pick<SupabaseClient, "from" | "rpc">;
  fetch?: typeof fetch;
  agora?: () => Date;
  esperar?: (ms: number) => Promise<void>;
  resendKey?: string | null;
  sistemas?: readonly Sistema[];
}

export async function consultar(url: string, buscar: typeof fetch, esperar: (ms: number) => Promise<void>): Promise<Leitura> {
  let motivo = "sem resposta";
  for (let vez = 1; vez <= TENTATIVAS; vez += 1) {
    try {
      const r = await buscar(url, { headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(PRAZO_MS) });
      if (r.ok) return lerCorpo(await r.json());
      await r.body?.cancel();
      motivo = `HTTP ${r.status}`;
    } catch (erro) {
      motivo = erro instanceof DOMException && erro.name === "TimeoutError" ? "demorou mais de 10 segundos" : "sem conexão";
    }
    if (vez < TENTATIVAS) await esperar(PAUSA_MS);
  }
  return { tipo: "fora", motivo };
}

type Canais = { chat: boolean; email: boolean };

async function avisar(
  db: Pick<SupabaseClient, "rpc">, deps: Deps, log: Logger, chave: string, titulo: string, texto: string, feito: Canais,
): Promise<Canais> {
  const r = { ...feito };
  if (!r.chat) {
    const { data, error } = await db.rpc("enviar_aviso_sistema", {
      p_sistema: "zapp-vigia", p_chave: chave, p_titulo: titulo, p_texto: texto, p_email: DESTINO,
    });
    const resultado = (data as { resultado?: string } | null)?.resultado;
    r.chat = !error && (resultado === "entregue" || resultado === "duplicado");
    if (!r.chat) log.error("aviso no chat interno nao entregue", { chave, resultado: resultado ?? null, error: error?.message ?? null });
  }
  if (!r.email) {
    const chaveResend = "resendKey" in deps ? deps.resendKey : Deno.env.get("RESEND_API_KEY");
    if (!chaveResend) {
      log.error("aviso por e-mail nao enviado: RESEND_API_KEY ausente", { chave });
    } else {
      try {
        const resp = await (deps.fetch ?? fetch)("https://api.resend.com/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${chaveResend}`, "Idempotency-Key": `vigia:${chave}` },
          body: JSON.stringify({ from: "ZAPP Alertas <alertas@promobrindes.com.br>", to: [DESTINO], subject: titulo, text: `${titulo}\n\n${texto}` }),
          signal: AbortSignal.timeout(PRAZO_MS),
        });
        r.email = resp.ok;
        await resp.body?.cancel();
        if (!resp.ok) log.error("aviso por e-mail recusado", { chave, status: resp.status });
      } catch (erro) {
        log.error("aviso por e-mail falhou", { chave, error: erro instanceof Error ? erro.name : "desconhecido" });
      }
    }
  }
  return r;
}

interface Linha extends Estado { sistema: string; chat_ok: boolean; email_ok: boolean; pendente_titulo: string | null; pendente_texto: string | null; pendente_chave: string | null }

export async function vigiar(sistema: Sistema, db: Pick<SupabaseClient, "from" | "rpc">, deps: Deps, log: Logger) {
  const agora = (deps.agora ?? (() => new Date()))();
  const iso = agora.toISOString();
  const { data, error } = await db.from("vigia_estado").select("*").eq("sistema", sistema.nome);
  if (error) throw error;
  const linhas = new Map(((data ?? []) as Linha[]).map((l) => [l.problema, l]));
  const gravar = async (problema: string, campos: Partial<Linha>) => {
    const { error: e } = await db.from("vigia_estado").upsert(
      { ...campos, sistema: sistema.nome, problema, atualizado_em: iso }, { onConflict: "sistema,problema" });
    if (e) throw e;
  };

  // O que ficou por entregar na ronda passada vai primeiro, com a mesma chave.
  for (const l of linhas.values()) {
    if (!l.pendente_chave || !l.pendente_titulo || !l.pendente_texto) continue;
    const r = await avisar(db, deps, log, l.pendente_chave, l.pendente_titulo, l.pendente_texto, { chat: l.chat_ok, email: l.email_ok });
    const completo = r.chat && r.email;
    await gravar(l.problema, { chat_ok: r.chat, email_ok: r.email, ...(completo ? { pendente_chave: null, pendente_titulo: null, pendente_texto: null } : {}) });
  }

  const leitura = await consultar(sistema.url, deps.fetch ?? fetch, deps.esperar ?? ((ms) => new Promise((ok) => setTimeout(ok, ms))));
  if (leitura.tipo === "ok" && !linhas.has(JA_LIGADO)) await gravar(JA_LIGADO, {});
  const d = decidir(sistema, leitura, [...linhas.values()], agora);
  // Nenhum canal funcionou: a ronda tem de sair como falha, senão ninguém fica sabendo.
  let semCanal = false;

  for (const nome of d.semRonda) {
    if (!linhas.get(nome)?.sem_ronda_desde) await gravar(nome, { sem_ronda_desde: iso });
  }
  const enviar = async (problema: string, titulo: string, texto: string, avisos: number, campos: Partial<Linha>) => {
    const chave = `${sistema.nome}:${problema}:${iso.slice(0, 16)}`;
    const r = await avisar(db, deps, log, chave, titulo, texto, { chat: false, email: false });
    const completo = r.chat && r.email;
    if (!r.chat && !r.email) semCanal = true;
    await gravar(problema, {
      ...campos, avisos, chat_ok: r.chat, email_ok: r.email,
      pendente_chave: completo ? null : chave, pendente_titulo: completo ? null : titulo, pendente_texto: completo ? null : texto,
    });
  };
  const aAvisar = new Set(d.avisar.map((p) => p.problema));
  for (const p of d.abertos) {
    const antes = linhas.get(p.problema);
    const aberto_em = antes?.aberto_em ?? iso;
    if (aAvisar.has(p.problema)) await enviar(p.problema, p.titulo, p.texto, (antes?.avisos ?? 0) + 1, { aberto_em, ultimo_aviso_em: iso });
    else if (!antes?.aberto_em) await gravar(p.problema, { aberto_em, ultimo_aviso_em: null });
  }
  for (const problema of d.voltaram) {
    const oque = problema === FORA_DO_AR ? `${sistema.rotulo} voltou a responder` : `${sistema.rotulo}: rotina ${problema} voltou ao normal`;
    await enviar(problema, oque, "O problema avisado antes foi resolvido.", linhas.get(problema)?.avisos ?? 0,
      { aberto_em: null, ultimo_aviso_em: null, sem_ronda_desde: null });
  }
  for (const problema of d.fechar) await gravar(problema, { aberto_em: null, ultimo_aviso_em: null, sem_ronda_desde: null });
  return { sistema: sistema.nome, leitura: leitura.tipo, abertos: d.abertos.map((p) => p.problema), avisados: [...aAvisar], voltaram: d.voltaram, ...(semCanal ? { sem_canal: true } : {}) };
}

export async function handleVigiaSistemas(req: Request, deps: Deps = {}): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  const log = new Logger("vigia-sistemas");
  try {
    const db = deps.supabase ?? createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"));
    const recebido = req.headers.get("x-cron-secret");
    const { data: esperado, error } = recebido ? await db.rpc("get_vigia_sistemas_cron_secret") : { data: null, error: null };
    if (!recebido || error || typeof esperado !== "string" || !esperado || !timingSafeStringEqual(recebido, esperado)) {
      return unauthorizedResponse({ "Content-Type": "application/json" });
    }
    const sistemas = [];
    for (const s of deps.sistemas ?? SISTEMAS) {
      try {
        sistemas.push(await vigiar(s, db, deps, log));
      } catch (erro) {
        // Um sistema com erro não impede a ronda dos outros, mas a ronda sai como falha.
        log.error("ronda falhou", { sistema: s.nome, error: (erro as { message?: string })?.message ?? "desconhecido" });
        sistemas.push({ sistema: s.nome, erro: true });
      }
    }
    return jsonResponse({ sistemas }, sistemas.some((s) => "erro" in s || "sem_canal" in s) ? 500 : 200, req);
  } catch (erro) {
    return internalErrorResponse(erro, req);
  }
}

if (import.meta.main) Deno.serve((req) => handleVigiaSistemas(req));
