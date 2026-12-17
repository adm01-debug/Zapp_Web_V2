/**
 * O recebedor genérico da malha com o dialeto de produção (corpo cru, sem
 * carimbo), passando pelo handler de verdade — sem banco:
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/recebedor.dialeto.test.ts
 */
import { assertEquals } from 'jsr:@std/assert@1';
import {
  assinarCorpo,
  CABECALHO_ASSINATURA,
  cabecalhosAssinados,
  type ModoAssinatura,
} from './assinatura.ts';
import { type CaixaDeEntrada, criarHandlerRecebedor, type Envelope } from './eventos.ts';

const AGORA_MS = 1_765_000_000_000;
const SEGREDO = 'segredo-da-malha';
const CORPO = {
  evento_id: '6f1d5b2a-0c3e-4a7b-9d81-2f4c6e8a0b11',
  tipo: 'pedido.criado',
  versao: 1,
  origem: 'promo_champions',
  ocorrido_em: '2026-12-11T12:00:00Z',
  ids: { champions_pedido_id: 'b7c1d2e3-4f50-4a61-8b72-9c83d4e5f601' },
  dados: { valor_total: 1200.5 },
};

async function postar(opts: {
  modoAssinatura?: ModoAssinatura;
  dialeto: 'kit' | 'corpo';
}): Promise<{ status: number; corpo: Record<string, unknown>; recebidos: Envelope[] }> {
  const recebidos: Envelope[] = [];
  const caixa: CaixaDeEntrada = {
    receber(e) {
      recebidos.push(JSON.parse(JSON.stringify(e)) as Envelope);
      return Promise.resolve(true);
    },
  };
  const handler = criarHandlerRecebedor({
    segredos: [SEGREDO],
    caixa,
    modoAssinatura: opts.modoAssinatura,
    agoraMs: () => AGORA_MS,
    logErro: () => {},
  });
  const texto = JSON.stringify(CORPO);
  // Dialeto 'corpo' = exatamente o que Champions/Gifts/Design/Estoki mandam hoje:
  // só `x-webhook-signature`, nenhum `x-timestamp`.
  const headers = opts.dialeto === 'kit'
    ? await cabecalhosAssinados(SEGREDO, texto, AGORA_MS)
    : {
      'content-type': 'application/json',
      [CABECALHO_ASSINATURA]: await assinarCorpo(SEGREDO, texto),
    };
  const res = await handler(new Request('http://local/eventos-inbox', { method: 'POST', headers, body: texto }));
  return { status: res.status, corpo: await res.json(), recebidos };
}

Deno.test('hoje o emissor de produção é recusado (padrão estrito)', async () => {
  const r = await postar({ dialeto: 'corpo' });
  assertEquals(r.status, 401);
  assertEquals(r.corpo.erro, 'carimbo_invalido');
  assertEquals(r.recebidos.length, 0);
});

Deno.test('com PROMO_EVENTOS_ASSINATURA=transicao o evento atravessa', async () => {
  const r = await postar({ dialeto: 'corpo', modoAssinatura: 'transicao' });
  assertEquals(r.status, 200);
  assertEquals(r.recebidos.length, 1);
  assertEquals(r.recebidos[0].tipo, 'pedido.criado');
  assertEquals(r.recebidos[0].ids.champions_pedido_id, CORPO.ids.champions_pedido_id);
});

Deno.test('o dialeto do kit continua passando nos dois modos', async () => {
  for (const modoAssinatura of [undefined, 'estrito', 'transicao'] as const) {
    const r = await postar({ dialeto: 'kit', modoAssinatura });
    assertEquals(r.status, 200, `modo ${modoAssinatura ?? 'padrao'}`);
    assertEquals(r.recebidos.length, 1);
  }
});
