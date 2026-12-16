/**
 * Os dois dialetos de assinatura da malha (RB-004 e o de produção), sem banco:
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/assinatura.compativel.test.ts
 */
import { assertEquals } from 'jsr:@std/assert@1';
import {
  assinar,
  assinarCorpo,
  conferirAssinatura,
  conferirAssinaturaCompativel,
  lerModoAssinatura,
  lerSegredos,
} from './assinatura.ts';

const AGORA_MS = 1_765_000_000_000;
const CARIMBO = String(Math.floor(AGORA_MS / 1000));
const SEGREDO = 'segredo-atual';
const CORPO = JSON.stringify({ evento_id: 'e1', tipo: 'pagamento.solicitado' });

Deno.test('dialeto do kit: carimbo + corpo', async () => {
  const r = await conferirAssinaturaCompativel({
    segredos: [SEGREDO],
    assinatura: await assinar(SEGREDO, CARIMBO, CORPO),
    timestamp: CARIMBO,
    corpo: CORPO,
    agoraMs: AGORA_MS,
  });
  assertEquals(r, { ok: true, dialeto: 'kit' });
});

Deno.test('dialeto do corpo só passa no modo transicao', async () => {
  const assinatura = await assinarCorpo(SEGREDO, CORPO);
  const base = { segredos: [SEGREDO], assinatura, timestamp: null, corpo: CORPO, agoraMs: AGORA_MS };
  assertEquals(await conferirAssinaturaCompativel({ ...base, modo: 'transicao' }), {
    ok: true,
    dialeto: 'corpo',
  });
  assertEquals(await conferirAssinaturaCompativel(base), { ok: false, motivo: 'carimbo_invalido' });
  assertEquals(await conferirAssinaturaCompativel({ ...base, modo: 'estrito' }), {
    ok: false,
    motivo: 'carimbo_invalido',
  });
});

Deno.test('aceita hex cru, sem o prefixo sha256=', async () => {
  const hex = (await assinarCorpo(SEGREDO, CORPO)).slice('sha256='.length);
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: hex,
      timestamp: null,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: true, dialeto: 'corpo' },
  );
});

Deno.test('recusa corpo alterado nos dois dialetos', async () => {
  const outro = CORPO.replace('e1', 'e2');
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: await assinar(SEGREDO, CARIMBO, CORPO),
      timestamp: CARIMBO,
      corpo: outro,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'assinatura_invalida' },
  );
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: await assinarCorpo(SEGREDO, CORPO),
      timestamp: null,
      corpo: outro,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'assinatura_invalida' },
  );
});

Deno.test('carimbo fora da janela e carimbo malformado', async () => {
  const velho = String(Math.floor(AGORA_MS / 1000) - 3600);
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: await assinar(SEGREDO, velho, CORPO),
      timestamp: velho,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'fora_da_janela' },
  );
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: await assinar(SEGREDO, 'ontem', CORPO),
      timestamp: 'ontem',
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'carimbo_invalido' },
  );
});

Deno.test('falha fechada: sem segredo e sem assinatura', async () => {
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [],
      assinatura: await assinarCorpo(SEGREDO, CORPO),
      timestamp: null,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'sem_segredo' },
  );
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: null,
      timestamp: CARIMBO,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'sem_assinatura' },
  );
});

Deno.test('rotação: o segredo anterior ainda vale nos dois dialetos', async () => {
  const segredos = lerSegredos('novo , segredo-atual');
  assertEquals(segredos, ['novo', 'segredo-atual']);
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos,
      assinatura: await assinar(SEGREDO, CARIMBO, CORPO),
      timestamp: CARIMBO,
      corpo: CORPO,
      agoraMs: AGORA_MS,
    }),
    { ok: true, dialeto: 'kit' },
  );
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos,
      assinatura: await assinarCorpo(SEGREDO, CORPO),
      timestamp: null,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: true, dialeto: 'corpo' },
  );
});

Deno.test('não rebaixa: assinatura do kit sem o carimbo é recusada', async () => {
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: await assinar(SEGREDO, CARIMBO, CORPO),
      timestamp: null,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'assinatura_invalida' },
  );
});

Deno.test('segredo errado é recusado nos dois dialetos', async () => {
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: await assinar('outro', CARIMBO, CORPO),
      timestamp: CARIMBO,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'assinatura_invalida' },
  );
  assertEquals(
    await conferirAssinaturaCompativel({
      segredos: [SEGREDO],
      assinatura: await assinarCorpo('outro', CORPO),
      timestamp: null,
      corpo: CORPO,
      agoraMs: AGORA_MS,
      modo: 'transicao',
    }),
    { ok: false, motivo: 'assinatura_invalida' },
  );
});

Deno.test('lerModoAssinatura: padrão estrito', () => {
  assertEquals(lerModoAssinatura('transicao'), 'transicao');
  assertEquals(lerModoAssinatura('estrito'), 'estrito');
  assertEquals(lerModoAssinatura(undefined), 'estrito');
  assertEquals(lerModoAssinatura(null), 'estrito');
  assertEquals(lerModoAssinatura('qualquer-coisa'), 'estrito');
});

Deno.test('o contrato de hoje não mudou: conferirAssinatura segue igual', async () => {
  assertEquals(
    await conferirAssinatura({
      segredos: [SEGREDO],
      assinatura: await assinar(SEGREDO, CARIMBO, CORPO),
      timestamp: CARIMBO,
      corpo: CORPO,
      agoraMs: AGORA_MS,
    }),
    { ok: true },
  );
  assertEquals(
    await conferirAssinatura({
      segredos: [SEGREDO],
      assinatura: await assinarCorpo(SEGREDO, CORPO),
      timestamp: null,
      corpo: CORPO,
      agoraMs: AGORA_MS,
    }),
    { ok: false, motivo: 'carimbo_invalido' },
  );
});
