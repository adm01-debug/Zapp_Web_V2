/**
 * Testes de contrato das QUATRO edges do kit (tarefas-api, tarefas-inbox,
 * eventos-inbox, eventos-despachante), com requisição assinada de verdade e
 * banco/caixa/fila de mentira — sem banco e sem docker:
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/contrato.endpoints.test.ts
 *
 * O que fica provado:
 *  - payload válido passa, e a resposta de sucesso tem forma fixa (zod);
 *  - TODA recusa de validação é 422 no formato único de validacao.ts
 *    (`erro` = `codigo`, `mensagem`, `campos[{campo, motivo, mensagem}]`), para
 *    campo ausente, null, tipo errado, valor vazio e formato errado, em cada
 *    campo de cada edge — e o banco/caixa não é tocado;
 *  - o mesmo envelope recusado sai IGUAL das duas inboxes;
 *  - a recusa não ecoa o valor recebido (pode ser dado pessoal);
 *  - cada um dos contratos registrados (contratos/registro.json) aceita um
 *    payload mínimo válido e recusa, campo obrigatório a campo obrigatório,
 *    ausência, tipo errado e vazio — com o mesmo formato, pela edge.
 */
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { cabecalhosAssinados } from './assinatura.ts';
import { criarHandlerApi, PedidoApiSchema } from './api.ts';
import type { BancoTarefas, ResultadoAtualizacao } from './banco.ts';
import { ESQUEMAS, REGISTRO, type Registro } from './contratos.gerado.ts';
import { validarContrato } from './contrato.ts';
import {
  criarHandlerDespachante,
  criarHandlerRecebedor,
  EnvelopeSchema,
  type CaixaDeEntrada,
  type EntregaReservada,
  type Envelope,
  type FilaDeSaida,
  type ModoContrato,
} from './eventos.ts';
import type { ModoEnvelope } from './envelope.ts';
import { criarHandlerInbox } from './inbox.ts';
import { ErroDeValidacaoSchema, MENSAGENS, MOTIVOS_DE_CAMPO, type MotivoDoCampo } from './validacao.ts';

const SEGREDO = 'segredo-de-teste-sem-valor-em-producao';
const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
const EV = '33333333-3333-4333-8333-333333333333';
const COR = '44444444-4444-4444-8444-444444444444';

// -----------------------------------------------------------------------------
// Falsos e postagem assinada
// -----------------------------------------------------------------------------
function bancoFalso(atualizar?: (p: { patch: Record<string, unknown> }) => ResultadoAtualizacao) {
  const chamadas: string[] = [];
  const banco: BancoTarefas = {
    processarEvento(e) {
      chamadas.push(`evento:${e.tipo}`);
      return Promise.resolve({ repetido: false, criadas: [UUID_A], concluidas: [] });
    },
    listar(f) {
      chamadas.push(`listar:${f.responsavel_id}:${f.desde_seq}`);
      return Promise.resolve({ tarefas: [], eventos: [], ate_seq: 0 });
    },
    atualizar(p) {
      chamadas.push(`atualizar:${p.tarefa_id}`);
      return Promise.resolve(atualizar ? atualizar(p) : { ok: true, versao: p.versao + 1 });
    },
  };
  return { banco, chamadas };
}

function caixaFalsa() {
  const recebidos: Envelope[] = [];
  const caixa: CaixaDeEntrada = {
    receber(e) {
      recebidos.push(e);
      return Promise.resolve(true);
    },
  };
  return { caixa, recebidos };
}

interface Resposta {
  status: number;
  // deno-lint-ignore no-explicit-any
  corpo: any;
  texto: string;
}

async function postar(handler: (r: Request) => Promise<Response>, corpo: unknown): Promise<Resposta> {
  const texto = typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
  const res = await handler(new Request('http://local/edge', {
    method: 'POST',
    headers: await cabecalhosAssinados(SEGREDO, texto),
    body: texto,
  }));
  const bruto = await res.text();
  return { status: res.status, corpo: JSON.parse(bruto), texto: bruto };
}

function api(atualizar?: (p: { patch: Record<string, unknown> }) => ResultadoAtualizacao) {
  const { banco, chamadas } = bancoFalso(atualizar);
  return { handler: criarHandlerApi({ segredos: [SEGREDO], banco, logErro: () => {} }), chamadas };
}

/** Registro sem versão de saída: aqui se testa o defeito, não o aviso de `pedido.criado@1` (0.23.0). */
const EM_DIA: Registro = { ...REGISTRO, eventos: REGISTRO.eventos.map(({ descontinuado: _sai, ...e }) => e) };

function tarefasInbox(modoContrato: ModoContrato = 'off') {
  const { banco, chamadas } = bancoFalso();
  const avisos: string[] = [];
  const handler = criarHandlerInbox({
    segredos: [SEGREDO], banco, modoContrato, registro: EM_DIA, logErro: (...a) => avisos.push(a.map(String).join(' ')),
  });
  return { handler, chamadas, avisos };
}

function eventosInbox(modoContrato: ModoContrato = 'off', modoEnvelope: ModoEnvelope = 'v1') {
  const { caixa, recebidos } = caixaFalsa();
  const avisos: string[] = [];
  const handler = criarHandlerRecebedor({
    segredos: [SEGREDO], caixa, modoContrato, modoEnvelope, registro: EM_DIA, logErro: (...a) => avisos.push(a.map(String).join(' ')),
  });
  return { handler, recebidos, avisos };
}

/** O que toda recusa de validação tem de cumprir, por edge. */
function conferirRecusa(r: Resposta, esperado: { codigo: string; campo?: string; motivo?: MotivoDoCampo }, rotulo: string) {
  assertEquals(r.status, 422, `${rotulo}: status ${r.status} ${r.texto}`);
  const formato = ErroDeValidacaoSchema.safeParse(r.corpo);
  assert(formato.success, `${rotulo}: fora do formato único: ${r.texto}`);
  assertEquals(r.corpo.erro, esperado.codigo, `${rotulo}: ${r.texto}`);
  assertEquals(r.corpo.mensagem, MENSAGENS[esperado.codigo], `${rotulo}: sem mensagem própria para ${esperado.codigo}`);
  if (esperado.campo !== undefined) {
    const achado = r.corpo.campos.find((c: { campo: string }) => c.campo === esperado.campo);
    assert(achado, `${rotulo}: campo ${esperado.campo} fora de campos: ${r.texto}`);
    if (esperado.motivo) assertEquals(achado.motivo, esperado.motivo, `${rotulo}: ${r.texto}`);
  }
}

// -----------------------------------------------------------------------------
// Formas de sucesso (zod): quem consome pode contar com elas
// -----------------------------------------------------------------------------
const RespostaListarSchema = z.object({ ok: z.literal(true) }).passthrough();
const RespostaAtualizarSchema = z.object({ ok: z.literal(true), versao: z.number().int() }).passthrough();
const RespostaTarefasInboxSchema = z.object({
  ok: z.literal(true), repetido: z.boolean(), criadas: z.array(z.string()), concluidas: z.array(z.string()),
}).passthrough();
const RespostaEventosInboxSchema = z.object({ ok: z.literal(true), repetido: z.boolean() }).strict();
const RespostaDespachanteSchema = z.object({
  ok: z.literal(true),
  entregues: z.number().int().min(0),
  falhas: z.number().int().min(0),
  mortos: z.number().int().min(0),
  detalhes: z.array(z.object({
    evento_id: z.string(), destino: z.string(), status: z.string().nullable(), erro: z.string().optional(),
    descontinuado: z.string().optional(),
  }).strict()),
}).strict();
const RespostaErroSimplesSchema = z.object({ erro: z.string().regex(/^[a-z_]+$/) }).strict();

// -----------------------------------------------------------------------------
// Valores de teste por campo: ausente, null, tipo errado, vazio, formato errado
// -----------------------------------------------------------------------------
const AUSENTE = Symbol('ausente');
type Caso = { nome: string; valor: unknown; motivo: MotivoDoCampo };

const CASOS_UUID: Caso[] = [
  { nome: 'ausente', valor: AUSENTE, motivo: 'obrigatorio' },
  { nome: 'null', valor: null, motivo: 'obrigatorio' },
  { nome: 'tipo errado (número)', valor: 12345, motivo: 'tipo_invalido' },
  { nome: 'tipo errado (objeto)', valor: { id: UUID_A }, motivo: 'tipo_invalido' },
  { nome: 'vazio', valor: '', motivo: 'vazio' },
  { nome: 'formato errado', valor: 'nao-e-uuid', motivo: 'formato_invalido' },
];

function com(base: Record<string, unknown>, chave: string, valor: unknown): Record<string, unknown> {
  const copia = { ...base };
  if (valor === AUSENTE) delete copia[chave];
  else copia[chave] = valor;
  return copia;
}

// =============================================================================
// tarefas-api
// =============================================================================
const LISTAR = { acao: 'listar', responsavel_id: UUID_A, desde_seq: 0 };
const ATUALIZAR = { acao: 'atualizar', tarefa_id: UUID_A, versao: 3, autor_id: UUID_B, patch: { status: 'doing' } };

Deno.test('tarefas-api válido: listar e atualizar passam, com resposta de forma fixa', async () => {
  const l = api();
  const rl = await postar(l.handler, LISTAR);
  assertEquals(rl.status, 200);
  assert(RespostaListarSchema.safeParse(rl.corpo).success, rl.texto);
  assertEquals(l.chamadas, [`listar:${UUID_A}:0`]);

  const a = api();
  const ra = await postar(a.handler, ATUALIZAR);
  assertEquals(ra.status, 200);
  assert(RespostaAtualizarSchema.safeParse(ra.corpo).success, ra.texto);
  assertEquals(ra.corpo.versao, 4);
});

Deno.test('tarefas-api válido: desde_seq ausente, negativo ou texto vira 0 (como sempre foi)', async () => {
  for (const desde of [AUSENTE, -1, 'abc', null]) {
    const l = api();
    const r = await postar(l.handler, com(LISTAR, 'desde_seq', desde));
    assertEquals(r.status, 200, String(desde));
    assertEquals(l.chamadas, [`listar:${UUID_A}:0`]);
  }
});

Deno.test('tarefas-api válido: chave fora do contrato é descartada, não recusada', async () => {
  const l = api();
  const r = await postar(l.handler, { ...LISTAR, extra: 'x' });
  assertEquals(r.status, 200);
  assertEquals(PedidoApiSchema.parse({ ...LISTAR, extra: 'x' }), { acao: 'listar', responsavel_id: UUID_A, desde_seq: 0 });
});

Deno.test('tarefas-api: acao ausente, null, tipo errado, vazia ou desconhecida → 422 acao_desconhecida', async () => {
  const casos: Caso[] = [
    { nome: 'ausente', valor: AUSENTE, motivo: 'obrigatorio' },
    { nome: 'null', valor: null, motivo: 'obrigatorio' },
    { nome: 'tipo errado', valor: 1, motivo: 'tipo_invalido' },
    { nome: 'vazia', valor: '', motivo: 'vazio' },
    { nome: 'desconhecida', valor: 'apagar', motivo: 'valor_invalido' },
  ];
  for (const c of casos) {
    const a = api();
    const r = await postar(a.handler, com(LISTAR, 'acao', c.valor));
    conferirRecusa(r, { codigo: 'acao_desconhecida', campo: 'acao', motivo: c.motivo }, `acao ${c.nome}`);
    assertEquals(a.chamadas, []);
  }
});

Deno.test('tarefas-api listar: responsavel_id ausente/null/tipo/vazio/formato → 422 responsavel_id_invalido', async () => {
  for (const c of CASOS_UUID) {
    const a = api();
    const r = await postar(a.handler, com(LISTAR, 'responsavel_id', c.valor));
    conferirRecusa(r, { codigo: 'responsavel_id_invalido', campo: 'responsavel_id', motivo: c.motivo }, `responsavel_id ${c.nome}`);
    assertEquals(a.chamadas, []);
  }
});

Deno.test('tarefas-api atualizar: tarefa_id e autor_id ausente/null/tipo/vazio/formato → 422 com o campo', async () => {
  for (const [chave, codigo] of [['tarefa_id', 'tarefa_id_invalido'], ['autor_id', 'autor_id_invalido']]) {
    for (const c of CASOS_UUID) {
      const a = api();
      const r = await postar(a.handler, com(ATUALIZAR, chave, c.valor));
      conferirRecusa(r, { codigo, campo: chave, motivo: c.motivo }, `${chave} ${c.nome}`);
      assertEquals(a.chamadas, []);
    }
  }
});

Deno.test('tarefas-api atualizar: versao ausente/null/texto/fracionária/objeto → 422 versao_invalida', async () => {
  const casos: Caso[] = [
    { nome: 'ausente', valor: AUSENTE, motivo: 'obrigatorio' },
    { nome: 'null', valor: null, motivo: 'obrigatorio' },
    { nome: 'texto', valor: '3', motivo: 'tipo_invalido' },
    { nome: 'texto vazio', valor: '', motivo: 'tipo_invalido' },
    { nome: 'fracionária', valor: 1.5, motivo: 'tipo_invalido' },
    { nome: 'objeto', valor: { n: 3 }, motivo: 'tipo_invalido' },
  ];
  for (const c of casos) {
    const a = api();
    const r = await postar(a.handler, com(ATUALIZAR, 'versao', c.valor));
    conferirRecusa(r, { codigo: 'versao_invalida', campo: 'versao', motivo: c.motivo }, `versao ${c.nome}`);
    assertEquals(a.chamadas, []);
  }
});

Deno.test('tarefas-api atualizar: patch ausente/null/lista/texto → 422 patch_invalido', async () => {
  const casos: Caso[] = [
    { nome: 'ausente', valor: AUSENTE, motivo: 'obrigatorio' },
    { nome: 'null', valor: null, motivo: 'obrigatorio' },
    { nome: 'lista', valor: [{ status: 'done' }], motivo: 'tipo_invalido' },
    { nome: 'texto', valor: 'status=done', motivo: 'tipo_invalido' },
    { nome: 'texto vazio', valor: '', motivo: 'tipo_invalido' },
  ];
  for (const c of casos) {
    const a = api();
    const r = await postar(a.handler, com(ATUALIZAR, 'patch', c.valor));
    conferirRecusa(r, { codigo: 'patch_invalido', campo: 'patch', motivo: c.motivo }, `patch ${c.nome}`);
    assertEquals(a.chamadas, []);
  }
});

Deno.test('tarefas-api: vários campos errados → código do primeiro na ordem de sempre, todos em campos', async () => {
  const a = api();
  const r = await postar(a.handler, { acao: 'atualizar', tarefa_id: '', autor_id: 5, versao: 'x' });
  conferirRecusa(r, { codigo: 'tarefa_id_invalido' }, 'vários');
  assertEquals(
    r.corpo.campos.map((c: { campo: string; motivo: string }) => [c.campo, c.motivo]).sort(),
    [['autor_id', 'tipo_invalido'], ['patch', 'obrigatorio'], ['tarefa_id', 'vazio'], ['versao', 'tipo_invalido']],
  );
});

Deno.test('tarefas-api: recusa de regra do banco é 422 no formato único, com ok/campo/versao do banco ao lado', async () => {
  const esperados: Array<[NonNullable<ResultadoAtualizacao['erro']>, string | null, MotivoDoCampo | null]> = [
    ['campo_nao_permitido', 'patch.responsavel_id', 'nao_previsto'],
    ['campo_travado', 'patch.responsavel_id', 'regra_de_negocio'],
    ['conclusao_por_evento', 'patch.status', 'regra_de_negocio'],
    ['checklist_obrigatorio', 'patch.status', 'regra_de_negocio'],
    ['coluna_cheia', null, null],
    ['limite_por_pessoa', null, null],
    ['coluna_incoerente', null, null],
    ['motivo_cancelamento_obrigatorio', 'patch.motivo_cancelamento', 'obrigatorio'],
    ['motivo_cancelamento_invalido', 'patch.motivo_cancelamento', 'valor_invalido'],
    ['resultado_obrigatorio', 'patch.resultado', 'obrigatorio'],
  ];
  for (const [erro, caminho, motivo] of esperados) {
    const a = api(() => ({ ok: false, erro, campo: 'responsavel_id' }));
    const r = await postar(a.handler, ATUALIZAR);
    conferirRecusa(r, { codigo: erro, ...(caminho ? { campo: caminho, motivo: motivo! } : {}) }, erro);
    assertEquals(r.corpo.ok, false);
    assertEquals(r.corpo.campo, 'responsavel_id');
    if (!caminho) assertEquals(r.corpo.campos, [], erro);
  }
});

Deno.test('tarefas-api: 404 e 409 não são validação e seguem como sempre', async () => {
  const nf = await postar(api(() => ({ ok: false, erro: 'nao_encontrada' })).handler, ATUALIZAR);
  assertEquals(nf.status, 404);
  assertEquals(nf.corpo, { ok: false, erro: 'nao_encontrada' });
  const velha = await postar(api(() => ({ ok: false, erro: 'versao_desatualizada', versao: 7 })).handler, ATUALIZAR);
  assertEquals(velha.status, 409);
  assertEquals(velha.corpo, { ok: false, erro: 'versao_desatualizada', versao: 7 });
});

// =============================================================================
// Envelope: tarefas-inbox e eventos-inbox
// =============================================================================
const ENVELOPE = {
  evento_id: EV, tipo: 'pagamento.solicitado', versao: 1, origem: 'supply',
  ocorrido_em: '2026-12-11T12:00:00Z', ids: { supply_pedido_compra_id: UUID_A }, dados: { valor: 10 },
};

const CASOS_ENVELOPE: Array<{ chave: string; codigo: string; casos: Array<Caso & { campo?: string }> }> = [
  { chave: 'evento_id', codigo: 'evento_id_invalido', casos: CASOS_UUID },
  {
    chave: 'tipo', codigo: 'tipo_invalido', casos: [
      { nome: 'ausente', valor: AUSENTE, motivo: 'obrigatorio' },
      { nome: 'null', valor: null, motivo: 'obrigatorio' },
      { nome: 'tipo errado', valor: 42, motivo: 'tipo_invalido' },
      { nome: 'vazio', valor: '', motivo: 'vazio' },
      { nome: 'sem ponto', valor: 'pagamento', motivo: 'formato_invalido' },
      { nome: 'maiúscula', valor: 'Pagamento.Solicitado', motivo: 'formato_invalido' },
    ],
  },
  {
    chave: 'dados', codigo: 'dados_invalidos', casos: [
      { nome: 'lista', valor: [1, 2], motivo: 'tipo_invalido' },
      { nome: 'texto', valor: 'valor=10', motivo: 'tipo_invalido' },
      { nome: 'texto vazio', valor: '', motivo: 'tipo_invalido' },
      { nome: 'número', valor: 10, motivo: 'tipo_invalido' },
    ],
  },
  {
    chave: 'ids', codigo: 'ids_invalidos', casos: [
      { nome: 'lista', valor: [UUID_A], motivo: 'tipo_invalido' },
      { nome: 'texto', valor: UUID_A, motivo: 'tipo_invalido' },
      { nome: 'id sem _id', valor: { pedido: UUID_A }, motivo: 'formato_invalido', campo: 'ids.pedido' },
      { nome: 'id numérico', valor: { supply_pedido_compra_id: 7 }, motivo: 'tipo_invalido', campo: 'ids.supply_pedido_compra_id' },
    ],
  },
  {
    chave: 'ocorrido_em', codigo: 'ocorrido_em_invalido', casos: [
      { nome: 'texto que não é data', valor: 'ontem', motivo: 'formato_invalido' },
      { nome: 'vazio', valor: '', motivo: 'formato_invalido' },
      { nome: 'número', valor: 1765454400, motivo: 'tipo_invalido' },
    ],
  },
];

Deno.test('envelope válido: as duas inboxes aceitam, com resposta de forma fixa', async () => {
  const t = tarefasInbox();
  const rt = await postar(t.handler, ENVELOPE);
  assertEquals(rt.status, 200, rt.texto);
  assert(RespostaTarefasInboxSchema.safeParse(rt.corpo).success, rt.texto);
  assertEquals(t.chamadas, ['evento:pagamento.solicitado']);

  const e = eventosInbox();
  const re = await postar(e.handler, ENVELOPE);
  assertEquals(re.status, 200, re.texto);
  assert(RespostaEventosInboxSchema.safeParse(re.corpo).success, re.texto);
  assertEquals(e.recebidos.length, 1);
});

Deno.test('envelope válido: dados/ids/ocorrido_em ausentes ou null seguem aceitos (normalizados, como sempre)', async () => {
  for (const chave of ['dados', 'ids', 'ocorrido_em', 'versao', 'origem']) {
    for (const valor of [AUSENTE, null]) {
      const r = await postar(eventosInbox().handler, com(ENVELOPE, chave, valor));
      assertEquals(r.status, 200, `${chave}=${String(valor)} ${r.texto}`);
    }
  }
  assertEquals(EnvelopeSchema.parse({ evento_id: EV, tipo: 'a.b' }), {
    evento_id: EV, tipo: 'a.b', dados: {}, ids: {}, ocorrido_em: null, versao: 1, origem: null,
  });
});

for (const grupo of CASOS_ENVELOPE) {
  Deno.test(`envelope ${grupo.chave}: cada caso inválido → 422 ${grupo.codigo}, IGUAL nas duas inboxes, sem tocar o banco`, async () => {
    for (const c of grupo.casos) {
      const corpo = com(ENVELOPE, grupo.chave, c.valor);
      const t = tarefasInbox();
      const e = eventosInbox();
      const rt = await postar(t.handler, corpo);
      const re = await postar(e.handler, corpo);
      const esperado = { codigo: grupo.codigo, campo: c.campo ?? grupo.chave, motivo: c.motivo };
      conferirRecusa(rt, esperado, `tarefas-inbox ${grupo.chave} ${c.nome}`);
      conferirRecusa(re, esperado, `eventos-inbox ${grupo.chave} ${c.nome}`);
      assertEquals(rt.texto, re.texto, `${grupo.chave} ${c.nome}: as duas inboxes responderam diferente`);
      assertEquals(t.chamadas, []);
      assertEquals(e.recebidos, []);
    }
  });
}

Deno.test('envelope: corpo que não é objeto JSON segue 400 json_invalido (sintaxe, não validação) nas três edges POST', async () => {
  for (const corpo of ['{"evento_id":', '[1,2]', '"texto"', 'null']) {
    for (const h of [tarefasInbox().handler, eventosInbox().handler, api().handler]) {
      const r = await postar(h, corpo);
      assertEquals(r.status, 400, `${corpo} ${r.texto}`);
      assertEquals(r.corpo, { erro: 'json_invalido' });
    }
  }
});

Deno.test('a recusa não ecoa o valor recebido (pode ser dado pessoal)', async () => {
  const pessoal = 'fulano.da.silva@cliente.com.br';
  const respostas = [
    await postar(api().handler, com(LISTAR, 'responsavel_id', pessoal)),
    await postar(tarefasInbox().handler, com(ENVELOPE, 'evento_id', pessoal)),
    await postar(eventosInbox().handler, com(ENVELOPE, 'tipo', pessoal)),
    await postar(eventosInbox('exigir').handler, {
      ...ENVELOPE, tipo: 'pedido.criado', ids: { champions_pedido_id: UUID_A }, dados: { numero: 5, solicitante_email: 7 },
    }),
  ];
  for (const r of respostas) {
    assertEquals(r.status, 422, r.texto);
    assert(!r.texto.includes(pessoal), r.texto);
    for (const c of r.corpo.campos) assert(MOTIVOS_DE_CAMPO.includes(c.motivo), c.motivo);
  }
});

// =============================================================================
// Contrato do tipo (modo exigir) nas duas inboxes
// =============================================================================
const PEDIDO_OK = {
  evento_id: EV, tipo: 'pedido.criado', versao: 1, origem: 'promo_champions', ocorrido_em: '2026-12-11T12:00:00Z',
  ids: { champions_pedido_id: UUID_A, champions_item_id: UUID_B, singu_empresa_id: UUID_A },
  dados: { numero: 'PED-1', valor_total: 10, prazo_dias: 7, item: { gifts_produto_id: UUID_B, quantidade: 1 } },
};

const inboxesEmExigir = () => [
  { nome: 'tarefas-inbox', ...tarefasInbox('exigir'), tocou: (x: { chamadas?: string[] }) => x.chamadas!.length },
  { nome: 'eventos-inbox', ...eventosInbox('exigir'), tocou: (x: { recebidos?: unknown[] }) => x.recebidos!.length },
];

Deno.test('contrato exigir: payload no contrato passa nas duas inboxes', async () => {
  for (const ib of inboxesEmExigir()) {
    const r = await postar(ib.handler, PEDIDO_OK);
    assertEquals(r.status, 200, `${ib.nome} ${r.texto}`);
  }
});

Deno.test('contrato exigir: ausente, null, tipo errado e vazio em dados → 422 contrato_invalido com o campo, nas duas inboxes', async () => {
  const casos: Array<{ nome: string; dados: Record<string, unknown>; campo: string; motivo: MotivoDoCampo }> = [
    { nome: 'valor_total ausente', dados: { ...PEDIDO_OK.dados, valor_total: undefined }, campo: 'dados.valor_total', motivo: 'obrigatorio' },
    { nome: 'valor_total null', dados: { ...PEDIDO_OK.dados, valor_total: null }, campo: 'dados.valor_total', motivo: 'obrigatorio' },
    { nome: 'valor_total texto', dados: { ...PEDIDO_OK.dados, valor_total: '10' }, campo: 'dados.valor_total', motivo: 'tipo_invalido' },
    { nome: 'prazo_dias fracionário', dados: { ...PEDIDO_OK.dados, prazo_dias: 7.5 }, campo: 'dados.prazo_dias', motivo: 'tipo_invalido' },
    { nome: 'numero vazio', dados: { ...PEDIDO_OK.dados, numero: '' }, campo: 'dados.numero', motivo: 'vazio' },
    { nome: 'item sem produto', dados: { ...PEDIDO_OK.dados, item: { quantidade: 1 } }, campo: 'dados.item.gifts_produto_id', motivo: 'obrigatorio' },
  ];
  for (const c of casos) {
    for (const ib of inboxesEmExigir()) {
      const r = await postar(ib.handler, { ...PEDIDO_OK, dados: c.dados });
      conferirRecusa(r, { codigo: 'contrato_invalido', campo: c.campo, motivo: c.motivo }, `${ib.nome} ${c.nome}`);
      assertEquals(r.corpo.tipo, 'pedido.criado');
      assertEquals(r.corpo.versao, 1);
      assert(Array.isArray(r.corpo.detalhes) && r.corpo.detalhes.length === r.corpo.campos.length, r.texto);
      assertEquals(ib.tocou(ib as never), 0, `${ib.nome} ${c.nome}: tocou o banco`);
    }
  }
});

Deno.test('contrato exigir: id obrigatório ausente e id fora do contrato → 422 com ids.<nome>', async () => {
  const { singu_empresa_id: _fora, ...semEmpresa } = PEDIDO_OK.ids;
  for (const ib of inboxesEmExigir()) {
    const r1 = await postar(ib.handler, { ...PEDIDO_OK, ids: semEmpresa });
    conferirRecusa(r1, { codigo: 'contrato_invalido', campo: 'ids.singu_empresa_id', motivo: 'obrigatorio' }, ib.nome);
  }
  for (const ib of inboxesEmExigir()) {
    const r2 = await postar(ib.handler, { ...PEDIDO_OK, ids: { ...PEDIDO_OK.ids, gifts_qualquer_id: UUID_B } });
    conferirRecusa(r2, { codigo: 'contrato_invalido', campo: 'ids.gifts_qualquer_id', motivo: 'nao_previsto' }, ib.nome);
  }
});

Deno.test('contrato exigir: tipo sem contrato → 422 campo tipo; versão sem contrato → 422 campo versao', async () => {
  for (const ib of inboxesEmExigir()) {
    const r = await postar(ib.handler, { ...PEDIDO_OK, tipo: 'pedido.inventado' });
    conferirRecusa(r, { codigo: 'contrato_nao_registrado', campo: 'tipo', motivo: 'valor_invalido' }, ib.nome);
    assertEquals([r.corpo.tipo, r.corpo.versao], ['pedido.inventado', 1]);
  }
  for (const ib of inboxesEmExigir()) {
    const r = await postar(ib.handler, { ...PEDIDO_OK, versao: 9 });
    conferirRecusa(r, { codigo: 'contrato_nao_registrado', campo: 'versao', motivo: 'valor_invalido' }, ib.nome);
  }
});

Deno.test('contrato avisar e off: o defeito não recusa (só avisar registra), nas duas inboxes', async () => {
  const ruim = { ...PEDIDO_OK, dados: { numero: 'PED-1' } };
  const t = tarefasInbox('avisar');
  assertEquals((await postar(t.handler, ruim)).status, 200);
  assert(t.avisos.some((a) => a.startsWith('tarefas-inbox: contrato_invalido')), t.avisos.join(' | '));
  const e = eventosInbox('avisar');
  assertEquals((await postar(e.handler, ruim)).status, 200);
  assert(e.avisos.some((a) => a.startsWith('eventos-inbox: contrato_invalido')), e.avisos.join(' | '));
  const off = tarefasInbox('off');
  assertEquals((await postar(off.handler, ruim)).status, 200);
  assertEquals(off.avisos, []);
});

Deno.test('tarefas-inbox exigir: apelido de id (pedido_id) é conferido como universal, e as regras recebem como veio', async () => {
  const { banco } = bancoFalso();
  let dados: Record<string, unknown> = {};
  const handler = criarHandlerInbox({
    segredos: [SEGREDO], modoContrato: 'exigir', logErro: () => {},
    banco: { ...banco, processarEvento: (e) => { dados = e.dados; return banco.processarEvento(e); } },
  });
  const { champions_pedido_id, ...resto } = PEDIDO_OK.ids;
  const r = await postar(handler, { ...PEDIDO_OK, ids: { ...resto, pedido_id: champions_pedido_id } });
  assertEquals(r.status, 200, r.texto);
  assertEquals(dados.pedido_id, champions_pedido_id);
});

// =============================================================================
// Envelope v2 (eventos-inbox): cada falta no formato único
// =============================================================================
Deno.test('envelope v2: correlação, versão, ocorrido_em e ids ausentes ou errados → 422 com o campo', async () => {
  const V2 = { ...ENVELOPE, correlacao_id: COR };
  const casos: Array<{ nome: string; corpo: Record<string, unknown>; codigo: string; campo: string; motivo: MotivoDoCampo }> = [
    { nome: 'sem correlação', corpo: com(V2, 'correlacao_id', AUSENTE), codigo: 'correlacao_ausente', campo: 'correlacao_id', motivo: 'obrigatorio' },
    { nome: 'correlação vazia', corpo: com(V2, 'correlacao_id', '   '), codigo: 'correlacao_ausente', campo: 'correlacao_id', motivo: 'obrigatorio' },
    { nome: 'correlação não uuid', corpo: com(V2, 'correlacao_id', 'abc'), codigo: 'correlacao_ausente', campo: 'correlacao_id', motivo: 'formato_invalido' },
    { nome: 'sem versão', corpo: com(V2, 'versao', AUSENTE), codigo: 'contrato_versao_ausente', campo: 'versao', motivo: 'obrigatorio' },
    { nome: 'versão texto', corpo: com(V2, 'versao', '1'), codigo: 'contrato_versao_ausente', campo: 'versao', motivo: 'tipo_invalido' },
    { nome: 'sem ocorrido_em', corpo: com(V2, 'ocorrido_em', AUSENTE), codigo: 'ocorrido_em_ausente', campo: 'ocorrido_em', motivo: 'obrigatorio' },
    { nome: 'ids vazios', corpo: com(V2, 'ids', {}), codigo: 'ids_ausentes', campo: 'ids', motivo: 'vazio' },
  ];
  for (const c of casos) {
    const e = eventosInbox('off', 'v2');
    const r = await postar(e.handler, c.corpo);
    conferirRecusa(r, { codigo: c.codigo, campo: c.campo, motivo: c.motivo }, c.nome);
    assertEquals(e.recebidos, []);
  }
  const ok = eventosInbox('off', 'v2');
  assertEquals((await postar(ok.handler, V2)).status, 200);
});

// =============================================================================
// eventos-despachante: entrada é só o x-cron-secret; saída tem de caber no recebedor
// =============================================================================
function filaCom(envelopes: Envelope[]) {
  const finais: Array<{ ok: boolean; erro: string | null }> = [];
  const fila: FilaDeSaida = {
    reservarLote: () => Promise.resolve(envelopes.map((envelope): EntregaReservada => ({
      evento_id: envelope.evento_id, destino: 'destino', tentativas: 1, url: 'http://destino/eventos-inbox',
      segredo_env: 'PROMO_EVENTOS_SEGREDO_DESTINO', envelope,
    }))),
    finalizar: (_id, _d, ok, erro) => {
      finais.push({ ok, erro });
      return Promise.resolve(ok ? 'entregue' : 'erro');
    },
  };
  return { fila, finais };
}

Deno.test('despachante: método e segredo errados seguem 405/401/500 no formato {erro}', async () => {
  const { fila } = filaCom([]);
  const h = criarHandlerDespachante({ segredoCron: 'cron', fila, segredoDe: () => SEGREDO });
  const casos: Array<[Request, number, string]> = [
    [new Request('http://local/d', { method: 'GET' }), 405, 'metodo_nao_permitido'],
    [new Request('http://local/d', { method: 'POST' }), 401, 'nao_autorizado'],
    [new Request('http://local/d', { method: 'POST', headers: { 'x-cron-secret': '' } }), 401, 'nao_autorizado'],
    [new Request('http://local/d', { method: 'POST', headers: { 'x-cron-secret': 'outro' } }), 401, 'nao_autorizado'],
  ];
  for (const [req, status, erro] of casos) {
    const res = await h(req);
    assertEquals(res.status, status);
    const corpo = await res.json();
    assert(RespostaErroSimplesSchema.safeParse(corpo).success, JSON.stringify(corpo));
    assertEquals(corpo.erro, erro);
  }
  const semSegredo = await criarHandlerDespachante({ segredoCron: undefined, fila, segredoDe: () => SEGREDO })(
    new Request('http://local/d', { method: 'POST', headers: { 'x-cron-secret': 'cron' } }),
  );
  assertEquals([semSegredo.status, await semSegredo.json()], [500, { erro: 'sem_segredo' }]);
});

Deno.test('despachante → recebedor: o envelope que sai assinado cabe no EnvelopeSchema e no contrato do destino', async () => {
  const e = eventosInbox('exigir', 'v2');
  const enviados: Array<{ corpo: unknown; contrato: string | null }> = [];
  const fetchParaORecebedor: typeof fetch = async (url, init) => {
    const req = new Request(url as string, init);
    enviados.push({ corpo: JSON.parse(await req.clone().text()), contrato: req.headers.get('x-evento-contrato') });
    return e.handler(req);
  };
  const envelope = EnvelopeSchema.parse({ ...PEDIDO_OK, correlacao_id: COR }) as Envelope;
  const { fila, finais } = filaCom([envelope]);
  const h = criarHandlerDespachante({ segredoCron: 'cron', fila, segredoDe: () => SEGREDO, fetch: fetchParaORecebedor });
  const res = await h(new Request('http://local/d', { method: 'POST', headers: { 'x-cron-secret': 'cron' } }));
  const corpo = await res.json();
  assertEquals(res.status, 200);
  assert(RespostaDespachanteSchema.safeParse(corpo).success, JSON.stringify(corpo));
  assertEquals([corpo.entregues, corpo.falhas], [1, 0]);
  assertEquals(finais, [{ ok: true, erro: null }]);
  assert(EnvelopeSchema.safeParse(enviados[0].corpo).success);
  assertEquals(enviados[0].contrato, 'pedido.criado@1');
  assertEquals(e.recebidos.length, 1);
});

Deno.test('despachante: recusa 422 do destino vai inteira (formato único) para ultimo_erro e o evento volta para a fila', async () => {
  const e = eventosInbox('exigir');
  const envelope = EnvelopeSchema.parse({ ...PEDIDO_OK, dados: { numero: 'PED-1' } }) as Envelope;
  const { fila, finais } = filaCom([envelope]);
  const h = criarHandlerDespachante({
    segredoCron: 'cron', fila, segredoDe: () => SEGREDO, fetch: (u, i) => e.handler(new Request(u as string, i)),
  });
  const corpo = await (await h(new Request('http://local/d', { method: 'POST', headers: { 'x-cron-secret': 'cron' } }))).json();
  assertEquals([corpo.entregues, corpo.falhas], [0, 1]);
  assertEquals(finais[0].ok, false);
  const erro = finais[0].erro!;
  assert(erro.startsWith('http_422:'), erro);
  const recusa = JSON.parse(erro.slice('http_422:'.length));
  assert(ErroDeValidacaoSchema.safeParse(recusa).success, erro);
  assertEquals(recusa.campos.map((c: { campo: string }) => c.campo).sort(), ['dados.item', 'dados.prazo_dias', 'dados.valor_total']);
});

// =============================================================================
// Todos os contratos registrados: válido mínimo + ausente / tipo errado / vazio
// =============================================================================
type Esquema = Record<string, unknown>;

function tiposDo(e: Esquema): string[] {
  return e.type === undefined ? [] : ([] as string[]).concat(e.type as string | string[]);
}

/** O menor valor que cumpre o esquema (só os obrigatórios). */
function amostra(e: Esquema): unknown {
  if (Array.isArray(e.enum)) return e.enum[0];
  const tipo = tiposDo(e).find((t) => t !== 'null') ?? 'null';
  switch (tipo) {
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
      return Math.max(1, Number(e.minimum ?? 1));
    case 'number':
      return Math.max(1, Number(e.minimum ?? 1));
    case 'boolean':
      return true;
    default:
      return null;
  }
}

/** Um valor de tipo que o esquema NÃO aceita. */
function tipoErrado(e: Esquema): unknown {
  const aceitos = tiposDo(e);
  const candidatos: Array<[string, unknown]> = [['string', 'texto'], ['integer', 7], ['boolean', true], ['object', { a: 1 }], ['array', [1]]];
  const combina = (t: string, achado: string) => t === achado || (t === 'number' && achado === 'integer');
  return candidatos.find(([achado]) => !aceitos.some((t) => combina(t, achado)))?.[1];
}

/** Caminhos de todo campo obrigatório (profundo), com o esquema de cada um. */
function obrigatorios(e: Esquema, base: string[] = []): Array<{ caminho: string[]; esquema: Esquema }> {
  const props = (e.properties ?? {}) as Record<string, Esquema>;
  return ((e.required ?? []) as string[]).flatMap((n) => [
    { caminho: [...base, n], esquema: props[n] },
    ...(tiposDo(props[n]).includes('object') ? obrigatorios(props[n], [...base, n]) : []),
  ]);
}

function alterar(raiz: Record<string, unknown>, caminho: string[], valor: unknown): Record<string, unknown> {
  const copia = structuredClone(raiz);
  let alvo = copia as Record<string, unknown>;
  for (const passo of caminho.slice(0, -1)) alvo = alvo[passo] as Record<string, unknown>;
  if (valor === AUSENTE) delete alvo[caminho.at(-1)!];
  else alvo[caminho.at(-1)!] = valor;
  return copia;
}

Deno.test(`todos os ${REGISTRO.eventos.length} contratos registrados: amostra mínima válida passa pela edge em exigir`, async () => {
  assert(REGISTRO.eventos.length >= 60, 'registro encolheu?');
  for (const ev of REGISTRO.eventos) {
    const esquema = ESQUEMAS[`${ev.tipo}@${ev.versao}`] as Esquema;
    const payload = amostra(esquema) as { ids: Record<string, string>; dados: Record<string, unknown> };
    const direto = validarContrato(ev.tipo, ev.versao, payload);
    assert(direto.ok, `${ev.tipo}@${ev.versao}: amostra recusada: ${direto.erros.join(' | ')}`);
    const e = eventosInbox('exigir');
    const r = await postar(e.handler, { evento_id: EV, tipo: ev.tipo, versao: ev.versao, ids: payload.ids, dados: payload.dados });
    assertEquals(r.status, 200, `${ev.tipo}@${ev.versao}: ${r.texto}`);
  }
});

Deno.test('todos os contratos registrados: cada obrigatório ausente, null, de tipo errado ou vazio → 422 com o campo exato', async () => {
  let conferidos = 0;
  for (const ev of REGISTRO.eventos) {
    const esquema = ESQUEMAS[`${ev.tipo}@${ev.versao}`] as Esquema;
    const valido = amostra(esquema) as Record<string, unknown>;
    // ids e dados são do envelope (Zod): o que se testa aqui é o que vai dentro deles.
    for (const { caminho, esquema: sub } of obrigatorios(esquema).filter((o) => o.caminho.length > 1)) {
      const campo = caminho.join('.');
      const casos: Array<{ nome: string; valor: unknown; motivo: MotivoDoCampo }> = [
        { nome: 'ausente', valor: AUSENTE, motivo: 'obrigatorio' },
        { nome: 'null', valor: null, motivo: 'obrigatorio' },
      ];
      const errado = tipoErrado(sub);
      // ids só carregam texto (Zod do envelope): tipo errado em ids é 422 do envelope, coberto acima.
      if (errado !== undefined && caminho[0] !== 'ids') casos.push({ nome: 'tipo errado', valor: errado, motivo: 'tipo_invalido' });
      if (tiposDo(sub).includes('string') && Number(sub.minLength ?? 0) >= 1) casos.push({ nome: 'vazio', valor: '', motivo: 'vazio' });
      for (const c of casos) {
        const payload = alterar(valido, caminho, c.valor) as { ids: Record<string, string>; dados: Record<string, unknown> };
        const e = eventosInbox('exigir');
        const r = await postar(e.handler, { evento_id: EV, tipo: ev.tipo, versao: ev.versao, ids: payload.ids, dados: payload.dados });
        // null num id para no envelope (ids só carregam texto): mesmo campo e motivo, código do envelope.
        const codigo = caminho[0] === 'ids' && c.valor === null ? 'ids_invalidos' : 'contrato_invalido';
        conferirRecusa(r, { codigo, campo, motivo: c.motivo }, `${ev.tipo}@${ev.versao} ${campo} ${c.nome}`);
        assertEquals(e.recebidos, []);
        conferidos++;
      }
    }
  }
  assert(conferidos > 300, `só ${conferidos} casos: o gerador parou de achar obrigatórios?`);
});
