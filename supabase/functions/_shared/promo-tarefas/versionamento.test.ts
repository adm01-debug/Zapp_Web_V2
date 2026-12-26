// deno test edge/_shared/ — versionamento de contrato (v1/v2) e de envelope,
// com compatibilidade retroativa enquanto uma versão está descontinuada.
//
// Fora os dois casos reais (pedido.formalizado@1 e pedido.criado@1, no fim do
// arquivo), os testes injetam uma cópia em
// que `tarefa.concluida@1` sai em favor da v2, sem mexer em contratos/.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { cabecalhosAssinados } from './assinatura.ts';
import type { BancoTarefas } from './banco.ts';
import { ESQUEMAS, REGISTRO, type Registro } from './contratos.gerado.ts';
import { lerModoEnvelope, type ModoEnvelope } from './envelope.ts';
import {
  type CaixaDeEntrada,
  criarHandlerDespachante,
  criarHandlerRecebedor,
  type EntregaReservada,
  type Envelope,
  EnvelopeSchema,
  type FilaDeSaida,
  type ModoContrato,
} from './eventos.ts';
import { criarHandlerInbox } from './inbox.ts';
import { ErroDeValidacaoSchema } from './validacao.ts';
import {
  avisoDoContrato,
  CABECALHO_DESCONTINUADO,
  cabecalhosDeDescontinuacao,
  descontinuacaoDo,
  lerData,
} from './versionamento.ts';

const SEGREDO = 'segredo-de-teste-sem-valor-em-producao';
const UUID_A = '11111111-1111-4111-8111-111111111111';
const EV = '33333333-3333-4333-8333-333333333333';
const COR = '44444444-4444-4444-8444-444444444444';
const MODOS: ModoContrato[] = ['off', 'avisar', 'exigir'];

const DESCONTINUACAO = { desde: '2026-12-01', remover_apos: '2027-06-30', substituto: 2 };
/** Cópia do registro com tarefa.concluida@1 descontinuada. */
const REGISTRO_COM_V1_SAINDO: Registro = {
  ...REGISTRO,
  eventos: REGISTRO.eventos.map((e) =>
    e.tipo === 'tarefa.concluida' && e.versao === 1 ? { ...e, descontinuado: DESCONTINUACAO } : e
  ),
};

// -----------------------------------------------------------------------------
// Ajudantes
// -----------------------------------------------------------------------------
type Esquema = Record<string, unknown>;

/** O menor payload que cumpre o esquema (só os obrigatórios). */
function amostra(e: Esquema): unknown {
  if (Array.isArray(e.enum)) return e.enum[0];
  const tipos = e.type === undefined ? [] : ([] as string[]).concat(e.type as string | string[]);
  switch (tipos.find((t) => t !== 'null') ?? 'null') {
    case 'object': {
      const props = (e.properties ?? {}) as Record<string, Esquema>;
      return Object.fromEntries(((e.required ?? []) as string[]).map((n) => [n, amostra(props[n])]));
    }
    case 'array':
      return Array.from({ length: Math.max(1, Number(e.minItems ?? 1)) }, () => amostra((e.items ?? { type: 'string' }) as Esquema));
    case 'string':
      if (e.format === 'uuid') return UUID_A;
      if (e.format === 'date-time') return '2026-12-25T12:00:00Z';
      if (e.format === 'date') return '2026-12-25';
      return 'x'.repeat(Math.max(1, Number(e.minLength ?? 1)));
    case 'integer':
    case 'number':
      return Math.max(1, Number(e.minimum ?? 1));
    case 'boolean':
      return true;
    default:
      return null;
  }
}

/** Envelope v2 completo (correlação, versão, ocorrido_em) com o payload mínimo do contrato. */
function envelopeDe(tipo: string, versao: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const p = amostra(ESQUEMAS[`${tipo}@${versao}`] as Esquema) as { ids: Record<string, string>; dados: unknown };
  return {
    evento_id: EV, tipo, versao, origem: 'promo_tarefas', ocorrido_em: '2026-12-25T12:00:00Z',
    correlacao_id: COR, ids: p.ids, dados: p.dados, ...extra,
  };
}

interface Resposta {
  status: number;
  texto: string;
  cabecalhos: Headers;
}

async function postar(handler: (r: Request) => Promise<Response>, corpo: unknown): Promise<Resposta> {
  const texto = JSON.stringify(corpo);
  const res = await handler(new Request('http://local/edge', {
    method: 'POST',
    headers: await cabecalhosAssinados(SEGREDO, texto),
    body: texto,
  }));
  return { status: res.status, texto: await res.text(), cabecalhos: res.headers };
}

function banco(): BancoTarefas {
  return {
    processarEvento: () => Promise.resolve({ repetido: false, criadas: [UUID_A], concluidas: [] }),
    listar: () => Promise.resolve({ tarefas: [], eventos: [], ate_seq: 0 }),
    atualizar: (p) => Promise.resolve({ ok: true, versao: p.versao + 1 }),
  };
}

function caixa(): CaixaDeEntrada & { recebidos: Envelope[] } {
  const recebidos: Envelope[] = [];
  return { recebidos, receber: (e) => (recebidos.push(e), Promise.resolve(true)) };
}

interface Opcoes {
  modoContrato?: ModoContrato;
  modoEnvelope?: ModoEnvelope;
  sunsetEnvelopeV1?: string;
  registro?: Registro;
}

/** As duas edges que recebem evento, com as mesmas opções. */
function inboxes(o: Opcoes) {
  const logs: string[] = [];
  const logErro = (...a: unknown[]) => logs.push(a.map(String).join(' '));
  return {
    logs,
    lista: [
      { nome: 'tarefas-inbox', handler: criarHandlerInbox({ segredos: [SEGREDO], banco: banco(), logErro, ...o }) },
      { nome: 'eventos-inbox', handler: criarHandlerRecebedor({ segredos: [SEGREDO], caixa: caixa(), logErro, ...o }) },
    ],
  };
}

const temAviso = (r: Resposta) => r.cabecalhos.has(CABECALHO_DESCONTINUADO);

// -----------------------------------------------------------------------------
// Unidade
// -----------------------------------------------------------------------------
Deno.test('lerData: só AAAA-MM-DD de calendário vira data; o resto some (env mal escrita não vira cabeçalho)', () => {
  assertEquals(lerData('2027-06-30'), '2027-06-30');
  for (const ruim of [undefined, null, '', '2027-02-30', '30/06/2027', '2027-6-30', '2027-06-30T00:00:00Z']) {
    assertEquals(lerData(ruim), undefined, String(ruim));
  }
});

Deno.test('lerModoEnvelope: v1 (padrão), v2 e transicao; qualquer outra coisa é v1', () => {
  assertEquals(['v2', 'transicao', 'v1', undefined, 'V2', 'qualquer'].map(lerModoEnvelope), [
    'v2', 'transicao', 'v1', 'v1', 'v1', 'v1',
  ]);
});

Deno.test('cabeçalhos: Deprecation @epoch (RFC 9745), Sunset em data HTTP (RFC 8594), datas mais cedo vencem', () => {
  const h = cabecalhosDeDescontinuacao([
    { alvo: 'contrato a.b@1', substituto: 2, desde: '2026-12-01', remover_apos: '2027-06-30' },
    { alvo: 'envelope@1', substituto: 2, remover_apos: '2027-03-31', motivo: 'correlacao_ausente' },
  ]);
  assertEquals(h.deprecation, `@${Date.UTC(2026, 11, 1) / 1000}`);
  assertEquals(h.sunset, 'Wed, 31 Mar 2027 00:00:00 GMT');
  assertEquals(
    h[CABECALHO_DESCONTINUADO],
    'contrato a.b@1; substituto=2; remover_apos=2027-06-30, envelope@1; substituto=2; remover_apos=2027-03-31; motivo=correlacao_ausente',
  );
  assertEquals(cabecalhosDeDescontinuacao([]), {});
  // Sem `desde` não há data para o Deprecation: fica só o aviso próprio.
  assertEquals(Object.keys(cabecalhosDeDescontinuacao([{ alvo: 'envelope@1', substituto: 2 }])), [CABECALHO_DESCONTINUADO]);
});

Deno.test('registro: a marca vale só para a versão marcada; a v2 e os outros tipos seguem em dia', () => {
  assertEquals(descontinuacaoDo('tarefa.concluida', 1, REGISTRO_COM_V1_SAINDO), DESCONTINUACAO);
  assertEquals(descontinuacaoDo('tarefa.concluida', 2, REGISTRO_COM_V1_SAINDO), null);
  assertEquals(descontinuacaoDo('tarefa.cancelada', 1, REGISTRO_COM_V1_SAINDO), null);
  assertEquals(descontinuacaoDo('tarefa.concluida', 9, REGISTRO_COM_V1_SAINDO), null);
  assertEquals(avisoDoContrato('tarefa.concluida', 1, REGISTRO_COM_V1_SAINDO)?.alvo, 'contrato tarefa.concluida@1');
  // Toda marca do registro real aponta para versão registrada (check-contratos garante).
  for (const e of REGISTRO.eventos.filter((x) => x.descontinuado)) {
    const tipo = e.descontinuado!.substituto_tipo ?? e.tipo;
    assert(REGISTRO.eventos.some((x) => x.tipo === tipo && x.versao === e.descontinuado!.substituto), e.tipo);
  }
});

// -----------------------------------------------------------------------------
// Contrato descontinuado: continua aceito, igual, e avisa
// -----------------------------------------------------------------------------
Deno.test('v1 descontinuada: nas duas edges e nos 3 modos, mesmo status e mesmo corpo de antes + Deprecation/Sunset', async () => {
  for (const modoContrato of MODOS) {
    const antes = inboxes({ modoContrato });
    const agora = inboxes({ modoContrato, registro: REGISTRO_COM_V1_SAINDO });
    for (let i = 0; i < 2; i++) {
      const rotulo = `${agora.lista[i].nome}/${modoContrato}`;
      const r0 = await postar(antes.lista[i].handler, envelopeDe('tarefa.concluida', 1));
      const r1 = await postar(agora.lista[i].handler, envelopeDe('tarefa.concluida', 1));
      assertEquals(r0.status, 200, `${rotulo}: ${r0.texto}`);
      assertEquals([r1.status, r1.texto], [r0.status, r0.texto], rotulo);
      assert(!temAviso(r0), `${rotulo}: aviso sem descontinuação`);
      assertEquals(
        r1.cabecalhos.get(CABECALHO_DESCONTINUADO),
        'contrato tarefa.concluida@1; substituto=2; remover_apos=2027-06-30',
        rotulo,
      );
      assertEquals(r1.cabecalhos.get('deprecation'), `@${Date.UTC(2026, 11, 1) / 1000}`, rotulo);
      assertEquals(r1.cabecalhos.get('sunset'), 'Wed, 30 Jun 2027 00:00:00 GMT', rotulo);
    }
    // O dono vê no log de cada edge.
    assertEquals(agora.logs.filter((l) => l.includes(': descontinuado contrato tarefa.concluida@1')).length, 2, agora.logs.join('\n'));
  }
});

Deno.test('a substituta (v2) passa sem aviso, nas duas edges e nos 3 modos', async () => {
  for (const modoContrato of MODOS) {
    for (const { nome, handler } of inboxes({ modoContrato, registro: REGISTRO_COM_V1_SAINDO }).lista) {
      const r = await postar(handler, envelopeDe('tarefa.concluida', 2));
      assertEquals(r.status, 200, `${nome}/${modoContrato}: ${r.texto}`);
      assert(!temAviso(r) && !r.cabecalhos.has('deprecation') && !r.cabecalhos.has('sunset'), `${nome}/${modoContrato}`);
    }
  }
});

Deno.test('v1 descontinuada e inválida em exigir: a mesma 422 no formato único de antes, agora com o aviso', async () => {
  const invalido = envelopeDe('tarefa.concluida', 1, { ids: {} });
  const antes = inboxes({ modoContrato: 'exigir' });
  const agora = inboxes({ modoContrato: 'exigir', registro: REGISTRO_COM_V1_SAINDO });
  for (let i = 0; i < 2; i++) {
    const r0 = await postar(antes.lista[i].handler, invalido);
    const r1 = await postar(agora.lista[i].handler, invalido);
    assertEquals(r0.status, 422, r0.texto);
    assert(ErroDeValidacaoSchema.safeParse(JSON.parse(r1.texto)).success, r1.texto);
    assertEquals([r1.status, r1.texto], [r0.status, r0.texto]);
    assertEquals(JSON.parse(r1.texto).erro, 'contrato_invalido');
    assert(temAviso(r1), agora.lista[i].nome);
  }
});

Deno.test('versão que não existe (v3) continua recusada em exigir como contrato_nao_registrado no campo versao', async () => {
  for (const { nome, handler } of inboxes({ modoContrato: 'exigir', registro: REGISTRO_COM_V1_SAINDO }).lista) {
    const r = await postar(handler, envelopeDe('tarefa.concluida', 2, { versao: 3 }));
    assertEquals(r.status, 422, nome);
    const corpo = JSON.parse(r.texto);
    assertEquals([corpo.erro, corpo.campos[0].campo, corpo.versao], ['contrato_nao_registrado', 'versao', 3], nome);
    assert(!temAviso(r), nome);
  }
});

Deno.test('registro real: toda versão antiga de tipo com v2 segue aceita em exigir nas duas edges, com aviso só na que sai', async () => {
  const comV2 = [...new Set(REGISTRO.eventos.filter((e) => e.versao > 1).map((e) => e.tipo))];
  assert(comV2.length >= 3, comV2.join(','));
  for (const tipo of comV2) {
    for (const ev of REGISTRO.eventos.filter((e) => e.tipo === tipo)) {
      for (const { nome, handler } of inboxes({ modoContrato: 'exigir' }).lista) {
        const r = await postar(handler, envelopeDe(tipo, ev.versao));
        assertEquals(r.status, 200, `${nome} ${tipo}@${ev.versao}: ${r.texto}`);
        assertEquals(temAviso(r), !!ev.descontinuado, `${nome} ${tipo}@${ev.versao}`);
      }
    }
  }
});

// -----------------------------------------------------------------------------
// Envelope v1 → v2: o modo `transicao`
// -----------------------------------------------------------------------------
Deno.test('envelope: v1 aceita sem aviso; transicao aceita o v1 com aviso; v2 recusa o v1 (422) — nas duas edges', async () => {
  const v1 = envelopeDe('tarefa.concluida', 2);
  delete v1.correlacao_id;
  const v2 = envelopeDe('tarefa.concluida', 2);
  const corpos = new Map<string, string>();
  for (const modoEnvelope of ['v1', 'transicao', 'v2'] as ModoEnvelope[]) {
    const { lista, logs } = inboxes({ modoEnvelope, sunsetEnvelopeV1: '2027-03-31' });
    for (const { nome, handler } of lista) {
      const rotulo = `${nome}/${modoEnvelope}`;
      const r = await postar(handler, v1);
      if (modoEnvelope === 'v2') {
        assertEquals(r.status, 422, rotulo);
        assertEquals(JSON.parse(r.texto).campos, [{ campo: 'correlacao_id', motivo: 'obrigatorio', mensagem: 'campo obrigatório ausente' }]);
      } else {
        assertEquals(r.status, 200, `${rotulo}: ${r.texto}`);
        // O corpo do aceite não muda entre v1 e transicao: só o cabeçalho.
        if (corpos.has(nome)) assertEquals(r.texto, corpos.get(nome), rotulo);
        corpos.set(nome, r.texto);
      }
      if (modoEnvelope === 'transicao') {
        assertEquals(
          r.cabecalhos.get(CABECALHO_DESCONTINUADO),
          'envelope@1; substituto=2; remover_apos=2027-03-31; motivo=correlacao_ausente',
          rotulo,
        );
        assertEquals(r.cabecalhos.get('sunset'), 'Wed, 31 Mar 2027 00:00:00 GMT', rotulo);
      } else {
        assert(!temAviso(r), rotulo);
      }
      // O envelope v2 completo passa nos três modos, sem aviso.
      const completo = await postar(handler, v2);
      assertEquals(completo.status, 200, `${rotulo} v2: ${completo.texto}`);
      assert(!temAviso(completo), `${rotulo} v2`);
    }
    if (modoEnvelope === 'transicao') assertEquals(logs.filter((l) => l.includes('descontinuado envelope@1')).length, 2);
  }
});

Deno.test('envelope transicao + contrato descontinuado: os dois avisos na mesma resposta', async () => {
  const v1 = envelopeDe('tarefa.concluida', 1);
  delete v1.correlacao_id;
  for (const { nome, handler } of inboxes({ modoEnvelope: 'transicao', registro: REGISTRO_COM_V1_SAINDO }).lista) {
    const r = await postar(handler, v1);
    assertEquals(r.status, 200, nome);
    const aviso = r.cabecalhos.get(CABECALHO_DESCONTINUADO)!;
    assert(aviso.includes('envelope@1; substituto=2') && aviso.includes('contrato tarefa.concluida@1; substituto=2'), aviso);
    assertEquals(r.cabecalhos.get('sunset'), 'Wed, 30 Jun 2027 00:00:00 GMT', nome);
  }
});

// -----------------------------------------------------------------------------
// Despachante: o aviso do destino chega ao resumo do lote
// -----------------------------------------------------------------------------
function filaCom(envelopes: Envelope[]) {
  const finais: Array<{ ok: boolean; erro: string | null }> = [];
  const fila: FilaDeSaida = {
    reservarLote: () => Promise.resolve(envelopes.map((envelope): EntregaReservada => ({
      evento_id: envelope.evento_id, destino: 'destino', tentativas: 1, url: 'http://destino/eventos-inbox',
      segredo_env: 'PROMO_EVENTOS_SEGREDO_DESTINO', envelope,
    }))),
    finalizar: (_id, _d, ok, erro) => (finais.push({ ok, erro }), Promise.resolve(ok ? 'entregue' : 'erro')),
  };
  return { fila, finais };
}

Deno.test('despachante → recebedor com v1 descontinuada: entregue (2xx), e o aviso vai para detalhes[].descontinuado', async () => {
  const destino = criarHandlerRecebedor({
    segredos: [SEGREDO], caixa: caixa(), modoContrato: 'exigir', registro: REGISTRO_COM_V1_SAINDO, logErro: () => {},
  });
  const v1 = EnvelopeSchema.parse(envelopeDe('tarefa.concluida', 1)) as Envelope;
  const v2 = EnvelopeSchema.parse({ ...envelopeDe('tarefa.concluida', 2), evento_id: UUID_A }) as Envelope;
  const { fila, finais } = filaCom([v1, v2]);
  const h = criarHandlerDespachante({
    segredoCron: 'cron', fila, segredoDe: () => SEGREDO, fetch: (u, i) => destino(new Request(u as string, i)),
  });
  const corpo = await (await h(new Request('http://local/d', { method: 'POST', headers: { 'x-cron-secret': 'cron' } }))).json();
  assertEquals([corpo.entregues, corpo.falhas, corpo.mortos], [2, 0, 0]);
  assertEquals(finais, [{ ok: true, erro: null }, { ok: true, erro: null }]);
  assertEquals(corpo.detalhes[0].descontinuado, 'contrato tarefa.concluida@1; substituto=2; remover_apos=2027-06-30');
  assertEquals('descontinuado' in corpo.detalhes[1], false);
});

// -----------------------------------------------------------------------------
// 0.23.0: o pedido completo. A v1 e o pedido.criado continuam entrando, com aviso
// -----------------------------------------------------------------------------
Deno.test('pedido.formalizado@1 e pedido.criado@1: aceitos em exigir nas duas edges, e o aviso aponta o pedido completo', async () => {
  const esperado: Array<[string, string]> = [
    ['pedido.formalizado', 'contrato pedido.formalizado@1; substituto=2; remover_apos=2027-06-30'],
    ['pedido.criado', 'contrato pedido.criado@1; substituto=pedido.formalizado@2; remover_apos=2027-06-30'],
  ];
  for (const [tipo, aviso] of esperado) {
    for (const { nome, handler } of inboxes({ modoContrato: 'exigir' }).lista) {
      const r = await postar(handler, envelopeDe(tipo, 1));
      assertEquals([r.status, r.cabecalhos.get(CABECALHO_DESCONTINUADO)], [200, aviso], `${nome} ${tipo}`);
    }
  }
  for (const { nome, handler } of inboxes({ modoContrato: 'exigir' }).lista) {
    const r = await postar(handler, envelopeDe('pedido.formalizado', 2));
    assertEquals([r.status, r.cabecalhos.get(CABECALHO_DESCONTINUADO)], [200, null], nome);
  }
});
