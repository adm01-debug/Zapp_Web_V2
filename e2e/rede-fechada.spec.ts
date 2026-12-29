/**
 * A sessão falsa nunca alcança a Supabase de produção (ver fixtures/rede-fechada.ts).
 * Se alguém tirar a trava de `installFakeSession`, estes casos caem.
 */
import { test, expect, type Page } from '@playwright/test';
import { json } from './fixtures/mapa-mocks';
import { REDE_FECHADA } from './fixtures/rede-fechada';
import { SUPABASE_URL } from './fixtures/supabase-env';
import { installFakeSession } from './fixtures/talkx-demo';

const PEDIR = async (url: string) => {
  const resposta = await fetch(url, { headers: { apikey: 'x' } });
  return { status: resposta.status, corpo: await resposta.text() };
};

async function abrirPaginaVazia(page: Page): Promise<void> {
  await page.route('**/pagina-vazia', (route) => route.fulfill({ contentType: 'text/html', body: '<p>vazia</p>' }));
  await page.goto('/pagina-vazia');
}

test.describe('Rede fechada com sessão falsa', () => {
  test('o mock da spec vale, registrado antes ou depois da sessão', async ({ page }) => {
    await page.route(/\/rest\/v1\/contacts/, (route) => json(route, [{ id: 'antes' }]));
    await installFakeSession(page);
    await page.route(/\/rest\/v1\/messages/, (route) => json(route, [{ id: 'depois' }]));
    await abrirPaginaVazia(page);
    expect(await page.evaluate(PEDIR, `${SUPABASE_URL}/rest/v1/contacts`)).toEqual({ status: 200, corpo: '[{"id":"antes"}]' });
    expect(await page.evaluate(PEDIR, `${SUPABASE_URL}/rest/v1/messages`)).toEqual({ status: 200, corpo: '[{"id":"depois"}]' });
  });

  test('o que ninguém simulou é respondido aqui, com o 401 que a produção daria', async ({ page }) => {
    await installFakeSession(page);
    await abrirPaginaVazia(page);
    for (const caminho of ['/rest/v1/tabela_nova', '/rest/v1/rpc/funcao_nova', '/auth/v1/user', '/storage/v1/object/sign/avatars', '/functions/v1/edge-nova']) {
      const resposta = await page.evaluate(PEDIR, `${SUPABASE_URL}${caminho}`);
      expect(resposta.status, caminho).toBe(401);
      expect(resposta.corpo, caminho).toContain(REDE_FECHADA);
    }
    expect(await page.evaluate(PEDIR, `${SUPABASE_URL}/auth/v1/health`)).toEqual({ status: 200, corpo: JSON.stringify({ description: REDE_FECHADA }) });
    expect(test.info().annotations).toContainEqual({ type: 'pedido barrado', description: 'GET /rest/v1/tabela_nova' });
  });

  test('o tempo real também não sai', async ({ page }) => {
    await installFakeSession(page);
    await abrirPaginaVazia(page);
    const recebeu = await page.evaluate((url) => new Promise<string>((pronto) => {
      const ws = new WebSocket(url);
      ws.onmessage = (evento) => pronto(`mensagem: ${String(evento.data)}`);
      ws.onclose = () => pronto('fechado');
      ws.onopen = () => ws.send(JSON.stringify(['1', '1', 'phoenix', 'heartbeat', {}]));
    }), `${SUPABASE_URL.replace('https', 'wss')}/realtime/v1/websocket?apikey=x&vsn=2.0.0`);
    expect(recebeu).toBe('fechado');
  });
});
