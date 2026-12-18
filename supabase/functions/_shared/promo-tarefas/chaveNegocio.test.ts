/**
 * Chave de negócio (E015): só o reenvio IDÊNTICO do mesmo fato repete a chave.
 * Ciclo, remessa e tentativa de pagamento sempre geram chave nova.
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/chaveNegocio.test.ts
 */
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { REGISTRO } from './contratos.gerado.ts';
import {
  chaveOs,
  chavePagamento,
  chavePedidoRemessa,
  chaveVenda,
  conferirChaveNegocio,
  conferirFormatoDeclarado,
  formatoDaChave,
  padraoDaChave,
  TIPOS_COM_CICLO,
} from './chaveNegocio.ts';

const OC = '4471';
const PEDIDO = '0f1a2b3c-4d5e-4f60-8a9b-0c1d2e3f4a5b';

// --- os formatos que o registro declara ---------------------------------------

Deno.test('todo formato declarado no registro é legível por este módulo', () => {
  const declarados = REGISTRO.eventos.filter((e) => e.chave_negocio);
  assert(declarados.length >= 5, `esperava >= 5 tipos com chave_negocio, achei ${declarados.length}`);
  for (const e of declarados) {
    assertEquals(conferirFormatoDeclarado(e.chave_negocio!), null, `${e.tipo}: ${e.chave_negocio}`);
    padraoDaChave(e.chave_negocio!);   // não levanta
  }
});

Deno.test('os 4 formatos do plano estão declarados nos tipos certos', () => {
  assertEquals(formatoDaChave('pedido.criado', 1), 'venda:{id}');
  assertEquals(formatoDaChave('os.fechada', 1), 'os:{id}:v{ciclo}');
  assertEquals(formatoDaChave('pedido.despachado', 1), 'pedido:{id}:remessa:{remessa_id}');
  assertEquals(formatoDaChave('pedido.entregue', 1), 'pedido:{id}:remessa:{remessa_id}');
  assertEquals(formatoDaChave('pagamento.efetuado', 1), 'compra:{oc}:parcela:{k}:pagamento:{pagamento_id}');
});

Deno.test('formato mal escrito é recusado, não compilado em silêncio', () => {
  assertEquals(conferirFormatoDeclarado('venda'), 'formato_sem_dois_campos');
  assertEquals(conferirFormatoDeclarado('venda:id'), 'formato_sem_placeholder');
  assertEquals(conferirFormatoDeclarado('venda:{Id}'), 'placeholder_invalido:{Id}');
  assertEquals(conferirFormatoDeclarado('venda:{id}:'), 'campo_vazio');
  assertEquals(conferirFormatoDeclarado('Venda:{id}'), 'literal_invalido:Venda');
  assertEquals(conferirFormatoDeclarado(' venda:{id}'), 'formato_vazio_ou_com_espaco');
  assertThrows(() => padraoDaChave('venda'), Error, 'formato_de_chave_invalido');
});

Deno.test('{ciclo} e {k} só aceitam número; {id} aceita uuid e código', () => {
  const os = padraoDaChave('os:{id}:v{ciclo}');
  assert(os.test('os:4471:v1'));
  assert(os.test(`os:${PEDIDO}:v12`));
  assert(!os.test('os:4471:vum'), 'ciclo com letra não devia passar');
  assert(!os.test('os:4471'), 'sem ciclo não devia passar');
  assert(!os.test('os:4471:v1:extra'), 'campo a mais não devia passar');
  const pag = padraoDaChave('compra:{oc}:parcela:{k}:pagamento:{pagamento_id}');
  assert(pag.test('compra:4471:parcela:1:pagamento:p1'));
  assert(!pag.test('compra:4471:parcela:primeira:pagamento:p1'));
});

// --- os três casos que não podem ser engolidos --------------------------------

Deno.test('reciclo da O.S.: v1 e v2 são chaves diferentes', () => {
  assertEquals(chaveOs('4471', 1), 'os:4471:v1');
  assert(chaveOs('4471', 1) !== chaveOs('4471', 2));
  assertEquals(conferirChaveNegocio('os.fechada', 1, chaveOs('4471', 2)), null);
  // o fechamento sem ciclo é o bug: a 2ª aprovação viraria o mesmo evento
  assertEquals(conferirChaveNegocio('os.fechada', 1, 'os:4471'), 'chave_fora_do_formato:os:{id}:v{ciclo}');
});

Deno.test('entrega parcial: uma chave por remessa', () => {
  const chaves = ['r1', 'r2', 'r3'].map((r) => chavePedidoRemessa(PEDIDO, r));
  assertEquals(new Set(chaves).size, 3);
  for (const c of chaves) assertEquals(conferirChaveNegocio('pedido.entregue', 1, c), null);
  assertEquals(
    conferirChaveNegocio('pedido.entregue', 1, `pedido:${PEDIDO}`),
    'chave_fora_do_formato:pedido:{id}:remessa:{remessa_id}',
  );
});

Deno.test('repagamento depois de estorno: pagamento_id novo é evento novo', () => {
  assertEquals(chavePagamento(OC, 1, 'p1'), 'compra:4471:parcela:1:pagamento:p1');
  assert(chavePagamento(OC, 1, 'p1') !== chavePagamento(OC, 1, 'p2'));
  assertEquals(conferirChaveNegocio('pagamento.efetuado', 1, chavePagamento(OC, 1, 'p2')), null);
  // a chave só por parcela é a que engole o repagamento
  assertEquals(
    conferirChaveNegocio('pagamento.efetuado', 1, 'compra:4471:parcela:1'),
    'chave_fora_do_formato:compra:{oc}:parcela:{k}:pagamento:{pagamento_id}',
  );
});

Deno.test('venda: reenvio do mesmo gatilho repete a chave', () => {
  assertEquals(chaveVenda('4471'), 'venda:4471');
  assertEquals(chaveVenda('4471'), chaveVenda('4471'));
  assertEquals(conferirChaveNegocio('pedido.criado', 1, chaveVenda('4471')), null);
});

Deno.test('tarefa: cada versao do dono e um fato; o atraso e um por dia', () => {
  const ID = PEDIDO;
  for (const tipo of ['tarefa.concluida', 'tarefa.cancelada']) {
    assertEquals(formatoDaChave(tipo, 2), 'tarefa:{id}:v{versao}');
    assertEquals(conferirChaveNegocio(tipo, 2, `tarefa:${ID}:v7`), null);
    // sem a versao, concluir de novo depois de reabrir seria engolido
    assertEquals(conferirChaveNegocio(tipo, 2, `tarefa:${ID}`), 'chave_fora_do_formato:tarefa:{id}:v{versao}');
    assertEquals(conferirChaveNegocio(tipo, 2, `tarefa:${ID}:vsete`), 'chave_fora_do_formato:tarefa:{id}:v{versao}');
  }
  assertEquals(conferirChaveNegocio('tarefa.reaberta', 1, `tarefa:${ID}:v8`), null);
  assertEquals(formatoDaChave('tarefa.atrasada', 1), 'tarefa:{id}:atraso:{dia}');
  assertEquals(conferirChaveNegocio('tarefa.atrasada', 1, `tarefa:${ID}:atraso:2026-12-28`), null);
  assertEquals(conferirChaveNegocio('tarefa.atrasada', 1, `tarefa:${ID}:atraso`), 'chave_fora_do_formato:tarefa:{id}:atraso:{dia}');
  // a v1 de tarefa.concluida continua sem formato declarado
  assertEquals(formatoDaChave('tarefa.concluida', 1), undefined);
});

// --- recusas ------------------------------------------------------------------

Deno.test('chave ausente ou vazia é recusada', () => {
  for (const v of [undefined, null, '', '   ', 42, {}]) {
    assertEquals(conferirChaveNegocio('pedido.criado', 1, v), 'chave_ausente');
  }
});

Deno.test('chave com espaço, longa demais ou sem campo é recusada', () => {
  assertEquals(conferirChaveNegocio('tarefa.criada', 1, 'venda 4471'), 'chave_invalida');
  assertEquals(conferirChaveNegocio('tarefa.criada', 1, 'x'.repeat(201)), 'chave_invalida');
  assertEquals(conferirChaveNegocio('tarefa.criada', 1, 'semcampo'), 'chave_invalida');
  assertEquals(conferirChaveNegocio('tarefa.criada', 1, 'tarefa:4471'), null);
});

Deno.test('triagem.ok e gravacao.concluida exigem o ciclo do lote retriado', () => {
  for (const tipo of ['triagem.ok', 'gravacao.concluida']) {
    assertEquals(conferirChaveNegocio(tipo, 1, 'lote:88:v1'), null);
    assertEquals(conferirChaveNegocio(tipo, 1, 'lote:88'), 'chave_sem_ciclo');
  }
  assert(TIPOS_COM_CICLO.includes('os.fechada'));
});

Deno.test('tipo com formato declarado é conferido pelo formato, não pela regra solta', () => {
  // os.fechada está nos dois lados: o formato manda
  assertEquals(conferirChaveNegocio('os.fechada', 1, 'lote:88:v1'), 'chave_fora_do_formato:os:{id}:v{ciclo}');
});
