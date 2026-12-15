/**
 * `cliente-respondeu-despachar` — despachante do evento `cliente.respondeu` v1.
 *
 * TAREFA do coordenador (mural 2026-12-15 05:12, KIT 0.19.12): o Zapp precisa avisar
 * Champions e Gifts a cada resposta de cliente, para os dois PARAREM a cadencia
 * automatica na hora (hoje so param quando o vendedor clica). Antes desta funcao o
 * evento nao existia em lugar nenhum do repositorio.
 *
 * Desenho (o mesmo da `ai-usage-outbox-drain`, que ja provou o padrao):
 *   - fila duravel: `public.cliente_respondeu_outbox` (migration 20261219130000).
 *     A linha nasce de um TRIGGER em `messages` quando `sender='contact'`, uma por
 *     sistema consumidor ativo — cobre Baileys e Cloud API (Meta) sem duplicar regra.
 *   - destinos: `public.cliente_respondeu_endpoints` (sistema, url, segredo no Vault).
 *     Nenhuma URL fica no codigo: ativar consumidor = `POST ?acao=destino`
 *     (`{sistema, url, segredo}`), que grava o segredo no Vault e faz upsert da linha.
 *   - este handler le o lote pendente, POSTA em cada destino e da baixa
 *     (`entregue` / `tentativas+1` / `esgotado` no teto de 5).
 *
 * CONTRATO v1 (o do mural): ids `zapp_mensagem_id`, `zapp_conversa_id` + opcionais
 * `zapp_conexao_id`, `singu_empresa_id`, `singu_contato_id`, `gifts_orcamento_id`;
 * dados `recebido_em`, `canal`; chave `resposta:{zapp_mensagem_id}`.
 * O consumidor confere o segredo no header `x-internal-secret`, valida `x-zapp-evento` e
 * `x-zapp-versao` e responde 2xx. O sistema da propria requisicao vai em `sistema`, para
 * o receptor logar de quem veio sem consultar a tabela de destinos.
 * NUNCA sai texto da mensagem, telefone ou nome — o corpo e montado por
 * `montarEvento`, que so copia campos de id/metadado da linha da fila.
 *
 * Autorizacao: `x-cron-secret` conferido em tempo constante contra o segredo dedicado
 * do Vault (`cliente_respondeu_outbox_drain_cron_secret`). Fail-closed: segredo
 * ausente, RPC fora ou header ausente -> 401 e a fila nao e lida nem tocada.
 */
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";
import {
  errorResponse,
  handleCors,
  internalErrorResponse,
  jsonResponse,
} from "../_shared/validation.ts";

export const LIMITE_PADRAO = 100;
export const LIMITE_MAXIMO = 200;
/** Teto de tentativas por linha antes de virar `esgotado`. */
export const MAX_TENTATIVAS = 5;

export type StatusFila = "pendente" | "entregue" | "esgotado";

/** Linha de `cliente_respondeu_outbox` como este handler a le. */
export interface Pendente {
  id: string;
  zapp_mensagem_id: string;
  zapp_conversa_id: string;
  zapp_conexao_id: string | null;
  singu_empresa_id: string | null;
  singu_contato_id: string | null;
  gifts_orcamento_id: string | null;
  canal: string | null;
  recebido_em: string;
  sistema: string;
  tentativas: number;
}

/** Linha de `cliente_respondeu_endpoints` como este handler a le. */
export interface Destino {
  sistema: string;
  url: string;
  segredo_vault_nome: string;
}

export interface ResultadoDrenagem {
  lidos: number;
  entregues: number;
  falhas: number;
  esgotados: number;
  sem_destino: number;
}

export interface ClienteRespondeuDeps {
  /** Segredo do cron ja resolvido. O teste injeta; producao le o Vault. */
  cronSecret?: string;
  lerPendentes?: (limite: number) => Promise<Pendente[]>;
  lerDestinos?: () => Promise<Destino[]>;
  lerSegredo?: (nome: string) => Promise<string>;
  postar?: (url: string, corpo: string, segredo: string) => Promise<{ ok: boolean; status: number }>;
  marcarEntregue?: (id: string, httpStatus: number) => Promise<void>;
  marcarFalha?: (id: string, tentativas: number, erro: string, httpStatus: number) => Promise<void>;
  marcarEsgotado?: (id: string, tentativas: number, erro: string, httpStatus: number) => Promise<void>;
}

/**
 * Corpo do evento v1. Funcao PURA e exportada para o teste poder provar, sem rede,
 * que texto/telefone/nome nunca entram no payload.
 */
export function montarEvento(p: Pendente): Record<string, unknown> {
  return {
    evento: "cliente.respondeu",
    versao: "1",
    sistema: p.sistema,
    chave: `resposta:${p.zapp_mensagem_id}`,
    ocorrido_em: p.recebido_em,
    dados: {
      zapp_mensagem_id: p.zapp_mensagem_id,
      zapp_conversa_id: p.zapp_conversa_id,
      zapp_conexao_id: p.zapp_conexao_id,
      singu_empresa_id: p.singu_empresa_id,
      singu_contato_id: p.singu_contato_id,
      gifts_orcamento_id: p.gifts_orcamento_id,
      canal: p.canal ?? "whatsapp",
      recebido_em: p.recebido_em,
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
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
}

async function lerSegredoDoVault(nome: string): Promise<string> {
  const url = baseUrl();
  if (!url || !serviceKey()) return "";
  try {
    const resp = await fetch(
      `${url}/rest/v1/rpc/get_cliente_respondeu_secret`,
      { method: "POST", headers: headersServico(), body: JSON.stringify({ p_nome: nome }) },
    );
    if (!resp.ok) return "";
    const data: unknown = await resp.json();
    return typeof data === "string" ? data : "";
  } catch {
    return "";
  }
}

async function lerSegredoDoCron(): Promise<string> {
  const url = baseUrl();
  if (!url || !serviceKey()) return "";
  try {
    const resp = await fetch(
      `${url}/rest/v1/rpc/get_cliente_respondeu_outbox_drain_cron_secret`,
      { method: "POST", headers: headersServico(), body: "{}" },
    );
    if (!resp.ok) return "";
    const data: unknown = await resp.json();
    return typeof data === "string" ? data : "";
  } catch {
    return "";
  }
}

const COLUNAS_LEITURA =
  "id,zapp_mensagem_id,zapp_conversa_id,zapp_conexao_id,singu_empresa_id,singu_contato_id," +
  "gifts_orcamento_id,canal,recebido_em,sistema,tentativas";

async function lerPendentes(limite: number): Promise<Pendente[]> {
  const url = baseUrl();
  if (!url) return [];
  const resp = await fetch(
    `${url}/rest/v1/cliente_respondeu_outbox?select=${COLUNAS_LEITURA}` +
      `&status=eq.pendente&order=created_at.asc&limit=${limite}`,
    { headers: headersServico() },
  );
  if (!resp.ok) throw new Error(`leitura:${resp.status}`);
  const data: unknown = await resp.json();
  return Array.isArray(data) ? (data as Pendente[]) : [];
}

async function lerDestinos(): Promise<Destino[]> {
  const url = baseUrl();
  if (!url) return [];
  const resp = await fetch(
    `${url}/rest/v1/cliente_respondeu_endpoints?select=sistema,url,segredo_vault_nome&ativo=is.true`,
    { headers: headersServico() },
  );
  if (!resp.ok) throw new Error(`destinos:${resp.status}`);
  const data: unknown = await resp.json();
  return Array.isArray(data) ? (data as Destino[]) : [];
}

async function patch(id: string, corpo: Record<string, unknown>): Promise<void> {
  const url = baseUrl();
  if (!url) return;
  const resp = await fetch(
    `${url}/rest/v1/cliente_respondeu_outbox?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { ...headersServico(), Prefer: "return=minimal" },
      body: JSON.stringify(corpo),
    },
  );
  if (!resp.ok) throw new Error(`baixa:${resp.status}`);
}

async function postar(
  url: string,
  corpo: string,
  segredo: string,
): Promise<{ ok: boolean; status: number }> {
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-zapp-evento": "cliente.respondeu",
      "x-zapp-versao": "1",
      "x-internal-secret": segredo,
    },
    body: corpo,
  });
  // Drena o corpo para nao segurar a conexao no pool do Deno.
  try {
    await resp.text();
  } catch {
    // corpo opcional: a resposta de sucesso do consumidor nao e usada.
  }
  return { ok: resp.ok, status: resp.status };
}

function agora(): string {
  return new Date().toISOString();
}

/**
 * Drena a fila. Recebe TUDO por injecao (rede, banco) para o teste rodar offline.
 * Nunca lanca para o chamador: falha de um item nao impede os seguintes.
 */
export async function drenar(
  deps: ClienteRespondeuDeps,
  limite: number,
): Promise<ResultadoDrenagem> {
  const resultado: ResultadoDrenagem = {
    lidos: 0,
    entregues: 0,
    falhas: 0,
    esgotados: 0,
    sem_destino: 0,
  };

  const pendentes = await (deps.lerPendentes ?? lerPendentes)(limite);
  resultado.lidos = pendentes.length;
  if (pendentes.length === 0) return resultado;

  const destinos = await (deps.lerDestinos ?? lerDestinos)();
  const porSistema = new Map<string, Destino>();
  for (const d of destinos) porSistema.set(d.sistema, d);

  const segredos = new Map<string, string>();
  const marcarEntregue = deps.marcarEntregue ??
    ((id, httpStatus) => patch(id, { status: "entregue", entregue_em: agora(), ultimo_http_status: httpStatus, ultimo_erro: null }));
  const marcarFalha = deps.marcarFalha ??
    ((id, tentativas, erro, httpStatus) => patch(id, { tentativas, ultimo_erro: erro, ultimo_http_status: httpStatus }));
  const marcarEsgotado = deps.marcarEsgotado ??
    ((id, tentativas, erro, httpStatus) => patch(id, { status: "esgotado", tentativas, ultimo_erro: erro, ultimo_http_status: httpStatus, esgotado_em: agora() }));

  for (const p of pendentes) {
    const destino = porSistema.get(p.sistema);
    if (!destino) {
      // Consumidor desativado: a linha continua pendente para quando ele voltar.
      resultado.sem_destino += 1;
      continue;
    }

    let segredo = segredos.get(destino.segredo_vault_nome);
    if (segredo === undefined) {
      segredo = await (deps.lerSegredo ?? lerSegredoDoVault)(destino.segredo_vault_nome);
      segredos.set(destino.segredo_vault_nome, segredo);
    }
    if (segredo === "") {
      // Fail-closed: sem segredo o consumidor recusaria. Conta como falha
      // recuperavel (tentativas+1) para a fila nao perder o evento.
      const tentativas = p.tentativas + 1;
      resultado.falhas += 1;
      try {
        await marcarFalha(p.id, tentativas, "segredo_ausente", 0);
      } catch {
        // baixa falhou: a linha continua pendente e o proximo tick repete.
      }
      continue;
    }

    const corpo = JSON.stringify(montarEvento(p));
    try {
      const r = await (deps.postar ?? postar)(destino.url, corpo, segredo);
      if (r.ok) {
        resultado.entregues += 1;
        try {
          await marcarEntregue(p.id, r.status);
        } catch {
          // entrega ja aconteceu; a baixa repete no proximo tick (consumidor
          // deduplica pela chave resposta:{zapp_mensagem_id}).
        }
      } else {
        const tentativas = p.tentativas + 1;
        if (tentativas >= MAX_TENTATIVAS) {
          resultado.esgotados += 1;
          try {
            await marcarEsgotado(p.id, tentativas, `http_${r.status}`, r.status);
          } catch {
            // idem: proximo tick repete o POST (dedupe do consumidor protege).
          }
        } else {
          resultado.falhas += 1;
          try {
            await marcarFalha(p.id, tentativas, `http_${r.status}`, r.status);
          } catch {
            // idem.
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
          // idem.
        }
      } else {
        resultado.falhas += 1;
        try {
          await marcarFalha(p.id, tentativas, "rede", 0);
        } catch {
          // idem.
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
    // sem corpo/JSON invalido: usa o padrao, nunca falha por isso.
  }
  return LIMITE_PADRAO;
}

/**
 * Corpo do cadastro de consumidor. Devolve `{ sistema, url, segredo }` ou a mensagem de
 * recusa. PURA e exportada para o teste provar as recusas sem rede.
 */
export function validarDestino(
  corpo: unknown,
): { ok: true; destino: Destino } | { ok: false; erro: string } {
  if (corpo === null || typeof corpo !== "object") {
    return { ok: false, erro: "Corpo deve ser um objeto JSON." };
  }
  const c = corpo as Record<string, unknown>;
  const sistema = typeof c.sistema === "string" ? c.sistema.trim() : "";
  const url = typeof c.url === "string" ? c.url.trim() : "";
  const segredo = typeof c.segredo === "string" ? c.segredo : "";
  if (!/^[a-z][a-z0-9_-]{1,40}$/.test(sistema)) {
    return {
      ok: false,
      erro: "sistema deve casar ^[a-z][a-z0-9_-]{1,40}$ (minimo 2 caracteres).",
    };
  }
  if (!/^https:\/\//.test(url)) return { ok: false, erro: "url deve comecar com https://." };
  if (segredo.length < 32) return { ok: false, erro: "segredo deve ter ao menos 32 caracteres." };
  return {
    ok: true,
    destino: { sistema, url, segredo_vault_nome: `${sistema}_cliente_respondeu_secret` },
  };
}

/**
 * Ativa um consumidor do evento. Faz as duas escritas que a ativacao exigia a mao:
 * guarda o segredo no Vault (nome derivado do sistema) e faz upsert em
 * `cliente_respondeu_endpoints`. O segredo nunca volta na resposta.
 */
async function cadastrarDestino(req: Request): Promise<Response> {
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return errorResponse("JSON invalido", 400, req);
  }
  const validado = validarDestino(corpo);
  if (!validado.ok) return errorResponse(validado.erro, 400, req);
  const { sistema, url, segredo_vault_nome } = validado.destino;
  const segredo = (corpo as Record<string, unknown>).segredo as string;

  try {
    const gravado = await cadastrarDestinoNoBanco({ sistema, url, segredo_vault_nome, segredo });
    return jsonResponse({ ok: true, ...gravado }, 200, req);
  } catch (erro) {
    return internalErrorResponse(erro, req);
  }
}

export interface DestinoGravado {
  sistema: string;
  url: string;
  ativo: boolean;
  segredo_atualizado: boolean;
}

/** RPC `cadastrar_cliente_respondeu_destino` (migration 20261219140000): Vault + upsert. */
export async function cadastrarDestinoNoBanco(
  p: { sistema: string; url: string; segredo_vault_nome: string; segredo: string },
): Promise<DestinoGravado> {
  const resp = await fetch(`${baseUrl()}/rest/v1/rpc/cadastrar_cliente_respondeu_destino`, {
    method: "POST",
    headers: { ...headersServico(), "Content-Type": "application/json" },
    body: JSON.stringify({
      p_sistema: p.sistema,
      p_url: p.url,
      p_segredo_vault_nome: p.segredo_vault_nome,
      p_segredo: p.segredo,
    }),
  });
  if (!resp.ok) {
    throw new Error(`cadastrar destino: HTTP ${resp.status} ${await resp.text()}`);
  }
  // `returns table` faz o PostgREST responder um ARRAY de linhas, nao um objeto.
  const linhas = (await resp.json()) as Record<string, unknown>[];
  const linha = Array.isArray(linhas) ? linhas[0] : (linhas as Record<string, unknown>);
  if (!linha) {
    throw new Error("cadastrar destino: RPC nao retornou linha");
  }
  return {
    sistema: String(linha.sistema),
    url: String(linha.url),
    ativo: Boolean(linha.ativo),
    segredo_atualizado: Boolean(linha.segredo_atualizado),
  };
}

export async function handleClienteRespondeuDespachar(
  req: Request,
  deps: ClienteRespondeuDeps = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  // Autorizacao primeiro: sem credencial de cron nao se toca na fila.
  const segredoDoJob = deps.cronSecret ?? await lerSegredoDoCron();
  const headerDoCron = req.headers.get("x-cron-secret");
  // Fail-closed: segredo do Vault vazio e header ausente nunca autorizam. A comparacao do
  // valor e sempre a timing-safe; o tamanho so vira decisao quando o header existe.
  if (headerDoCron === null) {
    return errorResponse("Unauthorized", 401, req);
  }
  if (segredoDoJob.length === 0) {
    return errorResponse("Unauthorized", 401, req);
  }
  const autorizado = timingSafeStringEqual(headerDoCron, segredoDoJob);
  if (!autorizado) return errorResponse("Unauthorized", 401, req);

  if (req.method !== "POST") return errorResponse("Method not allowed", 405, req);

  const url = new URL(req.url);
  if (url.searchParams.get("acao") === "destino") {
    return cadastrarDestino(req);
  }

  const limite = await limiteDaRequisicao(req);
  try {
    const resultado = await drenar(deps, limite);
    return jsonResponse({ ok: true, ...resultado }, 200, req);
  } catch (erro) {
    // O detalhe (que pode trazer URL/erro de banco) so vai para o log do servidor.
    return internalErrorResponse(erro, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleClienteRespondeuDespachar(req));
}
