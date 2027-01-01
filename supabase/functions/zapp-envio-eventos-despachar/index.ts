/**
 * `zapp-envio-eventos-despachar` - despacha os avisos de mudanca de estado dos
 * envios feitos por OUTROS SISTEMAS pelo Zapp (E332).
 *
 * Desenho (o mesmo de `cliente-respondeu-despachar`, ja provado em producao):
 *   - fila duravel: `public.zapp_envio_eventos` (migration 20270102040000). Cada
 *     linha nasce do gatilho em `messages` (o mesmo status que o webhook da
 *     Evolution ja atualiza) e e UM aviso por (envio, estado).
 *   - o consumidor ainda nao tem destino cadastrado, entao a entrega e o POST
 *     signado em `ZAPP_ENVIO_DESTINOS` (JSON: {"promo_gifts": "https://..."}).
 *     Sem destino ou sem segredo do consumidor, o aviso NAO queima tentativa:
 *     fica pendente para quando o destino existir.
 *   - o segredo de cada consumidor mora no Vault (`zapp_envio_<project>_secret`,
 *     lido pela RPC `get_zapp_envio_secret`); a URL nunca vai para o banco.
 *
 * Contrato do aviso: `evento: "zapp.envio_atualizado"`, `versao: "1"`, `chave:
 * "envio:<envio_id>:<estado>"`, `sistema: <project>`, dados com
 * `request_id`, `provider_message_id`, `estado`, `status_zapp`, `ocorrido_em`.
 * Nunca sai texto, telefone, nome ou JID. O consumidor confere
 * `x-internal-secret` e deduplica pela chave.
 *
 * Autorizacao: `x-cron-secret` conferido em tempo constante contra o segredo
 * dedicado do Vault (`zapp_envio_eventos_drain_cron_secret`). Fail-closed.
 */
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";
import { handleCors, jsonResponse } from "../_shared/validation.ts";

export const LIMITE_PADRAO = 200;
export const LIMITE_MAXIMO = 200;
export const MAX_TENTATIVAS = 5;
export const EVENTO = "zapp.envio_atualizado";
export const VERSAO_EVENTO = "1";

export interface Pendente {
  id: string;
  envio_id: string;
  project: string;
  estado: string;
  zapp_status: string;
  ocorrido_em: string;
  tentativas: number;
}

export interface ResultadoDrenagem {
  lidos: number;
  entregues: number;
  falhas: number;
  esgotados: number;
  sem_destino: number;
}

export interface ZappEnvioDeps {
  cronSecret?: string;
  lerPendentes?: (limite: number) => Promise<Pendente[]>;
  lerDestinos?: () => Promise<Record<string, string>>;
  lerSegredo?: (nome: string) => Promise<string>;
  postar?: (url: string, corpo: string, segredo: string) => Promise<{ ok: boolean; status: number }>;
  marcarEntregue?: (id: string, httpStatus: number) => Promise<void>;
  marcarFalha?: (id: string, tentativas: number, erro: string, httpStatus: number) => Promise<void>;
  marcarEsgotado?: (id: string, tentativas: number, erro: string, httpStatus: number) => Promise<void>;
}

export function nomeSegredo(project: string): string {
  return `zapp_envio_${project}_secret`;
}

/** Funcao pura: so ids e metadados de estado. Texto/telefone/JID nunca entram. */
export function montarAviso(p: Pendente): Record<string, unknown> {
  return {
    evento: EVENTO,
    versao: VERSAO_EVENTO,
    sistema: p.project,
    chave: `envio:${p.envio_id}:${p.estado}`,
    ocorrido_em: p.ocorrido_em,
    dados: {
      envio_id: p.envio_id,
      estado: p.estado,
      status_zapp: p.zapp_status,
      ocorrido_em: p.ocorrido_em,
    },
  };
}

function baseUrl(): string {
  return (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
}

function serviceKey(): string {
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function headersServico(): Record<string, string> {
  const key = serviceKey();
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

async function rpcTexto(fn: string, corpo: Record<string, unknown>): Promise<string> {
  const url = baseUrl();
  if (!url || !serviceKey()) return "";
  try {
    const resp = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: headersServico(),
      body: JSON.stringify(corpo),
    });
    if (!resp.ok) return "";
    const data: unknown = await resp.json();
    return typeof data === "string" ? data : "";
  } catch {
    return "";
  }
}

export function lerDestinosDoAmbiente(): Record<string, string> {
  const bruto = Deno.env.get("ZAPP_ENVIO_DESTINOS") ?? "";
  if (!bruto.trim()) return {};
  try {
    const parsed = JSON.parse(bruto);
    const saida: Record<string, string> = {};
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string" && /^https?:\/\//.test(v)) saida[k] = v;
      }
    }
    return saida;
  } catch {
    return {};
  }
}

const COLUNAS = "id,envio_id,project,estado,zapp_status,ocorrido_em,tentativas";

async function lerPendentes(limite: number): Promise<Pendente[]> {
  const url = baseUrl();
  if (!url) return [];
  const resp = await fetch(
    `${url}/rest/v1/zapp_envio_eventos?select=${COLUNAS}` +
      `&status=eq.pendente&order=created_at.asc&limit=${limite}`,
    { headers: headersServico() },
  );
  if (!resp.ok) throw new Error(`leitura:${resp.status}`);
  const data: unknown = await resp.json();
  return Array.isArray(data) ? (data as Pendente[]) : [];
}

async function patch(id: string, corpo: Record<string, unknown>): Promise<void> {
  const url = baseUrl();
  if (!url) return;
  const resp = await fetch(`${url}/rest/v1/zapp_envio_eventos?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { ...headersServico(), Prefer: "return=minimal" },
    body: JSON.stringify(corpo),
  });
  if (!resp.ok) throw new Error(`baixa:${resp.status}`);
}

async function postar(url: string, corpo: string, segredo: string): Promise<{ ok: boolean; status: number }> {
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-zapp-evento": EVENTO,
      "x-zapp-versao": VERSAO_EVENTO,
      "x-internal-secret": segredo,
    },
    body: corpo,
  });
  try {
    await resp.text();
  } catch {
    // corpo opcional
  }
  return { ok: resp.ok, status: resp.status };
}

function agora(): string {
  return new Date().toISOString();
}

export async function drenar(deps: ZappEnvioDeps, limite: number): Promise<ResultadoDrenagem> {
  const resultado: ResultadoDrenagem = { lidos: 0, entregues: 0, falhas: 0, esgotados: 0, sem_destino: 0 };

  const pendentes = await (deps.lerPendentes ?? lerPendentes)(limite);
  resultado.lidos = pendentes.length;
  if (pendentes.length === 0) return resultado;

  const lerDestinos = deps.lerDestinos ?? (() => Promise.resolve(lerDestinosDoAmbiente()));
  const destinos = await lerDestinos();
  const segredos = new Map<string, string>();
  const marcarEntregue = deps.marcarEntregue ??
    ((id, httpStatus) => patch(id, { status: "entregue", entregue_em: agora(), ultimo_http_status: httpStatus, ultimo_erro: null }));
  const marcarFalha = deps.marcarFalha ??
    ((id, tentativas, erro, httpStatus) => patch(id, { tentativas, ultimo_erro: erro, ultimo_http_status: httpStatus }));
  const marcarEsgotado = deps.marcarEsgotado ??
    ((id, tentativas, erro, httpStatus) => patch(id, { status: "esgotado", tentativas, ultimo_erro: erro, ultimo_http_status: httpStatus, esgotado_em: agora() }));

  for (const p of pendentes) {
    const alvo = destinos[p.project];
    if (!alvo) {
      // Consumidor sem destino: o aviso fica pendente (nao perde, nao queima tentativa).
      resultado.sem_destino += 1;
      continue;
    }
    const nome = nomeSegredo(p.project);
    let segredo = segredos.get(nome);
    if (segredo === undefined) {
      segredo = await (deps.lerSegredo ?? ((n) => rpcTexto("get_zapp_envio_secret", { p_nome: n })))(nome);
      segredos.set(nome, segredo);
    }
    if (segredo === "") {
      resultado.sem_destino += 1;
      continue;
    }

    const corpo = JSON.stringify(montarAviso(p));
    try {
      const r = await (deps.postar ?? postar)(alvo, corpo, segredo);
      if (r.ok) {
        resultado.entregues += 1;
        try {
          await marcarEntregue(p.id, r.status);
        } catch {
          // entregue; a baixa repete no proximo tick e o consumidor deduplica pela chave.
        }
      } else {
        const tentativas = p.tentativas + 1;
        if (tentativas >= MAX_TENTATIVAS) {
          resultado.esgotados += 1;
          try {
            await marcarEsgotado(p.id, tentativas, `http_${r.status}`, r.status);
          } catch {
            // proximo tick repete
          }
        } else {
          resultado.falhas += 1;
          try {
            await marcarFalha(p.id, tentativas, `http_${r.status}`, r.status);
          } catch {
            // proximo tick repete
          }
        }
      }
    } catch {
      const tentativas = p.tentativas + 1;
      if (tentativas >= MAX_TENTATIVAS) {
        resultado.esgotados += 1;
        try {
          await marcarEsgotado(p.id, tentativas, "rede", 0);
        } catch {
          // proximo tick repete
        }
      } else {
        resultado.falhas += 1;
        try {
          await marcarFalha(p.id, tentativas, "rede", 0);
        } catch {
          // proximo tick repete
        }
      }
    }
  }
  return resultado;
}

/** `limite` e inteiro em [1, LIMITE_MAXIMO]; qualquer coisa ilegivel vira o padrao. */
export function normalizarLimite(bruto: unknown): number {
  const numero = typeof bruto === "number" ? bruto : Number(bruto);
  if (!Number.isFinite(numero)) return LIMITE_PADRAO;
  return Math.max(1, Math.min(LIMITE_MAXIMO, Math.floor(numero)));
}

async function limiteDaRequisicao(req: Request): Promise<number> {
  try {
    const corpo = (await req.json()) as unknown;
    if (corpo !== null && typeof corpo === "object") {
      const bruto = (corpo as Record<string, unknown>).limite;
      return normalizarLimite(bruto === undefined ? LIMITE_PADRAO : bruto);
    }
  } catch {
    // sem corpo/JSON invalido: usa o padrao
  }
  return LIMITE_PADRAO;
}

async function segredoDoCron(deps: ZappEnvioDeps): Promise<string> {
  // E332: entrega o valor (o segredo que a requisicao traz e comparado em tempo constante em timingSafeStringEqual).
  if (deps.cronSecret !== undefined) return deps.cronSecret;
  return await rpcTexto("get_zapp_envio_drain_cron_secret", {});
}

export async function handleZappEnvioDespachar(req: Request, deps: ZappEnvioDeps = {}): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const metodo = req.method.toUpperCase();
  if (metodo !== "POST") {
    return jsonResponse({ error: "metodo_nao_permitido" }, 405, req);
  }

  const esperado = await segredoDoCron(deps);
  const recebido = req.headers.get("x-cron-secret") ?? "";
  if (!esperado || !recebido || !timingSafeStringEqual(recebido, esperado)) {
    return jsonResponse({ error: "unauthorized" }, 401, req);
  }

  const limite = await limiteDaRequisicao(req);
  try {
    const resultado = await drenar(deps, limite);
    return jsonResponse({ ok: true, ...resultado }, 200, req);
  } catch (erro) {
    console.error(`[zapp-envio-eventos-despachar] ${erro instanceof Error ? erro.message : "erro"}`);
    return jsonResponse({ error: "fila_indisponivel" }, 503, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleZappEnvioDespachar(req));
}
