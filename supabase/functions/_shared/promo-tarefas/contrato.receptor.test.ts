/**
 * O portao de contrato dentro do recebedor do kit (E013), com requisicao
 * assinada de verdade e caixa de entrada de mentira — sem banco e sem docker:
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/contrato.receptor.test.ts
 */
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { cabecalhosAssinados } from './assinatura.ts';
import { criarHandlerRecebedor, lerModoContrato, type CaixaDeEntrada, type ModoContrato } from './eventos.ts';
import { REGISTRO, type Registro } from './contratos.gerado.ts';

const SEGREDO = 'segredo-de-teste-sem-valor-em-producao';
const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
const EV = '33333333-3333-4333-8333-333333333333';

function caixaFalsa() {
  const recebidos: string[] = [];
  const caixa: CaixaDeEntrada = {
    receber(e) {
      recebidos.push(e.tipo);
      return Promise.resolve(true);
    },
  };
  return { caixa, recebidos };
}

/** Registro sem versão de saída: aqui se testa o defeito, não o aviso de `pedido.criado@1` (0.23.0). */
const EM_DIA: Registro = { ...REGISTRO, eventos: REGISTRO.eventos.map(({ descontinuado: _sai, ...e }) => e) };

async function postar(modo: ModoContrato, corpo: unknown) {
  const { caixa, recebidos } = caixaFalsa();
  const avisos: string[] = [];
  const handler = criarHandlerRecebedor({
    segredos: [SEGREDO],
    caixa,
    modoContrato: modo,
    registro: EM_DIA,
    logErro: (...a) => avisos.push(a.map(String).join(' ')),
  });
  const texto = JSON.stringify(corpo);
  const res = await handler(new Request('http://local/eventos-inbox', {
    method: 'POST',
    headers: await cabecalhosAssinados(SEGREDO, texto),
    body: texto,
  }));
  return { status: res.status, corpo: await res.json(), recebidos, avisos };
}

const PEDIDO_OK = {
  evento_id: EV, tipo: 'pedido.criado', versao: 1, origem: 'promo_champions',
  ocorrido_em: '2026-12-11T12:00:00Z',
  ids: { champions_pedido_id: UUID_A, champions_item_id: UUID_B, singu_empresa_id: UUID_A },
  dados: { numero: 'PED-1', valor_total: 10, prazo_dias: 7, item: { gifts_produto_id: UUID_B, quantidade: 1 } },
};
// O mesmo defeito real: o Champions manda o item sem valor nem prazo.
const PEDIDO_SEM_VALOR = { ...PEDIDO_OK, dados: { numero: 'PED-1', item: { gifts_produto_id: UUID_B, quantidade: 1 } } };

Deno.test('lerModoContrato: so aceita avisar e exigir; qualquer outra coisa e off', () => {
  assertEquals(lerModoContrato(undefined), 'off');
  assertEquals(lerModoContrato(''), 'off');
  assertEquals(lerModoContrato('sim'), 'off');
  assertEquals(lerModoContrato('avisar'), 'avisar');
  assertEquals(lerModoContrato('exigir'), 'exigir');
});

Deno.test('off: nada muda — corpo fora do contrato ainda entra (como antes da etapa)', async () => {
  const r = await postar('off', PEDIDO_SEM_VALOR);
  assertEquals(r.status, 200);
  assertEquals(r.recebidos, ['pedido.criado']);
  assertEquals(r.avisos, []);
});

Deno.test('avisar: entra, mas o defeito fica no log em vez de sumir', async () => {
  const r = await postar('avisar', PEDIDO_SEM_VALOR);
  assertEquals(r.status, 200);
  assertEquals(r.recebidos, ['pedido.criado']);
  assert(r.avisos.some((a) => a.includes('contrato_invalido') && a.includes('valor_total')), r.avisos.join(' | '));
});

Deno.test('exigir: 422 com o motivo, e a caixa de entrada nao e tocada', async () => {
  const r = await postar('exigir', PEDIDO_SEM_VALOR);
  assertEquals(r.status, 422);
  assertEquals((r.corpo as { erro: string }).erro, 'contrato_invalido');
  assertEquals(r.recebidos, []);
  assert(JSON.stringify(r.corpo).includes('valor_total'), JSON.stringify(r.corpo));
});

Deno.test('exigir: envelope certo passa e e gravado', async () => {
  const r = await postar('exigir', PEDIDO_OK);
  assertEquals(r.status, 200);
  assertEquals(r.recebidos, ['pedido.criado']);
});

Deno.test('exigir: tipo sem contrato registrado toma 422 (nao entra calado)', async () => {
  const r = await postar('exigir', { ...PEDIDO_OK, tipo: 'pedido.inventado' });
  assertEquals(r.status, 422);
  assertEquals((r.corpo as { erro: string }).erro, 'contrato_nao_registrado');
  assertEquals(r.recebidos, []);
});

Deno.test('avisar: tipo sem contrato entra, com aviso (nenhum produtor fica de fora)', async () => {
  const r = await postar('avisar', { ...PEDIDO_OK, tipo: 'tipo.que.ninguem.registrou', ids: {} });
  assertEquals(r.status, 200);
  assertEquals(r.recebidos, ['tipo.que.ninguem.registrou']);
  assert(r.avisos.some((a) => a.includes('contrato_nao_registrado')), r.avisos.join(' | '));
});

Deno.test('assinatura invalida continua sendo barrada antes do contrato', async () => {
  const { caixa, recebidos } = caixaFalsa();
  const handler = criarHandlerRecebedor({ segredos: [SEGREDO], caixa, modoContrato: 'exigir' });
  const texto = JSON.stringify(PEDIDO_OK);
  const res = await handler(new Request('http://local/eventos-inbox', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-timestamp': String(Math.floor(Date.now() / 1000)), 'x-webhook-signature': 'sha256=00' },
    body: texto,
  }));
  assertEquals(res.status, 401);
  assertEquals(recebidos, []);
  await res.body?.cancel();
});
