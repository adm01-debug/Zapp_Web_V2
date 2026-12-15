/**
 * Contrato de evento (E013): o registro central reprova o que hoje chega errado.
 * Teste puro — sem banco, sem rede:
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/contrato.test.ts
 */
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { registroDo, tiposRegistrados, validarContrato } from './contrato.ts';

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
const AGORA = '2026-12-11T12:00:00Z';

function erro(r: { erros: string[] }): string {
  return r.erros.join(' | ');
}

Deno.test('o registro tem os 47 contratos da espinha e dos acrescimos', () => {
  const tipos = tiposRegistrados();
  assertEquals(tipos.length, 47);   // 35 v1 + concluida v2, cancelada v2, reaberta v1, atrasada v1, compra.emitida v2, singu.carteira.transferida v1, tarefa.aviso v1, tarefa.solicitada v1
  for (
    const t of [
      'orcamento.criado', 'pedido.criado', 'os.aberta', 'os.fechada', 'compra.emitida',
      'coleta.realizada', 'triagem.ok', 'gravacao.concluida', 'manuseio.concluido',
      'nf.autorizada', 'romaneio.pronto', 'pedido.despachado', 'pedido.entregue',
      'champions.pedido.status',
      'tarefa.criada', 'tarefa.atualizada', 'tarefa.concluida', 'tarefa.cancelada',
      'pedido.cancelado', 'pedido.alterado', 'produto.variante.indisponivel',
      'pagamento.solicitado', 'pagamento.efetuado', 'ocorrencia.aberta',
      'acesso.provisionar', 'acesso.revogar',
      // espelho do calendário do DP V3, dono único dos feriados (PR #13, DD-89)
      'calendario.feriado.criado', 'calendario.feriado.removido',
      // gancho da tarefa "Pagar fornecedor" no Finance (RB-024, evento 46)
      'conta_pagar.criada', 'conta_pagar.liberada',
      // cadastro de pessoa do DP V3 (evento 39) e chave PIX do fornecedor no Singu
      'colaborador.criado', 'colaborador.atualizado', 'colaborador.desligado',
      'fornecedor.chave_pix.validada', 'fornecedor.chave_pix.bloqueada',
      // ponte tarefa -> Task_Gifts_V2 (pontos) e Zapp, direto do dono (0.15.0)
      'tarefa.reaberta', 'tarefa.atrasada',
    ]
  ) {
    assert(tipos.includes(t), `faltou ${t} no registro`);
  }
});

Deno.test('cada contrato diz quem e o dono e para quem vai', () => {
  for (const tipo of tiposRegistrados()) {
    const r = registroDo(tipo, 1)!;
    assert(r.dono.length > 0, `${tipo} sem dono`);
    assert(r.destinos.length > 0, `${tipo} sem destino`);
  }
});

Deno.test('tipo ou versao sem contrato registrado levanta erro (nunca passa calado)', () => {
  assertThrows(() => validarContrato('pedido.inventado', 1, { ids: {}, dados: {} }), Error, 'contrato_nao_registrado');
  assertThrows(() => validarContrato('pedido.criado', 7, { ids: {}, dados: {} }), Error, 'contrato_nao_registrado');
});

// --- pedido.criado: o evento 9, que hoje chega ao Supply sem valor nem prazo ---
const PEDIDO_CRIADO = {
  ids: { champions_pedido_id: UUID_A, champions_item_id: UUID_B, singu_empresa_id: UUID_A },
  dados: {
    numero: 'PED-1001', valor_total: 2500.5, prazo_dias: 15,
    item: { gifts_produto_id: UUID_B, quantidade: 100 },
  },
};

Deno.test('pedido.criado com todos os ids e aprovado', () => {
  const r = validarContrato('pedido.criado', 1, PEDIDO_CRIADO);
  assertEquals(r.ok, true, erro(r));
});

Deno.test('pedido.criado sem champions_pedido_id e reprovado', () => {
  const sem = { ...PEDIDO_CRIADO, ids: { champions_item_id: UUID_B, singu_empresa_id: UUID_A } };
  const r = validarContrato('pedido.criado', 1, sem);
  assertEquals(r.ok, false);
  assert(erro(r).includes('champions_pedido_id'), erro(r));
});

Deno.test('pedido.criado sem valor nem prazo e reprovado (foi o que travou 284 itens na triagem)', () => {
  const r = validarContrato('pedido.criado', 1, {
    ids: PEDIDO_CRIADO.ids,
    dados: { numero: 'PED-1001', item: { gifts_produto_id: UUID_B, quantidade: 100 } },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('valor_total'), erro(r));
  assert(erro(r).includes('prazo_dias'), erro(r));
});

// --- rateio de frete por peso: sem peso por item nao ha fonte ---
Deno.test('romaneio.pronto sem peso_kg no item e reprovado', () => {
  const base = {
    ids: { champions_pedido_id: UUID_A },
    dados: { romaneio_id: 'ROM-9', volumes: 3, itens: [{ champions_item_id: UUID_B, quantidade: 100 }] },
  };
  const r = validarContrato('romaneio.pronto', 1, base);
  assertEquals(r.ok, false);
  assert(erro(r).includes('peso_kg'), erro(r));

  const comPeso = structuredClone(base);
  (comPeso.dados.itens[0] as Record<string, unknown>).peso_kg = 42.5;
  assertEquals(validarContrato('romaneio.pronto', 1, comPeso).ok, true);
});

Deno.test('coleta.realizada tambem exige peso_kg por item', () => {
  const r = validarContrato('coleta.realizada', 1, {
    ids: { loggi_coleta_id: UUID_A, supply_pedido_compra_id: UUID_B },
    dados: { coletado_em: AGORA, itens: [{ champions_item_id: UUID_B, quantidade: 10 }] },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('peso_kg'), erro(r));
});

// --- entrega em remessas: RN-10 (vencimento conta da entrega completa) ---
const ENTREGUE = {
  ids: { champions_pedido_id: UUID_A, loggi_entrega_id: UUID_B },
  dados: {
    remessa_id: 'REM-1', entregue_em: AGORA, entrega_total: false,
    itens: [{ champions_item_id: UUID_B, quantidade: 40 }],
  },
};

Deno.test('pedido.entregue com remessa_id e entrega_total e aprovado', () => {
  const r = validarContrato('pedido.entregue', 1, ENTREGUE);
  assertEquals(r.ok, true, erro(r));
});

Deno.test('pedido.entregue sem remessa_id e reprovado', () => {
  const { remessa_id: _, ...dados } = ENTREGUE.dados;
  const r = validarContrato('pedido.entregue', 1, { ids: ENTREGUE.ids, dados });
  assertEquals(r.ok, false);
  assert(erro(r).includes('remessa_id'), erro(r));
});

Deno.test('pedido.entregue sem entrega_total e reprovado', () => {
  const { entrega_total: _, ...dados } = ENTREGUE.dados;
  const r = validarContrato('pedido.entregue', 1, { ids: ENTREGUE.ids, dados });
  assertEquals(r.ok, false);
  assert(erro(r).includes('entrega_total'), erro(r));
});

Deno.test('pedido.despachado exige as mesmas tres coisas', () => {
  const r = validarContrato('pedido.despachado', 1, {
    ids: { champions_pedido_id: UUID_A, loggi_entrega_id: UUID_B },
    dados: { despachado_em: AGORA },
  });
  assertEquals(r.ok, false);
  for (const campo of ['remessa_id', 'entrega_total', 'itens']) {
    assert(erro(r).includes(campo), `${campo} deveria ser exigido: ${erro(r)}`);
  }
});

// --- cancelamento: quem gastou precisa saber o que fazer com o sinal ---
Deno.test('pedido.cancelado sem custo_incorrido e reprovado', () => {
  const r = validarContrato('pedido.cancelado', 1, {
    ids: { champions_pedido_id: UUID_A, champions_item_id: UUID_B },
    dados: { fase_em_que_cancelou: 'compra', motivo: 'cliente desistiu', destino_do_sinal: 'retido' },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('custo_incorrido'), erro(r));
});

Deno.test('pedido.cancelado com custo zero e aprovado (0 vale; ausente e nulo nao)', () => {
  const dados = {
    fase_em_que_cancelou: 'arte', motivo: 'cliente desistiu',
    custo_incorrido: 0, destino_do_sinal: 'devolver',
  };
  const ids = { champions_pedido_id: UUID_A, champions_item_id: UUID_B };
  assertEquals(validarContrato('pedido.cancelado', 1, { ids, dados }).ok, true);
  const comNulo = validarContrato('pedido.cancelado', 1, { ids, dados: { ...dados, custo_incorrido: null } });
  assertEquals(comNulo.ok, false);
});

Deno.test('pedido.cancelado com destino do sinal fora da lista e reprovado', () => {
  const r = validarContrato('pedido.cancelado', 1, {
    ids: { champions_pedido_id: UUID_A, champions_item_id: UUID_B },
    dados: {
      fase_em_que_cancelou: 'compra', motivo: 'x', custo_incorrido: 10,
      destino_do_sinal: 'sumiu',
    },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('enum'), erro(r));
});

// --- os quatro tipos que os destinos assinam e que nao tinham contrato ---
Deno.test('pagamento.efetuado sem pagamento_id e reprovado', () => {
  const r = validarContrato('pagamento.efetuado', 1, {
    ids: { supply_pedido_compra_id: UUID_A },
    dados: { parcela_numero: 1, valor: 1000, comprovante: 'https://exemplo.invalid/c.pdf' },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('pagamento_id'), erro(r));
});

Deno.test('ocorrencia.aberta exige a quantidade divergente e o motivo', () => {
  const r = validarContrato('ocorrencia.aberta', 1, {
    ids: { supply_pedido_compra_id: UUID_A, champions_item_id: UUID_B },
    dados: { ocorrencia_id: 'OC-1' },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('quantidade_divergente'), erro(r));
  assert(erro(r).includes('motivo'), erro(r));
});

Deno.test('acesso.revogar sem dp_colaborador_id e reprovado', () => {
  const r = validarContrato('acesso.revogar', 1, {
    ids: {},
    dados: { sistema: 'Promo_Finance_V2', vigencia: { inicio: AGORA } },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('dp_colaborador_id'), erro(r));
});

Deno.test('acesso.provisionar exige o perfil; acesso.revogar nao', () => {
  const ids = { dp_colaborador_id: UUID_A };
  const semPerfil = { sistema: 'Estoki_V2', vigencia: { inicio: AGORA } };
  assertEquals(validarContrato('acesso.provisionar', 1, { ids, dados: semPerfil }).ok, false);
  assertEquals(validarContrato('acesso.revogar', 1, { ids, dados: semPerfil }).ok, true);
});

// --- formato e tipo de verdade, nao so presenca ---
Deno.test('data/hora invalida e numero no lugar de texto sao reprovados', () => {
  const r = validarContrato('nf.autorizada', 1, {
    ids: { finance_nf_id: UUID_A, champions_pedido_id: UUID_B, finance_empresa_id: UUID_A },
    dados: { numero: 123, serie: '1', chave: 'x'.repeat(44), autorizada_em: 'ontem', valor_total: 10 },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('numero'), erro(r));
  assert(erro(r).includes('autorizada_em'), erro(r));
});

Deno.test('id fora do contrato em ids e reprovado (ids e lista fechada)', () => {
  const r = validarContrato('triagem.ok', 1, {
    ids: {
      supply_pedido_compra_id: UUID_A, champions_pedido_id: UUID_A, champions_item_id: UUID_B,
      bitrix_deal_id: '99',
    },
    dados: { aprovado_em: AGORA, quantidade_aprovada: 10 },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('bitrix_deal_id'), erro(r));
});

Deno.test('tarefa.criada exige sistema_dono e versao_dono (DD-88)', () => {
  const ids = { tarefa_dono_id: UUID_A };
  assertEquals(validarContrato('tarefa.criada', 1, { ids, dados: { titulo: 'Pagar fornecedor' } }).ok, false);
  const ok = validarContrato('tarefa.criada', 1, {
    ids,
    dados: { sistema_dono: 'Promo_Finance_V2', versao_dono: 1, titulo: 'Pagar fornecedor' },
  });
  assertEquals(ok.ok, true, erro(ok));
});

// -----------------------------------------------------------------------------
// pagamento.solicitado (evento 16): o envelope do produtor do Supply.
// Transcrito de Promo_Supply_V2/supabase/migrations/
// 20261207010000_supply_pede_pagamento_ao_finance.sql:323-363 — nao capturado de
// uma execucao, porque o caminho nunca rodou (integration_outbox vazia em
// producao em 11/12/2026).
// -----------------------------------------------------------------------------
const PAGAMENTO_SOLICITADO = {
  ids: { supply_pedido_compra_id: UUID_A },
  dados: {
    compra: { id: UUID_A, numero: 'OC-2026-0001', valor_total: 1000, moeda: 'BRL' },
    favorecido: { tipo: 'fornecedor', fornecedor_id: UUID_B, cnpj: '12345678000199', razao_social: 'Fornecedor Teste' },
    empresa_pagadora: { tenant_id: UUID_A, cnpj: '98765432000188', razao_social: 'Promo Brindes', empresa_codigo: 'PB' },
    banco_pagador: 'Banco X',
    centro_custo: { id: UUID_B, code: 'CC-1', name: 'Compras' },
    prioridade: 'diaria',
    forma_pagamento: 'pix',
    solicitante_id: UUID_B,
    parcelas: [{
      parcela: 1, idempotency_key: `${UUID_A}:1`, pagamento_id: UUID_B, numero: 'PAG-2026-4003',
      percentual: 100, valor: 1000, gatilho: 'entrada', vencimento: '2026-12-11',
    }],
  },
};

Deno.test('pagamento.solicitado: o envelope do produtor do Supply passa', () => {
  const r = validarContrato('pagamento.solicitado', 1, PAGAMENTO_SOLICITADO);
  assertEquals(r.ok, true, erro(r));
});

Deno.test('pagamento.solicitado: sem banco, centro de custo e forma de pagamento tambem passa', () => {
  const { banco_pagador: _b, centro_custo: _c, forma_pagamento: _f, ...dados } = PAGAMENTO_SOLICITADO.dados;
  const r = validarContrato('pagamento.solicitado', 1, { ids: PAGAMENTO_SOLICITADO.ids, dados });
  assertEquals(r.ok, true, erro(r));
});

Deno.test('pagamento.solicitado: parcela sem gatilho, gatilho invalido e lista vazia reprovam', () => {
  const { gatilho: _g, ...semGatilho } = PAGAMENTO_SOLICITADO.dados.parcelas[0];
  const a = validarContrato('pagamento.solicitado', 1, {
    ids: PAGAMENTO_SOLICITADO.ids,
    dados: { ...PAGAMENTO_SOLICITADO.dados, parcelas: [semGatilho] },
  });
  assertEquals(a.ok, false);
  assert(erro(a).includes('gatilho'), erro(a));

  const b = validarContrato('pagamento.solicitado', 1, {
    ids: PAGAMENTO_SOLICITADO.ids,
    dados: {
      ...PAGAMENTO_SOLICITADO.dados,
      parcelas: [{ ...PAGAMENTO_SOLICITADO.dados.parcelas[0], gatilho: 'quando_der' }],
    },
  });
  assertEquals(b.ok, false);
  assert(erro(b).includes('gatilho'), erro(b));

  const c = validarContrato('pagamento.solicitado', 1, {
    ids: PAGAMENTO_SOLICITADO.ids,
    dados: { ...PAGAMENTO_SOLICITADO.dados, parcelas: [] },
  });
  assertEquals(c.ok, false);
  assert(erro(c).includes('parcelas'), erro(c));
});

Deno.test('pagamento.solicitado: prioridade fora de urgente/diaria reprova', () => {
  const r = validarContrato('pagamento.solicitado', 1, {
    ids: PAGAMENTO_SOLICITADO.ids,
    dados: { ...PAGAMENTO_SOLICITADO.dados, prioridade: 'quando_puder' },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('prioridade'), erro(r));
});

Deno.test('pagamento.solicitado: sem supply_pedido_compra_id reprova (o id universal e obrigatorio)', () => {
  const r = validarContrato('pagamento.solicitado', 1, { ids: {}, dados: PAGAMENTO_SOLICITADO.dados });
  assertEquals(r.ok, false);
  assert(erro(r).includes('supply_pedido_compra_id'), erro(r));
});

// -----------------------------------------------------------------------------
// conta_pagar.criada / conta_pagar.liberada — gancho da tarefa "Pagar
// fornecedor" no Finance (RB-024, evento 46). Os dois envelopes abaixo foram
// montados a partir do produtor em producao
// (Promo_Finance_V2/supabase/migrations/20261214100100_recebe_pagamento_solicitado.sql:570-580
// e :258-265); a fila de producao ainda nao tem nenhuma linha destes tipos, logo
// nao e payload capturado, e sim lido do codigo que o publica.
// -----------------------------------------------------------------------------
const CONTA_PAGAR_CRIADA = {
  ids: { supply_pedido_compra_id: UUID_A },
  dados: {
    conta_pagar_id: UUID_B,
    parcela: 1,
    total_parcelas: 2,
    gatilho: 'entrada',
    liberada: true,
    valor: 800,
    credito_abatido: 200,
    empresa_id: UUID_A,
    fornecedor_id: UUID_B,
    prioridade: 'diaria',
    solicitante_supply_id: UUID_B,
    pendencias: ['chave_pix_validada_ausente'],
  },
};

Deno.test('conta_pagar.criada: o envelope do produtor do Finance passa', () => {
  const r = validarContrato('conta_pagar.criada', 1, CONTA_PAGAR_CRIADA);
  assertEquals(r.ok, true, erro(r));
});

Deno.test('conta_pagar.criada: sem prioridade, sem solicitante e sem pendencia tambem passa', () => {
  const { prioridade: _p, solicitante_supply_id: _s, ...dados } = CONTA_PAGAR_CRIADA.dados;
  const r = validarContrato('conta_pagar.criada', 1, {
    ids: CONTA_PAGAR_CRIADA.ids,
    dados: { ...dados, pendencias: [] },
  });
  assertEquals(r.ok, true, erro(r));
});

Deno.test('conta_pagar.criada: parcela quitada pelo credito (valor 0) passa', () => {
  const r = validarContrato('conta_pagar.criada', 1, {
    ids: CONTA_PAGAR_CRIADA.ids,
    dados: { ...CONTA_PAGAR_CRIADA.dados, valor: 0, credito_abatido: 1000 },
  });
  assertEquals(r.ok, true, erro(r));
});

Deno.test('conta_pagar.criada: sem conta_pagar_id reprova (sem ele a tarefa nao tem o que abrir)', () => {
  const { conta_pagar_id: _c, ...dados } = CONTA_PAGAR_CRIADA.dados;
  const r = validarContrato('conta_pagar.criada', 1, { ids: CONTA_PAGAR_CRIADA.ids, dados });
  assertEquals(r.ok, false);
  assert(erro(r).includes('conta_pagar_id'), erro(r));
});

Deno.test('conta_pagar.criada: gatilho fora do CHECK da coluna reprova', () => {
  const r = validarContrato('conta_pagar.criada', 1, {
    ids: CONTA_PAGAR_CRIADA.ids,
    dados: { ...CONTA_PAGAR_CRIADA.dados, gatilho: 'quando_der' },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('gatilho'), erro(r));
});

Deno.test('conta_pagar.criada: liberada como texto reprova (quem le decide pagar por esse campo)', () => {
  const r = validarContrato('conta_pagar.criada', 1, {
    ids: CONTA_PAGAR_CRIADA.ids,
    dados: { ...CONTA_PAGAR_CRIADA.dados, liberada: 'sim' },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('liberada'), erro(r));
});

const CONTA_PAGAR_LIBERADA = {
  ids: { supply_pedido_compra_id: UUID_A },
  dados: {
    conta_pagar_id: UUID_B,
    parcela: 2,
    gatilho: 'recebimento_conferido',
    empresa_id: UUID_A,
    fornecedor_id: UUID_B,
  },
};

Deno.test('conta_pagar.liberada: o envelope do produtor do Finance passa', () => {
  const r = validarContrato('conta_pagar.liberada', 1, CONTA_PAGAR_LIBERADA);
  assertEquals(r.ok, true, erro(r));
});

Deno.test('conta_pagar.liberada: sem gatilho reprova (e ele que diz o que destravou)', () => {
  const { gatilho: _g, ...dados } = CONTA_PAGAR_LIBERADA.dados;
  const r = validarContrato('conta_pagar.liberada', 1, { ids: CONTA_PAGAR_LIBERADA.ids, dados });
  assertEquals(r.ok, false);
  assert(erro(r).includes('gatilho'), erro(r));
});

Deno.test('conta_pagar.liberada: id fora do contrato em ids reprova (lista fechada)', () => {
  const r = validarContrato('conta_pagar.liberada', 1, {
    ids: { ...CONTA_PAGAR_LIBERADA.ids, finance_conta_pagar_id: UUID_B },
    dados: CONTA_PAGAR_LIBERADA.dados,
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('finance_conta_pagar_id'), erro(r));
});

// -----------------------------------------------------------------------------
// Cadastro de pessoa do DP V3 (evento 39) e chave PIX do fornecedor no Singu.
// Os payloads abaixo sao o que os produtores de producao montam de verdade:
// o recorte de `colaborador_contrato` (DP V3, migration 20261207130100:70-94) e
// o jsonb de `fn_chave_pix_publicar_evento` (Singu, 20261207015300:206-236).
// Entram aqui porque `required` neste kit significa NAO-NULO (contrato.ts:82-85):
// sem este teste, um campo que o DDL permite nulo entra em `required` sem que
// nada reprove, e o evento real passa a ser recusado em producao.
// -----------------------------------------------------------------------------
const COLABORADOR_RECORTE = {
  colaborador_id: UUID_A,
  empresa_id: UUID_B,
  matricula: 'M-0001',
  nome: 'Pessoa de Teste',
  nome_social: null,
  email_corporativo: 'pessoa@promobrindes.com.br',
  status: 'ativo',
  ativo: true,
  tipo_contrato: 'clt',
  data_admissao: '2026-01-15',
  data_desligamento: null,
  cargo_id: UUID_B,
  cargo: 'Analista',
  cargo_cbo: '2522-10',
  cargo_nivel: null,
  departamento_id: UUID_B,
  departamento: 'Financeiro',
  chefe_id: null,
};
const IDS_COLABORADOR = { dp_colaborador_id: UUID_A, dp_empresa_id: UUID_B };

Deno.test('colaborador.criado: o recorte do DP passa mesmo com os campos que o DDL deixa nulos', () => {
  const r = validarContrato('colaborador.criado', 1, {
    ids: IDS_COLABORADOR,
    dados: { ...COLABORADOR_RECORTE, atualizado_em: AGORA },
  });
  assertEquals(r.ok, true, erro(r));
});

Deno.test('colaborador.criado: sem o id do colaborador reprova', () => {
  const r = validarContrato('colaborador.criado', 1, {
    ids: {},
    dados: { ...COLABORADOR_RECORTE, atualizado_em: AGORA },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('dp_colaborador_id'), erro(r));
});

Deno.test('colaborador.criado: status fora do CHECK da coluna reprova', () => {
  const r = validarContrato('colaborador.criado', 1, {
    ids: IDS_COLABORADOR,
    dados: { ...COLABORADOR_RECORTE, status: 'ferias_coletivas', atualizado_em: AGORA },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('status'), erro(r));
});

Deno.test('colaborador.atualizado: passa com campos_alterados e reprova sem ele', () => {
  const dados = { ...COLABORADOR_RECORTE, atualizado_em: AGORA };
  const bom = validarContrato('colaborador.atualizado', 1, {
    ids: IDS_COLABORADOR,
    dados: { ...dados, campos_alterados: ['cargo', 'departamento'] },
  });
  assertEquals(bom.ok, true, erro(bom));
  const ruim = validarContrato('colaborador.atualizado', 1, { ids: IDS_COLABORADOR, dados });
  assertEquals(ruim.ok, false);
  assert(erro(ruim).includes('campos_alterados'), erro(ruim));
});

Deno.test('colaborador.desligado: passa nos dois caminhos do produtor (status e DELETE)', () => {
  const porStatus = validarContrato('colaborador.desligado', 1, {
    ids: { dp_colaborador_id: UUID_A },
    dados: {
      ...COLABORADOR_RECORTE,
      status: 'desligado',
      ativo: false,
      data_desligamento: '2026-12-11',
      campos_alterados: ['ativo', 'status'],
      atualizado_em: AGORA,
    },
  });
  assertEquals(porStatus.ok, true, erro(porStatus));
  const porDelete = validarContrato('colaborador.desligado', 1, {
    ids: { dp_colaborador_id: UUID_A },
    dados: { ...COLABORADOR_RECORTE, ativo: false, motivo: 'removido', atualizado_em: AGORA },
  });
  assertEquals(porDelete.ok, true, erro(porDelete));
});

Deno.test('colaborador.desligado: motivo fora do enum reprova', () => {
  const r = validarContrato('colaborador.desligado', 1, {
    ids: { dp_colaborador_id: UUID_A },
    dados: { ...COLABORADOR_RECORTE, motivo: 'apagado', atualizado_em: AGORA },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('motivo'), erro(r));
});

const CHAVE_PIX_VALIDADA = {
  ids: { singu_fornecedor_id: UUID_A, singu_chave_pix_id: UUID_B },
  dados: {
    cnpj: '12345678000199',
    titular_documento: '12345678000199',
    pix_tipo: 'cnpj',
    tipo_chave: 'CNPJ',
    chave_pix: '12345678000199',
    favorecido: 'Fornecedor de Teste',
    status: 'validada',
    cadastrada_em: AGORA,
    cadastrada_por: UUID_A,
    liberada_em: AGORA,
    video_validacao_ref: 'https://exemplo/gravacao',
    gravacao_url: 'https://exemplo/gravacao',
    gravacao_arquivo: null,
    gravacao_plataforma: 'google_meet',
    gravacao_realizada_em: AGORA,
    gravacao_registrada_por: UUID_B,
    validada_por: UUID_B,
    validada_em: AGORA,
    bloqueada_por: null,
    bloqueada_em: null,
    motivo_bloqueio: null,
  },
};

Deno.test('fornecedor.chave_pix.validada: o payload do Singu passa', () => {
  const r = validarContrato('fornecedor.chave_pix.validada', 1, CHAVE_PIX_VALIDADA);
  assertEquals(r.ok, true, erro(r));
});

Deno.test('fornecedor.chave_pix.validada: sem quem validou reprova (quem cadastra nao valida)', () => {
  const r = validarContrato('fornecedor.chave_pix.validada', 1, {
    ids: CHAVE_PIX_VALIDADA.ids,
    dados: { ...CHAVE_PIX_VALIDADA.dados, validada_por: null },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('validada_por'), erro(r));
});

Deno.test('fornecedor.chave_pix.validada: tipo de chave fora do vocabulario do banco reprova', () => {
  const r = validarContrato('fornecedor.chave_pix.validada', 1, {
    ids: CHAVE_PIX_VALIDADA.ids,
    dados: { ...CHAVE_PIX_VALIDADA.dados, tipo_chave: 'PIX' },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('tipo_chave'), erro(r));
});

Deno.test('fornecedor.chave_pix.bloqueada: bloqueio de chave que nunca foi validada passa', () => {
  const r = validarContrato('fornecedor.chave_pix.bloqueada', 1, {
    ids: CHAVE_PIX_VALIDADA.ids,
    dados: {
      ...CHAVE_PIX_VALIDADA.dados,
      status: 'bloqueada',
      titular_documento: null,
      liberada_em: null,
      video_validacao_ref: null,
      gravacao_url: null,
      gravacao_plataforma: null,
      gravacao_realizada_em: null,
      gravacao_registrada_por: null,
      validada_por: null,
      validada_em: null,
      bloqueada_por: UUID_B,
      bloqueada_em: AGORA,
      motivo_bloqueio: 'titular divergente',
    },
  });
  assertEquals(r.ok, true, erro(r));
});

Deno.test('fornecedor.chave_pix.bloqueada: bloqueio sem motivo reprova', () => {
  const r = validarContrato('fornecedor.chave_pix.bloqueada', 1, {
    ids: CHAVE_PIX_VALIDADA.ids,
    dados: { ...CHAVE_PIX_VALIDADA.dados, status: 'bloqueada', bloqueada_em: AGORA },
  });
  assertEquals(r.ok, false);
  assert(erro(r).includes('motivo_bloqueio'), erro(r));
});

// -----------------------------------------------------------------------------
// Ponte tarefa -> Task_Gifts_V2 (pontos) e Zapp, direto do sistema dono (0.15.0).
// Payloads transcritos de sql/promo_tarefas_modelo.sql (tarefas_publicar_ponte e
// tarefas_varrer_atrasos), que usa jsonb_strip_nulls: opcional sem valor vem AUSENTE.
// O mesmo produtor roda contra Postgres em edge/testes/ponte.test.ts.
// -----------------------------------------------------------------------------
const TAREFA_IDS = { tarefa_dono_id: UUID_A, dp_colaborador_id: UUID_B };
const TAREFA_BASE = { sistema_dono: 'finance', versao_dono: 3, titulo: 'Pagar fornecedor', tipo: 'pagar_fornecedor' };
const TAREFA_CONCLUIDA = {
  ids: TAREFA_IDS,
  dados: {
    ...TAREFA_BASE, concluida_em: AGORA, prazo: '2026-12-10T20:00:00Z',
    responsavel_colaborador_id: UUID_B, atraso_horas_uteis: 8, regra_id: UUID_A,
  },
};

Deno.test('tarefa.concluida v2 e tarefa.cancelada v2: o payload da ponte passa', () => {
  assertEquals(registroDo('tarefa.concluida', 2)?.destinos, ['Task_Gifts_V2', 'Zapp_Web_V2']);
  const c = validarContrato('tarefa.concluida', 2, TAREFA_CONCLUIDA);
  assertEquals(c.ok, true, erro(c));
  const x = validarContrato('tarefa.cancelada', 2, {
    ids: TAREFA_IDS,
    dados: { ...TAREFA_CONCLUIDA.dados, motivo_cancelamento: 'fornecedor desistiu' },
  });
  assertEquals(x.ok, true, erro(x));
});

Deno.test('tarefa.concluida v2: sem prazo, sem responsavel e sem atraso tambem passa (ninguem pontua)', () => {
  const r = validarContrato('tarefa.concluida', 2, {
    ids: { tarefa_dono_id: UUID_A },
    dados: { ...TAREFA_BASE, concluida_em: AGORA },
  });
  assertEquals(r.ok, true, erro(r));
});

Deno.test('tarefa.concluida v2: sem concluida_em, sem tipo ou com atraso negativo reprova', () => {
  for (const campo of ['concluida_em', 'tipo', 'sistema_dono', 'versao_dono', 'titulo']) {
    const dados: Record<string, unknown> = { ...TAREFA_CONCLUIDA.dados };
    delete dados[campo];
    const r = validarContrato('tarefa.concluida', 2, { ids: TAREFA_IDS, dados });
    assertEquals(r.ok, false, campo);
    assert(erro(r).includes(campo), erro(r));
  }
  const neg = validarContrato('tarefa.concluida', 2, { ids: TAREFA_IDS, dados: { ...TAREFA_CONCLUIDA.dados, atraso_horas_uteis: -1 } });
  assertEquals(neg.ok, false);
  assert(erro(neg).includes('atraso_horas_uteis'), erro(neg));
  // required = nao-nulo: concluida_em null nao vale
  const nulo = validarContrato('tarefa.cancelada', 2, { ids: TAREFA_IDS, dados: { ...TAREFA_CONCLUIDA.dados, concluida_em: null } });
  assertEquals(nulo.ok, false);
});

Deno.test('tarefa.concluida v2: sem tarefa_dono_id ou com id fora do contrato reprova', () => {
  const sem = validarContrato('tarefa.concluida', 2, { ids: { dp_colaborador_id: UUID_B }, dados: TAREFA_CONCLUIDA.dados });
  assertEquals(sem.ok, false);
  assert(erro(sem).includes('tarefa_dono_id'), erro(sem));
  const fora = validarContrato('tarefa.concluida', 2, { ids: { ...TAREFA_IDS, champions_pedido_id: UUID_A }, dados: TAREFA_CONCLUIDA.dados });
  assertEquals(fora.ok, false);
  assert(erro(fora).includes('champions_pedido_id'), erro(fora));
});

Deno.test('tarefa.concluida v1 continua aceitando o formato antigo (v1 intocada)', () => {
  const r = validarContrato('tarefa.concluida', 1, {
    ids: { tarefa_dono_id: 'T-1', champions_pedido_id: UUID_A },
    dados: { sistema_dono: 'finance', versao_dono: 1, titulo: 'Pagar fornecedor' },
  });
  assertEquals(r.ok, true, erro(r));
});

Deno.test('tarefa.reaberta v1: passa com status_anterior done/cancelled e reprova fora disso', () => {
  const dados = { ...TAREFA_BASE, reaberta_em: AGORA, status_anterior: 'done', responsavel_colaborador_id: UUID_B };
  const ok = validarContrato('tarefa.reaberta', 1, { ids: TAREFA_IDS, dados });
  assertEquals(ok.ok, true, erro(ok));
  const ruim = validarContrato('tarefa.reaberta', 1, { ids: TAREFA_IDS, dados: { ...dados, status_anterior: 'doing' } });
  assertEquals(ruim.ok, false);
  assert(erro(ruim).includes('status_anterior'), erro(ruim));
  const semData = validarContrato('tarefa.reaberta', 1, { ids: TAREFA_IDS, dados: { ...dados, reaberta_em: undefined } });
  assertEquals(semData.ok, false);
  assert(erro(semData).includes('reaberta_em'), erro(semData));
});

const TAREFA_ATRASADA = {
  ids: TAREFA_IDS,
  dados: {
    ...TAREFA_BASE, prazo: '2026-12-24T20:00:00Z', dia: '2026-12-28T03:00:00Z',
    dias_uteis_atraso: 1, atraso_horas_uteis: 1.25, responsavel_colaborador_id: UUID_B,
  },
};

Deno.test('tarefa.atrasada v1: o payload da varredura diaria passa', () => {
  assertEquals(registroDo('tarefa.atrasada', 1)?.chave_negocio, 'tarefa:{id}:atraso:{dia}');
  const r = validarContrato('tarefa.atrasada', 1, TAREFA_ATRASADA);
  assertEquals(r.ok, true, erro(r));
});

Deno.test('tarefa.atrasada v1: sem prazo, sem dia ou com dias_uteis_atraso 0 ou fracionado reprova', () => {
  for (const campo of ['prazo', 'dia', 'dias_uteis_atraso', 'atraso_horas_uteis']) {
    const dados: Record<string, unknown> = { ...TAREFA_ATRASADA.dados };
    delete dados[campo];
    const r = validarContrato('tarefa.atrasada', 1, { ids: TAREFA_IDS, dados });
    assertEquals(r.ok, false, campo);
    assert(erro(r).includes(campo), erro(r));
  }
  for (const dias of [0, 1.5]) {
    const r = validarContrato('tarefa.atrasada', 1, { ids: TAREFA_IDS, dados: { ...TAREFA_ATRASADA.dados, dias_uteis_atraso: dias } });
    assertEquals(r.ok, false, String(dias));
    assert(erro(r).includes('dias_uteis_atraso'), erro(r));
  }
  const data = validarContrato('tarefa.atrasada', 1, { ids: TAREFA_IDS, dados: { ...TAREFA_ATRASADA.dados, dia: '28/12/2026' } });
  assertEquals(data.ok, false);
});

// --- 0.19.7: Fator X nos pedidos, item estruturado, feriado alterado e sinal de fechamento ---
Deno.test('pedido.formalizado e pedido.cancelado vao tambem ao Fator X; SDR de origem e opcional', () => {
  for (const tipo of ['pedido.formalizado', 'pedido.cancelado']) {
    assert(registroDo(tipo, 1)!.destinos.includes('Fator_X_V2'), tipo);
  }
  const base = {
    ids: { champions_pedido_id: UUID_A, singu_empresa_id: UUID_A, singu_contato_id: UUID_B, dp_colaborador_id: UUID_A },
    dados: { numero: 'PED-1001', formalizado_em: AGORA, meio: 'email_link' },
  };
  assertEquals(validarContrato('pedido.formalizado', 1, base).ok, true);
  const comSdr = validarContrato('pedido.formalizado', 1, { ...base, ids: { ...base.ids, dp_sdr_colaborador_id: UUID_B } });
  assertEquals(comSdr.ok, true, erro(comSdr));
});

Deno.test('pedido.criado: item com gifts_item_id e personalizacoes passa; sem eles continua passando', () => {
  assertEquals(validarContrato('pedido.criado', 1, PEDIDO_CRIADO).ok, true);
  const item = {
    ...PEDIDO_CRIADO.dados.item, gifts_item_id: UUID_A, gifts_variante_id: UUID_B,
    personalizacoes: [{ gifts_tecnica_id: UUID_A, gifts_area_id: UUID_A, quantidade: 100 }],
  };
  const r = validarContrato('pedido.criado', 1, { ...PEDIDO_CRIADO, dados: { ...PEDIDO_CRIADO.dados, item } });
  assertEquals(r.ok, true, erro(r));
  const texto = validarContrato('pedido.criado', 1, {
    ...PEDIDO_CRIADO, dados: { ...PEDIDO_CRIADO.dados, item: { ...item, personalizacoes: ['laser + silk'] } },
  });
  assertEquals(texto.ok, false);
});

Deno.test('calendario.feriado.alterado: mesmo formato do criado, do DP para os mesmos destinos', () => {
  assertEquals(registroDo('calendario.feriado.alterado', 1)!.destinos, registroDo('calendario.feriado.criado', 1)!.destinos);
  const ok = validarContrato('calendario.feriado.alterado', 1, {
    ids: { dp_feriado_id: UUID_A }, dados: { data: '2026-12-25', nome: 'Natal', origem: 'nacional' },
  });
  assertEquals(ok.ok, true, erro(ok));
  assertEquals(validarContrato('calendario.feriado.alterado', 1, { ids: {}, dados: { data: '2026-12-25' } }).ok, false);
});

Deno.test('cliente.sinalizou_fechamento: so ids e gatilho; texto, telefone ou nome reprovam', () => {
  const sinal = {
    ids: { zapp_mensagem_id: UUID_A, zapp_conversa_id: UUID_B, zapp_conexao_id: UUID_A },
    dados: { gatilho: 'quero_fechar', recebido_em: AGORA },
  };
  const r = validarContrato('cliente.sinalizou_fechamento', 1, sinal);
  assertEquals(r.ok, true, erro(r));
  assertEquals(registroDo('cliente.sinalizou_fechamento', 1)!.destinos, ['Promo_Champions_V2.1']);
  for (const extra of ['texto', 'telefone', 'nome']) {
    const ruim = validarContrato('cliente.sinalizou_fechamento', 1, { ...sinal, dados: { ...sinal.dados, [extra]: 'x' } });
    assertEquals(ruim.ok, false, extra);
  }
  const semConexao = validarContrato('cliente.sinalizou_fechamento', 1, {
    ...sinal, ids: { zapp_mensagem_id: UUID_A, zapp_conversa_id: UUID_B },
  });
  assertEquals(semConexao.ok, false);
});
