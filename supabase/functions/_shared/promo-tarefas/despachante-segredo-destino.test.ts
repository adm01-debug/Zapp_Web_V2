/**
 * Segredo de destino assíncrono (Vault): env var OU banco, uma leitura por
 * segredo por lote, e falha na leitura vira `sem_segredo` (volta para a fila).
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/despachante-segredo-destino.test.ts
 */
import { assertEquals } from 'jsr:@std/assert@1';
import { despacharLote, type EntregaReservada, type Envelope, type FilaDeSaida } from './eventos.ts';

const entrega = (id: string, segredo_env = 'PROMO_EVENTOS_HMAC_X'): EntregaReservada => ({
  evento_id: id, destino: 'x', tentativas: 0, url: 'https://destino.invalid/eventos-inbox',
  segredo_env, envelope: { evento_id: id } as unknown as Envelope,
});

function filaCom(lote: EntregaReservada[]) {
  const finais: Array<{ id: string; ok: boolean; erro: string | null }> = [];
  const fila: FilaDeSaida = {
    reservarLote: () => Promise.resolve(lote),
    finalizar: (id, _d, ok, erro) => { finais.push({ id, ok, erro }); return Promise.resolve(ok ? 'entregue' : 'pendente'); },
  };
  return { fila, finais };
}

const fetch200: typeof fetch = () => Promise.resolve(new Response('ok', { status: 200 }));

Deno.test('segredo de destino assíncrono: entrega assinada e uma leitura por segredo no lote', async () => {
  const { fila, finais } = filaCom([entrega('a'), entrega('b')]);
  let leituras = 0;
  const r = await despacharLote({
    fila, fetch: fetch200,
    segredoDe: (n) => { leituras++; return Promise.resolve(n === 'PROMO_EVENTOS_HMAC_X' ? 'segredo-do-vault' : undefined); },
  });
  assertEquals(r.entregues, 2);
  assertEquals(leituras, 1);
  assertEquals(finais.map((f) => f.ok), [true, true]);
});

Deno.test('segredo de destino: leitura falha → sem_segredo, nada é enviado', async () => {
  const { fila, finais } = filaCom([entrega('a')]);
  let enviados = 0;
  const r = await despacharLote({
    fila,
    fetch: () => { enviados++; return Promise.resolve(new Response('ok')); },
    segredoDe: () => Promise.reject(new Error('rede')),
  });
  assertEquals(enviados, 0);
  assertEquals(r.entregues, 0);
  assertEquals(finais[0].erro, 'sem_segredo:PROMO_EVENTOS_HMAC_X');
});

Deno.test('segredo de destino síncrono continua valendo (env var)', async () => {
  const { fila } = filaCom([entrega('a')]);
  const r = await despacharLote({ fila, fetch: fetch200, segredoDe: () => 'da-env' });
  assertEquals(r.entregues, 1);
});
