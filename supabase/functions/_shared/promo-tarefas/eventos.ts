/**
 * Kit de eventos (RB-004): despachante assinado da outbox e recebedor genérico.
 *
 * Envelope único: { evento_id, tipo, versao, origem, ocorrido_em, ids, dados }.
 * `ids` são os identificadores universais da Parte 2.5 (`champions_pedido_id`,
 * `supply_pedido_compra_id`, ...). Toda entrega sai assinada (assinatura.ts) e
 * todo recebedor recusa evento sem assinatura válida.
 */
import { z, type ZodError } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { cabecalhosAssinados } from './assinatura.ts';
import { validarContrato } from './contrato.ts';
import {
  CABECALHO_CONTRATO,
  chaveNomeada,
  conferirEnvelopeV2,
  correlacaoDe,
  idsSemCorrelacao,
  lerChaves,
  normalizarIds,
  type ModoEnvelope,
} from './envelope.ts';
import type { ModoAssinatura } from './assinatura.ts';
import { timingSafeStringEqual } from '../cron-secret-auth.ts';
import { json, lerPostAssinado, type LogErro, motivoDoErro, registradorDe, UUID } from './http.ts';

export interface Envelope {
  evento_id: string;
  tipo: string;
  versao?: number;
  origem: string | null;
  ocorrido_em?: string | null;
  ids: Record<string, string>;
  dados: Record<string, unknown>;
  /** Correlação de ponta a ponta (v2). Aceita no topo ou dentro de `ids`. */
  correlacao_id?: string;
}

const TIPO = /^[a-z0-9_]+(\.[a-z0-9_]+)+$/;
const NOME_ID = /^[a-z][a-z0-9]*(_[a-z0-9]+)*_id$/;

/**
 * Contrato do envelope em zod. Normaliza como a checagem manual fazia — `versao`
 * ausente ou nao numerica vira 1, `origem` nao textual vira null, `dados` e `ids`
 * ausentes viram `{}` — e descarta chaves fora do contrato, entao o envelope
 * devolvido tem sempre os mesmos sete campos.
 */
export const EnvelopeSchema = z.object({
  evento_id: z.string().regex(UUID),
  tipo: z.string().regex(TIPO),
  dados: z.unknown()
    .transform((v) => v ?? {})
    .pipe(z.record(z.unknown())),
  ids: z.unknown()
    .transform((v) => v ?? {})
    .pipe(
      z.record(z.string()).superRefine((ids, ctx) => {
        for (const chave of Object.keys(ids)) {
          if (!NOME_ID.test(chave)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: chave });
        }
      }),
    ),
  ocorrido_em: z.unknown()
    .transform((v) => v ?? null)
    .pipe(z.union([z.null(), z.string().refine((s) => !Number.isNaN(Date.parse(s)))])),
  versao: z.unknown().transform((v) => (typeof v === 'number' ? v : 1)),
  origem: z.unknown().transform((v) => (typeof v === 'string' ? v : null)),
  correlacao_id: z.unknown().transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)),
});

/** Motivo da recusa por campo, na ordem em que o contrato os declara. */
const CODIGO_POR_CAMPO: Record<string, string> = {
  evento_id: 'evento_id_invalido',
  tipo: 'tipo_invalido',
  dados: 'dados_invalidos',
  ids: 'ids_invalidos',
  ocorrido_em: 'ocorrido_em_invalido',
};

function codigoDoErro(erro: ZodError): string {
  for (const campo of Object.keys(CODIGO_POR_CAMPO)) {
    if (erro.issues.some((i) => i.path[0] === campo)) return CODIGO_POR_CAMPO[campo];
  }
  return 'envelope_invalido';
}

/** Valida o corpo recebido e devolve o envelope, ou o motivo da recusa. */
export function lerEnvelope(corpo: Record<string, unknown>): { envelope: Envelope } | { erro: string } {
  const validado = EnvelopeSchema.safeParse(corpo);
  if (!validado.success) return { erro: codigoDoErro(validado.error) };
  return { envelope: validado.data };
}

// -----------------------------------------------------------------------------
// Despachante
// -----------------------------------------------------------------------------
export interface EntregaReservada {
  evento_id: string;
  destino: string;
  tentativas: number;
  url: string;
  segredo_env: string;
  /** Nome da chave dentro do segredo (`evento_destinos.nome_chave`). */
  nome_chave?: string;
  envelope: Envelope;
}

export interface FilaDeSaida {
  reservarLote(limite: number): Promise<EntregaReservada[]>;
  finalizar(evento_id: string, destino: string, ok: boolean, erro: string | null): Promise<string | null>;
}

/** Segredo de destino pelo NOME (evento_destinos.segredo_env): env var ou Vault. */
export type SegredoDe = (nomeEnv: string) => string | undefined | Promise<string | undefined>;

export interface ResumoDespacho {
  entregues: number;
  falhas: number;
  mortos: number;
  detalhes: Array<{ evento_id: string; destino: string; status: string | null; erro?: string }>;
}

/**
 * Entrega um lote: POST assinado do envelope para a URL de cada destino.
 * 2xx = entregue; qualquer outra coisa (inclusive rede/timeout) volta para a fila.
 */
export async function despacharLote(opts: {
  fila: FilaDeSaida;
  segredoDe: SegredoDe;
  fetch?: typeof fetch;
  limite?: number;
  timeoutMs?: number;
  agoraMs?: () => number;
}): Promise<ResumoDespacho> {
  const enviar = opts.fetch ?? fetch;
  const lote = await opts.fila.reservarLote(opts.limite ?? 25);
  const resumo: ResumoDespacho = { entregues: 0, falhas: 0, mortos: 0, detalhes: [] };
  // Uma consulta por segredo por lote (o do Vault é uma ida ao banco). Falha na
  // leitura = sem segredo: a entrega volta para a fila com `sem_segredo`.
  const cache = new Map<string, Promise<string | undefined>>();
  const segredo$ = (nome: string) => {
    let p = cache.get(nome);
    if (!p) {
      p = Promise.resolve().then(() => opts.segredoDe(nome)).catch(() => undefined);
      cache.set(nome, p);
    }
    return p;
  };
  for (const e of lote) {
    let ok = false;
    let erro: string | null = null;
    const chaves = lerChaves(await segredo$(e.segredo_env));
    const segredo = chaveNomeada(chaves, e.nome_chave);
    if (Object.keys(chaves).length === 0) {
      erro = `sem_segredo:${e.segredo_env}`;
    } else if (!segredo) {
      // O segredo existe, mas não tem a chave desse nome: rotação pela metade.
      erro = `sem_chave:${e.segredo_env}#${e.nome_chave}`;
    } else {
      const corpo = JSON.stringify(e.envelope);
      try {
        const res = await enviar(e.url, {
          method: 'POST',
          headers: {
            ...await cabecalhosAssinados(segredo, corpo, opts.agoraMs?.() ?? Date.now()),
            // Informativo (log do destino). Não assinado: ninguém confere.
            [CABECALHO_CONTRATO]: `${e.envelope.tipo}@${e.envelope.versao ?? 1}`,
          },
          body: corpo,
          signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
        });
        ok = res.status >= 200 && res.status < 300;
        if (ok) {
          await res.body?.cancel();
        } else {
          // O CORPO da resposta é o motivo (ex.: {"erro":"assinatura_invalida"}).
          // Sem ele a fila para e o porquê fica só no log da edge, que ninguém lê.
          const resposta = (await res.text().catch(() => '')).replace(/\s+/g, ' ').trim();
          erro = resposta ? `http_${res.status}:${resposta.slice(0, 500)}` : `http_${res.status}`;
        }
      } catch (falha) {
        erro = `rede:${(falha as Error)?.message ?? String(falha)}`;
      }
    }
    const status = await opts.fila.finalizar(e.evento_id, e.destino, ok, erro);
    if (ok) resumo.entregues++;
    else if (status === 'morto') resumo.mortos++;
    else resumo.falhas++;
    resumo.detalhes.push({ evento_id: e.evento_id, destino: e.destino, status, ...(erro ? { erro } : {}) });
  }
  return resumo;
}

/**
 * Handler do despachante (chamado pelo cron com `x-cron-secret`). O segredo vale se
 * bater com `segredoCron` OU se `validarCron` disser que vale (o banco confere no
 * Vault, mesma fonte do job do pg_cron). Sem nenhum dos dois: 500 `sem_segredo`.
 */
export function criarHandlerDespachante(opts: {
  /**
   * Aceita `Promise` porque a resolução pode ser assíncrona (segredo vindo do banco).
   * O kit já entrega o valor resolvido; o `await` abaixo é inócuo para ele.
   */
  segredoCron: string | undefined | Promise<string | undefined>;
  validarCron?: (token: string) => Promise<boolean>;
  fila: FilaDeSaida;
  segredoDe: SegredoDe;
  fetch?: typeof fetch;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== 'POST') return json({ erro: 'metodo_nao_permitido' }, 405);
    const segredoCron = await opts.segredoCron;
    if (!segredoCron && !opts.validarCron) return json({ erro: 'sem_segredo' }, 500);
    const token = req.headers.get('x-cron-secret') ?? '';
    const valeNaEnv = !!segredoCron && timingSafeStringEqual(token, segredoCron);
    // O x-cron-secret é o valor do cabeçalho: vazio não chega nem ao banco. A guarda
    // usa length para não confundir checagem de vazio com comparação de segredo.
    const valeNoBanco = !valeNaEnv && token.length > 0 && !!opts.validarCron &&
      (await opts.validarCron(token).catch(() => false));
    if (!valeNaEnv && !valeNoBanco) return json({ erro: 'nao_autorizado' }, 401);
    try {
      return json({ ok: true, ...(await despacharLote({ fila: opts.fila, segredoDe: opts.segredoDe, fetch: opts.fetch })) });
    } catch (erro) {
      registradorDe(opts.logErro)('eventos-despachante: falha', motivoDoErro(erro));
      return json({ erro: 'falha_interna' }, 500);
    }
  };
}

// -----------------------------------------------------------------------------
// Recebedor genérico
// -----------------------------------------------------------------------------
export interface CaixaDeEntrada {
  /** true = novo; false = repetido. */
  receber(envelope: Envelope): Promise<boolean>;
}

/**
 * Quanto o recebedor cobra do contrato registrado (contratos/registro.json):
 * `off` nada (como antes desta etapa), `avisar` registra no log e aceita,
 * `exigir` recusa com 422. Vem de PROMO_EVENTOS_CONTRATO.
 */
export type ModoContrato = 'off' | 'avisar' | 'exigir';

export function lerModoContrato(valor: string | undefined): ModoContrato {
  return valor === 'avisar' || valor === 'exigir' ? valor : 'off';
}

export function criarHandlerRecebedor(opts: {
  segredos: string[];
  caixa: CaixaDeEntrada;
  modoContrato?: ModoContrato;
  modoEnvelope?: ModoEnvelope;
  /** 'transicao' aceita também quem assina só o corpo, sem carimbo; padrão 'estrito'. */
  modoAssinatura?: ModoAssinatura;
  agoraMs?: () => number;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.(), opts.modoAssinatura);
    if ('resposta' in lido) return lido.resposta;
    const r = lerEnvelope(lido.corpo);
    if ('erro' in r) return json({ erro: r.erro }, 400);
    // Apelidos: aceita o nome curto do contrato antigo e grava o universal.
    r.envelope.ids = normalizarIds(r.envelope.ids);
    const correlacao = correlacaoDe(r.envelope);
    if ((opts.modoEnvelope ?? 'v1') === 'v2') {
      const falta = conferirEnvelopeV2({ corpo: lido.corpo, ids: r.envelope.ids, correlacao_id: correlacao });
      if (falta) return json({ erro: falta }, 422);
    }
    // A correlação é metadado do envelope, não id de negócio: fica fora da
    // conferência do contrato e entra em `ids` só na hora de gravar.
    const modo = opts.modoContrato ?? 'off';
    if (modo !== 'off') {
      const log = registradorDe(opts.logErro);
      const e = r.envelope;
      let conferencia: { ok: boolean; erros: string[] } | null = null;
      try {
        conferencia = validarContrato(e.tipo, e.versao ?? 1, { ids: idsSemCorrelacao(e.ids), dados: e.dados });
      } catch {
        // Tipo (ou versao) que ninguem registrou: em `exigir` nao entra calado.
        if (modo === 'exigir') return json({ erro: 'contrato_nao_registrado', tipo: e.tipo, versao: e.versao ?? 1 }, 422);
        log('eventos-inbox: contrato_nao_registrado', e.tipo, e.versao ?? 1, e.evento_id);
      }
      if (conferencia && !conferencia.ok) {
        if (modo === 'exigir') {
          return json({ erro: 'contrato_invalido', tipo: e.tipo, versao: e.versao ?? 1, detalhes: conferencia.erros }, 422);
        }
        log('eventos-inbox: contrato_invalido', e.tipo, e.evento_id, conferencia.erros.join(' | '));
      }
    }
    if (correlacao) r.envelope.ids = { ...r.envelope.ids, correlacao_id: correlacao };
    try {
      const novo = await opts.caixa.receber(r.envelope);
      return json({ ok: true, repetido: !novo });
    } catch (erro) {
      registradorDe(opts.logErro)('eventos-inbox: falha', r.envelope.tipo, r.envelope.evento_id, motivoDoErro(erro));
      return json({ erro: 'falha_ao_receber' }, 500);
    }
  };
}

// -----------------------------------------------------------------------------
// Sobre o supabase-js do sistema (service_role, só na edge)
// -----------------------------------------------------------------------------
export interface ClienteRpcEventos {
  // deno-lint-ignore no-explicit-any
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}

export function criarFilaSupabase(cliente: ClienteRpcEventos): FilaDeSaida {
  return {
    async reservarLote(limite) {
      const { data, error } = await cliente.rpc('eventos_reservar_lote', { p_limite: limite });
      if (error) throw error;
      return (data ?? []) as EntregaReservada[];
    },
    async finalizar(evento_id, destino, ok, erro) {
      const { data, error } = await cliente.rpc('eventos_finalizar', {
        p_evento_id: evento_id, p_destino: destino, p_ok: ok, p_erro: erro,
      });
      if (error) throw error;
      return (data ?? null) as string | null;
    },
  };
}

export function criarCaixaSupabase(cliente: ClienteRpcEventos): CaixaDeEntrada {
  return {
    async receber(e) {
      const { data, error } = await cliente.rpc('eventos_receber', {
        p_evento_id: e.evento_id, p_tipo: e.tipo, p_origem: e.origem,
        p_ocorrido_em: e.ocorrido_em ?? null, p_ids: e.ids, p_dados: e.dados,
      });
      if (error) throw error;
      return data === true;
    },
  };
}
