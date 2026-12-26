/**
 * Autenticação do despachante: env var da edge OU conferência no banco (Vault).
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/despachante-cron.test.ts
 */
import { assertEquals } from 'jsr:@std/assert@1';
import { criarHandlerDespachante, type FilaDeSaida } from './eventos.ts';

const SEGREDO = 'segredo-do-cron-com-mais-de-32-caracteres!!';
const filaVazia: FilaDeSaida = { reservarLote: () => Promise.resolve([]), finalizar: () => Promise.resolve(null) };
const segredoDe = () => undefined;
const post = (token?: string) =>
  new Request('http://x', { method: 'POST', headers: token === undefined ? {} : { 'x-cron-secret': token } });

Deno.test('despachante: só o banco configurado — vale o que o banco aceita', async () => {
  const vistos: string[] = [];
  const h = criarHandlerDespachante({
    segredoCron: undefined,
    validarCron: (t) => { vistos.push(t); return Promise.resolve(t === SEGREDO); },
    fila: filaVazia, segredoDe,
  });
  assertEquals((await h(post(SEGREDO))).status, 200);
  assertEquals((await h(post('errado'))).status, 401);
  assertEquals((await h(post())).status, 401);
  assertEquals(vistos, [SEGREDO, 'errado']); // header vazio nem pergunta ao banco
});

Deno.test('despachante: env var e banco juntos — qualquer um dos dois vale', async () => {
  let perguntas = 0;
  const h = criarHandlerDespachante({
    segredoCron: 'da-env',
    validarCron: (t) => { perguntas++; return Promise.resolve(t === SEGREDO); },
    fila: filaVazia, segredoDe,
  });
  assertEquals((await h(post('da-env'))).status, 200);
  assertEquals(perguntas, 0); // bateu na env: não consulta o banco
  assertEquals((await h(post(SEGREDO))).status, 200);
  assertEquals((await h(post('nenhum'))).status, 401);
});

Deno.test('despachante: banco com erro → 401, nunca abre', async () => {
  const h = criarHandlerDespachante({
    segredoCron: undefined,
    validarCron: () => Promise.reject(new Error('rede')),
    fila: filaVazia, segredoDe,
  });
  assertEquals((await h(post(SEGREDO))).status, 401);
});

Deno.test('despachante: nada configurado → 500 sem_segredo; GET → 405', async () => {
  const h = criarHandlerDespachante({ segredoCron: undefined, fila: filaVazia, segredoDe });
  assertEquals((await h(post(SEGREDO))).status, 500);
  assertEquals((await h(new Request('http://x'))).status, 405);
});
