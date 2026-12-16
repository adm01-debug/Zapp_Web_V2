/**
 * Envelope v2 (E014): correlacao obrigatoria, apelidos de id e chaves com nome
 * — com requisicao assinada de verdade, sem banco e sem docker:
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/envelope.test.ts
 */
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { assinar, cabecalhosAssinados, conferirAssinatura } from './assinatura.ts';
import {
  CABECALHO_CONTRATO,
  chaveNomeada,
  conferirEnvelopeV2,
  correlacaoDe,
  idsSemCorrelacao,
  lerChaves,
  lerModoEnvelope,
  normalizarIds,
  todasAsChaves,
  type ModoEnvelope,
} from './envelope.ts';
import {
  criarHandlerRecebedor,
  despacharLote,
  type CaixaDeEntrada,
  type EntregaReservada,
  type Envelope,
  type FilaDeSaida,
} from './eventos.ts';

const K1 = 'chave-ativa-de-teste-sem-valor-em-producao';
const K2 = 'chave-proxima-de-teste-sem-valor-em-producao';
const K_FORA = 'chave-que-ninguem-cadastrou';
const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
const COR = '44444444-4444-4444-8444-444444444444';
const EV = '33333333-3333-4333-8333-333333333333';

// -----------------------------------------------------------------------------
// Chaves com nome
// -----------------------------------------------------------------------------
Deno.test('lerChaves: vazio nao devolve chave nenhuma (fail-closed)', () => {
  assertEquals(lerChaves(undefined), {});
  assertEquals(lerChaves(''), {});
  assertEquals(lerChaves('   '), {});
});

Deno.test('lerChaves: formato v1 (texto e virgula) continua valendo', () => {
  assertEquals(lerChaves(K1), { ativa: K1 });
  assertEquals(lerChaves(` ${K1} , ${K2} `), { ativa: K1, ativa_2: K2 });
});

Deno.test('lerChaves: JSON com nomes', () => {
  assertEquals(lerChaves(`{"ativa":"${K1}","proxima":"${K2}"}`), { ativa: K1, proxima: K2 });
});

Deno.test('lerChaves: JSON por sistema vira sistema.nome', () => {
  assertEquals(
    lerChaves(`{"champions":{"ativa":"${K1}","proxima":"${K2}"},"supply":"${K_FORA}"}`),
    { 'champions.ativa': K1, 'champions.proxima': K2, supply: K_FORA },
  );
});

Deno.test('lerChaves: JSON quebrado ou lista nao devolve chave (fail-closed)', () => {
  assertEquals(lerChaves('{"ativa":'), {});
  assertEquals(lerChaves('["a","b"]'), {});
  assertEquals(lerChaves('{"ativa":123,"vazia":"  "}'), {});
});

Deno.test('todasAsChaves: sem repetir', () => {
  assertEquals(todasAsChaves({ ativa: K1, proxima: K2, copia: K1 }).sort(), [K1, K2].sort());
});

Deno.test('chaveNomeada: nome, padrao e ausente', () => {
  const mapa = { ativa: K1, proxima: K2 };
  assertEquals(chaveNomeada(mapa, 'proxima'), K2);
  assertEquals(chaveNomeada(mapa, 'ativa'), K1);
  assertEquals(chaveNomeada(mapa, undefined), K1);
  assertEquals(chaveNomeada(mapa, ''), K1);
  assertEquals(chaveNomeada(mapa, 'terceira'), undefined);
});

Deno.test('lerModoEnvelope: so v2 liga; qualquer outra coisa e v1', () => {
  assertEquals(lerModoEnvelope(undefined), 'v1');
  assertEquals(lerModoEnvelope('v1'), 'v1');
  assertEquals(lerModoEnvelope('V2'), 'v1');
  assertEquals(lerModoEnvelope('v2'), 'v2');
});

// -----------------------------------------------------------------------------
// Apelidos e correlacao
// -----------------------------------------------------------------------------
Deno.test('normalizarIds: nome curto vira universal', () => {
  assertEquals(normalizarIds({ pedido_id: UUID_A }), { champions_pedido_id: UUID_A });
  assertEquals(normalizarIds({ os_id: UUID_A }), { design_os_id: UUID_A });
  assertEquals(normalizarIds({ compra_id: UUID_A }), { supply_pedido_compra_id: UUID_A });
});

Deno.test('normalizarIds: universal que ja veio manda, e o resto fica intacto', () => {
  assertEquals(
    normalizarIds({ pedido_id: UUID_A, champions_pedido_id: UUID_B, singu_empresa_id: UUID_A }),
    { champions_pedido_id: UUID_B, singu_empresa_id: UUID_A },
  );
});

Deno.test('idsSemCorrelacao / correlacaoDe', () => {
  assertEquals(idsSemCorrelacao({ correlacao_id: COR, champions_pedido_id: UUID_A }), { champions_pedido_id: UUID_A });
  assertEquals(idsSemCorrelacao({ champions_pedido_id: UUID_A }), { champions_pedido_id: UUID_A });
  assertEquals(correlacaoDe({ correlacao_id: COR, ids: {} }), COR);
  assertEquals(correlacaoDe({ ids: { correlacao_id: COR } }), COR);
  assertEquals(correlacaoDe({ ids: {} }), undefined);
});

Deno.test('conferirEnvelopeV2: cada falta tem seu codigo', () => {
  const base = { versao: 1, ocorrido_em: '2026-12-11T12:00:00Z' };
  const ids = { champions_pedido_id: UUID_A };
  assertEquals(conferirEnvelopeV2({ corpo: base, ids, correlacao_id: COR }), null);
  assertEquals(conferirEnvelopeV2({ corpo: base, ids, correlacao_id: undefined }), 'correlacao_ausente');
  assertEquals(conferirEnvelopeV2({ corpo: base, ids, correlacao_id: 'nao-e-uuid' }), 'correlacao_ausente');
  assertEquals(conferirEnvelopeV2({ corpo: { ocorrido_em: base.ocorrido_em }, ids, correlacao_id: COR }), 'contrato_versao_ausente');
  assertEquals(conferirEnvelopeV2({ corpo: { versao: 1 }, ids, correlacao_id: COR }), 'ocorrido_em_ausente');
  assertEquals(conferirEnvelopeV2({ corpo: base, ids: { correlacao_id: COR }, correlacao_id: COR }), 'ids_ausentes');
});

// -----------------------------------------------------------------------------
// Recebedor de verdade (a)-(h)
// -----------------------------------------------------------------------------
function caixaFalsa() {
  const recebidos: Envelope[] = [];
  const caixa: CaixaDeEntrada = {
    receber(e) {
      recebidos.push(JSON.parse(JSON.stringify(e)) as Envelope);
      return Promise.resolve(true);
    },
  };
  return { caixa, recebidos };
}

async function postar(opts: {
  corpo: unknown;
  segredos: string[];
  assinarCom?: string;
  modo?: ModoEnvelope;
  cabecalhos?: Record<string, string>;
  carimboMs?: number;
  agoraMs?: number;
}) {
  const { caixa, recebidos } = caixaFalsa();
  const handler = criarHandlerRecebedor({
    segredos: opts.segredos,
    caixa,
    modoEnvelope: opts.modo ?? 'v1',
    agoraMs: opts.agoraMs === undefined ? undefined : () => opts.agoraMs!,
    logErro: () => {},
  });
  const texto = JSON.stringify(opts.corpo);
  const headers = opts.cabecalhos ??
    await cabecalhosAssinados(opts.assinarCom ?? opts.segredos[0], texto, opts.carimboMs ?? Date.now());
  const res = await handler(new Request('http://local/eventos-inbox', { method: 'POST', headers, body: texto }));
  return { status: res.status, corpo: await res.json(), recebidos };
}

const CORPO_V2 = {
  evento_id: EV, tipo: 'pedido.criado', versao: 1, origem: 'promo_champions',
  ocorrido_em: '2026-12-11T12:00:00Z', correlacao_id: COR,
  ids: { champions_pedido_id: UUID_A },
  dados: { numero: 'PED-1' },
};

Deno.test('(a) sem x-timestamp: 401', async () => {
  const texto = JSON.stringify(CORPO_V2);
  const r = await postar({
    corpo: CORPO_V2,
    segredos: [K1],
    cabecalhos: {
      'content-type': 'application/json',
      'x-webhook-signature': await assinar(K1, String(Math.floor(Date.now() / 1000)), texto),
    },
  });
  assertEquals(r.status, 401);
  assertEquals(r.corpo.erro, 'carimbo_invalido');
});

Deno.test('(b) assinatura so do corpo (formato DP): 401', async () => {
  const texto = JSON.stringify(CORPO_V2);
  const carimbo = String(Math.floor(Date.now() / 1000));
  // assinar('', texto) = HMAC sobre ".corpo"; o formato DP assina o corpo cru.
  const soCorpo = (await assinar(K1, '', texto)).replace('sha256=', '');
  const r = await postar({
    corpo: CORPO_V2,
    segredos: [K1],
    cabecalhos: {
      'content-type': 'application/json',
      'x-timestamp': carimbo,
      'x-webhook-signature': `sha256=${soCorpo}`,
    },
  });
  assertEquals(r.status, 401);
  assertEquals(r.corpo.erro, 'assinatura_invalida');
});

Deno.test('(c) carimbo de 6 minutos atras: 401', async () => {
  const agora = Date.now();
  const r = await postar({ corpo: CORPO_V2, segredos: [K1], carimboMs: agora - 360_000, agoraMs: agora });
  assertEquals(r.status, 401);
  assertEquals(r.corpo.erro, 'fora_da_janela');
});

Deno.test('(d) v2 sem correlacao_id: 422 correlacao_ausente', async () => {
  const { correlacao_id: _fora, ...sem } = CORPO_V2;
  const r = await postar({ corpo: sem, segredos: [K1], modo: 'v2' });
  assertEquals(r.status, 422);
  assertEquals(r.corpo.erro, 'correlacao_ausente');
  assertEquals(r.recebidos.length, 0);
});

Deno.test('(d2) v1 sem correlacao_id continua passando (nada quebra hoje)', async () => {
  const { correlacao_id: _fora, ...sem } = CORPO_V2;
  const r = await postar({ corpo: sem, segredos: [K1] });
  assertEquals(r.status, 200);
  assertEquals(r.recebidos.length, 1);
});

Deno.test('(e) corpo com pedido_id grava champions_pedido_id', async () => {
  const corpo = { ...CORPO_V2, ids: { pedido_id: UUID_A, os_id: UUID_B } };
  const r = await postar({ corpo, segredos: [K1], modo: 'v2' });
  assertEquals(r.status, 200);
  assertEquals(r.recebidos[0].ids, {
    champions_pedido_id: UUID_A,
    design_os_id: UUID_B,
    correlacao_id: COR,
  });
  assertEquals(r.recebidos[0].ids.pedido_id, undefined);
});

Deno.test('(e2) correlacao dentro de ids chega igual', async () => {
  const { correlacao_id: _fora, ...sem } = CORPO_V2;
  const corpo = { ...sem, ids: { pedido_id: UUID_A, correlacao_id: COR } };
  const r = await postar({ corpo, segredos: [K1], modo: 'v2' });
  assertEquals(r.status, 200);
  assertEquals(r.recebidos[0].ids, { champions_pedido_id: UUID_A, correlacao_id: COR });
});

Deno.test('(f)(g)(h) mapa por sistema: ativa e proxima passam, chave de fora nao', async () => {
  const segredos = todasAsChaves(lerChaves(`{"champions":{"ativa":"${K1}","proxima":"${K2}"}}`));
  const comProxima = await postar({ corpo: CORPO_V2, segredos, assinarCom: K2, modo: 'v2' });
  assertEquals(comProxima.status, 200);
  const comAtiva = await postar({ corpo: CORPO_V2, segredos, assinarCom: K1, modo: 'v2' });
  assertEquals(comAtiva.status, 200);
  const deFora = await postar({ corpo: CORPO_V2, segredos, assinarCom: K_FORA, modo: 'v2' });
  assertEquals(deFora.status, 401);
  assertEquals(deFora.corpo.erro, 'assinatura_invalida');
});

Deno.test('sem chave nenhuma no destino: 500 sem_segredo (nao aceita sem conferir)', async () => {
  const r = await postar({ corpo: CORPO_V2, segredos: todasAsChaves(lerChaves('')), assinarCom: K1 });
  assertEquals(r.status, 500);
  assertEquals(r.corpo.erro, 'sem_segredo');
});

// -----------------------------------------------------------------------------
// Despachante: rotacao pelo NOME da chave
// -----------------------------------------------------------------------------
function envelopeDe(i: number): Envelope {
  return {
    evento_id: `000000${String(i).padStart(2, '0')}-0000-4000-8000-000000000000`,
    tipo: 'pedido.criado', versao: 1, origem: 'promo_champions',
    ocorrido_em: '2026-12-11T12:00:00Z',
    ids: { champions_pedido_id: UUID_A, correlacao_id: COR },
    dados: { numero: `PED-${i}` },
  };
}

function filaFalsa(entregas: EntregaReservada[]) {
  const desfechos: Array<{ ok: boolean; erro: string | null }> = [];
  const fila: FilaDeSaida = {
    reservarLote() {
      return Promise.resolve(entregas);
    },
    finalizar(_e, _d, ok, erro) {
      desfechos.push({ ok, erro });
      return Promise.resolve(ok ? 'entregue' : 'pendente');
    },
  };
  return { fila, desfechos };
}

/** Destino que confere a assinatura com a chave que o nome daquela entrega manda. */
function destinoFalso(esperado: (url: string) => string) {
  const contratos: string[] = [];
  const enviar = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const h = new Headers(init?.headers);
    contratos.push(h.get(CABECALHO_CONTRATO) ?? '');
    const conferida = await conferirAssinatura({
      segredos: [esperado(u)],
      assinatura: h.get('x-webhook-signature'),
      timestamp: h.get('x-timestamp'),
      corpo: String(init?.body ?? ''),
    });
    return new Response(null, { status: conferida.ok ? 200 : 401 });
  }) as unknown as typeof fetch;
  return { enviar, contratos };
}

Deno.test('(i) rotacao no meio do lote: 20 entregas, 0 erro', async () => {
  // As 10 primeiras ainda com 'ativa', as 10 ultimas ja com 'proxima' — como o
  // banco entrega enquanto alguem troca evento_destinos.nome_chave.
  const entregas: EntregaReservada[] = Array.from({ length: 20 }, (_, i) => ({
    evento_id: envelopeDe(i).evento_id,
    destino: i < 10 ? 'finance.ativa' : 'finance.proxima',
    tentativas: 1,
    url: i < 10 ? 'http://local/ativa' : 'http://local/proxima',
    segredo_env: 'PROMO_EVENTOS_FINANCE',
    nome_chave: i < 10 ? 'ativa' : 'proxima',
    envelope: envelopeDe(i),
  }));
  const { fila, desfechos } = filaFalsa(entregas);
  // O destino confere com a chave do nome que o despachante deveria ter usado.
  const { enviar, contratos } = destinoFalso((u) => (u.endsWith('/ativa') ? K1 : K2));
  const resumo = await despacharLote({
    fila,
    segredoDe: () => `{"ativa":"${K1}","proxima":"${K2}"}`,
    fetch: enviar,
  });
  assertEquals(resumo.entregues, 20);
  assertEquals(resumo.falhas, 0);
  assertEquals(resumo.mortos, 0);
  assertEquals(desfechos.filter((d) => !d.ok).length, 0);
  assertEquals(new Set(contratos), new Set(['pedido.criado@1']));
});

Deno.test('despachante: nome_chave ausente usa a ativa (destino antigo nao quebra)', async () => {
  const entregas: EntregaReservada[] = [{
    evento_id: envelopeDe(1).evento_id, destino: 'finance', tentativas: 1,
    url: 'http://local/ativa', segredo_env: 'PROMO_EVENTOS_FINANCE', envelope: envelopeDe(1),
  }];
  const { fila } = filaFalsa(entregas);
  const { enviar } = destinoFalso(() => K1);
  // Segredo em texto puro (formato v1): lerChaves chama essa chave de 'ativa'.
  const resumo = await despacharLote({ fila, segredoDe: () => K1, fetch: enviar });
  assertEquals(resumo.entregues, 1);
});

Deno.test('despachante: nome que o segredo nao tem para a fila com sem_chave', async () => {
  const entregas: EntregaReservada[] = [{
    evento_id: envelopeDe(2).evento_id, destino: 'finance', tentativas: 1,
    url: 'http://local/ativa', segredo_env: 'PROMO_EVENTOS_FINANCE',
    nome_chave: 'terceira', envelope: envelopeDe(2),
  }];
  const { fila, desfechos } = filaFalsa(entregas);
  const { enviar } = destinoFalso(() => K1);
  const resumo = await despacharLote({ fila, segredoDe: () => `{"ativa":"${K1}"}`, fetch: enviar });
  assertEquals(resumo.entregues, 0);
  assert(desfechos[0].erro !== null);
  assertStringIncludes(desfechos[0].erro!, 'sem_chave:PROMO_EVENTOS_FINANCE#terceira');
});

Deno.test('despachante: segredo ausente continua dando sem_segredo (texto de hoje)', async () => {
  const entregas: EntregaReservada[] = [{
    evento_id: envelopeDe(3).evento_id, destino: 'finance', tentativas: 1,
    url: 'http://local/ativa', segredo_env: 'PROMO_EVENTOS_INEXISTENTE', envelope: envelopeDe(3),
  }];
  const { fila, desfechos } = filaFalsa(entregas);
  const { enviar } = destinoFalso(() => K1);
  await despacharLote({ fila, segredoDe: () => undefined, fetch: enviar });
  assertEquals(desfechos[0].erro, 'sem_segredo:PROMO_EVENTOS_INEXISTENTE');
});
