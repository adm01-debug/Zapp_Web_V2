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
import { registroDo, tiposRegistrados, validarContrato } from './contrato.ts';
import {
  CABECALHO_CONTRATO,
  camposDaFaltaV2,
  chaveNomeada,
  conferirEnvelopeV2,
  correlacaoDe,
  idsSemCorrelacao,
  lerChaves,
  normalizarIds,
  type ModoEnvelope,
} from './envelope.ts';
import type { ModoAssinatura } from './assinatura.ts';
import { json, lerPostAssinado, type LogErro, motivoDoErro, registradorDe, UUID } from './http.ts';
import { campo, camposDoZod, type CampoInvalido, respostaDeValidacao } from './validacao.ts';
import type { Registro } from './contratos.gerado.ts';
import {
  type AvisoDeDescontinuacao,
  avisoDoContrato,
  avisoDoEnvelopeV1,
  CABECALHO_DESCONTINUADO,
  comAvisos,
} from './versionamento.ts';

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
  evento_id: z.string().min(1).regex(UUID),
  tipo: z.string().min(1).regex(TIPO),
  dados: z.unknown()
    .transform((v) => v ?? {})
    .pipe(z.record(z.unknown())),
  ids: z.unknown()
    .transform((v) => v ?? {})
    .pipe(
      z.record(z.string()).superRefine((ids, ctx) => {
        for (const chave of Object.keys(ids)) {
          if (!NOME_ID.test(chave)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: chave, path: [chave] });
        }
      }),
    ),
  ocorrido_em: z.unknown()
    .transform((v) => v ?? null)
    .pipe(z.string().refine((s) => !Number.isNaN(Date.parse(s))).nullable()),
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

/**
 * Valida o corpo recebido e devolve o envelope, ou o motivo da recusa (código
 * + campos no formato único de validacao.ts; a edge responde 422).
 */
export function lerEnvelope(
  corpo: Record<string, unknown>,
): { envelope: Envelope } | { erro: string; campos: CampoInvalido[] } {
  const validado = EnvelopeSchema.safeParse(corpo);
  if (!validado.success) return { erro: codigoDoErro(validado.error), campos: camposDoZod(validado.error, corpo) };
  return { envelope: validado.data };
}

/** O 422 do envelope recusado, no formato único. */
export function recusaDoEnvelope(r: { erro: string; campos: CampoInvalido[] }): Response {
  return respostaDeValidacao(r.erro, r.campos);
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

export interface ResumoDespacho {
  entregues: number;
  falhas: number;
  mortos: number;
  /** `descontinuado`: o destino aceitou (2xx) mas avisou que a versão vai sair (versionamento.ts). */
  detalhes: Array<{ evento_id: string; destino: string; status: string | null; erro?: string; descontinuado?: string }>;
}

/**
 * Entrega um lote: POST assinado do envelope para a URL de cada destino.
 * 2xx = entregue; qualquer outra coisa (inclusive rede/timeout) volta para a fila.
 */
/** Segredo de destino pelo NOME (evento_destinos.segredo_env): env var ou Vault. */
export type SegredoDe = (nomeEnv: string) => string | undefined | Promise<string | undefined>;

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
    let descontinuado: string | null = null;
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
          descontinuado = res.headers.get(CABECALHO_DESCONTINUADO);
          await res.body?.cancel();
        } else {
          // O CORPO da resposta é o motivo (ex.: {"erro":"assinatura_invalida"}).
          // Sem ele a fila para e o porquê fica só no log da edge, que ninguém lê.
          // Até 980: cabe inteiro nos 1000 de `ultimo_erro` com o prefixo, e a recusa
          // 422 no formato único (campos + detalhes) chega legível como JSON.
          const resposta = (await res.text().catch(() => '')).replace(/\s+/g, ' ').trim();
          erro = resposta ? `http_${res.status}:${resposta.slice(0, 980)}` : `http_${res.status}`;
        }
      } catch (falha) {
        erro = `rede:${(falha as Error)?.message ?? String(falha)}`;
      }
    }
    const status = await opts.fila.finalizar(e.evento_id, e.destino, ok, erro);
    if (ok) resumo.entregues++;
    else if (status === 'morto') resumo.mortos++;
    else resumo.falhas++;
    resumo.detalhes.push({
      evento_id: e.evento_id,
      destino: e.destino,
      status,
      ...(erro ? { erro } : {}),
      ...(descontinuado ? { descontinuado } : {}),
    });
  }
  return resumo;
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * Handler do despachante (chamado pelo cron com `x-cron-secret`).
 * O segredo do cron vale se bater com `segredoCron` (env var da edge) OU se
 * `validarCron` disser que vale — o banco confere no Vault
 * (`eventos_cron_valido`), e o segredo fica num lugar só, o mesmo que o job do
 * pg_cron lê. Sem nenhum dos dois configurado: 500 `sem_segredo`.
 */
export function criarHandlerDespachante(opts: {
  segredoCron: string | undefined;
  validarCron?: (token: string) => Promise<boolean>;
  fila: FilaDeSaida;
  segredoDe: SegredoDe;
  fetch?: typeof fetch;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== 'POST') return json({ erro: 'metodo_nao_permitido' }, 405);
    if (!opts.segredoCron && !opts.validarCron) return json({ erro: 'sem_segredo' }, 500);
    const token = req.headers.get('x-cron-secret') ?? '';
    const valeNaEnv = !!opts.segredoCron && iguais(token, opts.segredoCron);
    const valeNoBanco = !valeNaEnv && token !== '' && !!opts.validarCron &&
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

/**
 * Confere o corpo do evento contra o contrato registrado de `tipo@versao`,
 * no modo pedido. `null` = segue; Response = recusa 422 no formato único.
 * `rotulo` é o nome da edge no log. Usada por `eventos-inbox` e `tarefas-inbox`.
 */
export function conferirContratoDoEnvelope(opts: {
  envelope: Envelope;
  modo: ModoContrato;
  log: LogErro;
  rotulo: string;
}): Response | null {
  const { envelope: e, modo, log, rotulo } = opts;
  if (modo === 'off') return null;
  const versao = e.versao ?? 1;
  let conferencia: { ok: boolean; erros: string[]; falhas: CampoInvalido[] } | null = null;
  try {
    // A correlação é metadado do envelope, não id de negócio: fica fora da conferência.
    conferencia = validarContrato(e.tipo, versao, { ids: idsSemCorrelacao(e.ids), dados: e.dados });
  } catch {
    // Tipo (ou versao) que ninguem registrou: em `exigir` nao entra calado.
    if (modo === 'exigir') {
      // O tipo existe com outra versao -> o campo errado e `versao`; senao e `tipo`.
      const culpado = tiposRegistrados().includes(e.tipo) && !registroDo(e.tipo, versao)
        ? campo('versao', 'valor_invalido', 'versao sem contrato registrado para este tipo')
        : campo('tipo', 'valor_invalido', 'tipo sem contrato registrado');
      return respostaDeValidacao('contrato_nao_registrado', [culpado], { tipo: e.tipo, versao });
    }
    log(`${rotulo}: contrato_nao_registrado`, e.tipo, versao, e.evento_id);
    return null;
  }
  if (conferencia.ok) return null;
  if (modo === 'exigir') {
    // `detalhes` (texto) fica ao lado de `campos`: quem ja lia o texto nao muda nada.
    return respostaDeValidacao('contrato_invalido', conferencia.falhas, { tipo: e.tipo, versao, detalhes: conferencia.erros });
  }
  log(`${rotulo}: contrato_invalido`, e.tipo, e.evento_id, conferencia.erros.join(' | '));
  return null;
}

/**
 * Versão do envelope (v1/v2/transicao) e aviso de versão descontinuada — a
 * mesma regra no `eventos-inbox` e no `tarefas-inbox`. `envelope.ids` já vem
 * com os apelidos trocados. Recusa só no modo `v2`; o resto vira aviso.
 */
export function conferirVersaoDoEnvelope(opts: {
  corpo: Record<string, unknown>;
  envelope: Envelope;
  modo: ModoEnvelope;
  /** Data (AAAA-MM-DD) prometida para o fim do envelope v1, no modo `transicao`. */
  sunsetV1?: string;
  registro?: Registro;
}): { recusa: Response } | { avisos: AvisoDeDescontinuacao[] } {
  const avisos: AvisoDeDescontinuacao[] = [];
  if (opts.modo !== 'v1') {
    const correlacao = correlacaoDe(opts.envelope);
    const falta = conferirEnvelopeV2({ corpo: opts.corpo, ids: opts.envelope.ids, correlacao_id: correlacao });
    if (falta && opts.modo === 'v2') {
      return { recusa: respostaDeValidacao(falta, camposDaFaltaV2(falta, opts.corpo, correlacao)) };
    }
    if (falta) avisos.push(avisoDoEnvelopeV1(falta, opts.sunsetV1));
  }
  const doContrato = avisoDoContrato(opts.envelope.tipo, opts.envelope.versao ?? 1, opts.registro);
  if (doContrato) avisos.push(doContrato);
  return { avisos };
}

/** Registra cada aviso (o remetente vê no cabeçalho; o dono do sistema, no log). */
export function registrarAvisos(log: LogErro, rotulo: string, avisos: AvisoDeDescontinuacao[], evento_id: string): void {
  for (const a of avisos) log(`${rotulo}: descontinuado`, a.alvo, evento_id, a.motivo ?? '');
}

export function criarHandlerRecebedor(opts: {
  segredos: string[];
  caixa: CaixaDeEntrada;
  modoContrato?: ModoContrato;
  modoEnvelope?: ModoEnvelope;
  /** 'transicao' aceita também quem assina só o corpo, sem carimbo; padrão 'estrito'. */
  modoAssinatura?: ModoAssinatura;
  /** Fim prometido do envelope v1 (AAAA-MM-DD) no modo `transicao`: vira `Sunset`. */
  sunsetEnvelopeV1?: string;
  /** Só para teste: registro com versões marcadas `descontinuado`. Padrão: o gerado. */
  registro?: Registro;
  agoraMs?: () => number;
  logErro?: LogErro;
}): (req: Request) => Promise<Response> {
  return async (req) => {
    const lido = await lerPostAssinado(req, opts.segredos, opts.agoraMs?.(), opts.modoAssinatura);
    if ('resposta' in lido) return lido.resposta;
    const r = lerEnvelope(lido.corpo);
    if ('erro' in r) return recusaDoEnvelope(r);
    // Apelidos: aceita o nome curto do contrato antigo e grava o universal.
    r.envelope.ids = normalizarIds(r.envelope.ids);
    const correlacao = correlacaoDe(r.envelope);
    const log = registradorDe(opts.logErro);
    const versao = conferirVersaoDoEnvelope({
      corpo: lido.corpo,
      envelope: r.envelope,
      modo: opts.modoEnvelope ?? 'v1',
      sunsetV1: opts.sunsetEnvelopeV1,
      registro: opts.registro,
    });
    if ('recusa' in versao) return versao.recusa;
    const { avisos } = versao;
    registrarAvisos(log, 'eventos-inbox', avisos, r.envelope.evento_id);
    const recusa = conferirContratoDoEnvelope({
      envelope: r.envelope,
      modo: opts.modoContrato ?? 'off',
      log,
      rotulo: 'eventos-inbox',
    });
    if (recusa) return comAvisos(recusa, avisos);
    if (correlacao) r.envelope.ids = { ...r.envelope.ids, correlacao_id: correlacao };
    try {
      const novo = await opts.caixa.receber(r.envelope);
      return comAvisos(json({ ok: true, repetido: !novo }), avisos);
    } catch (erro) {
      log('eventos-inbox: falha', r.envelope.tipo, r.envelope.evento_id, motivoDoErro(erro));
      return json({ erro: 'falha_ao_receber' }, 500);
    }
  };
}

// -----------------------------------------------------------------------------
// Sobre o supabase-js do sistema (service_role, só na edge)
// -----------------------------------------------------------------------------
export interface ClienteRpcEventos {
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
