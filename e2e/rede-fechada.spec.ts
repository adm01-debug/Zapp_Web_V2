/**
 * A sessão falsa nunca alcança a Supabase de produção (ver fixtures/rede-fechada.ts).
 * Se alguém tirar a trava de `installFakeSession`, estes casos caem.
 */
import { test, expect, type Page } from '@playwright/test';
import { json } from './fixtures/mapa-mocks';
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
  test('o mock da spec vale, registrado antes ou depois, e o shell conhecido responde vazio', async ({ page }) => {
    await page.route(/\/rest\/v1\/contacts/, (route) => json(route, [{ id: 'antes' }]));
    await installFakeSession(page);
    await page.route(/\/rest\/v1\/messages/, (route) => json(route, [{ id: 'depois' }]));
    await abrirPaginaVazia(page);
    expect(await page.evaluate(PEDIR, `${SUPABASE_URL}/rest/v1/contacts`)).toEqual({ status: 200, corpo: '[{"id":"antes"}]' });
    expect(await page.evaluate(PEDIR, `${SUPABASE_URL}/rest/v1/messages`)).toEqual({ status: 200, corpo: '[{"id":"depois"}]' });
    expect(await page.evaluate(PEDIR, `${SUPABASE_URL}/rest/v1/rpc/get_team_inbox`)).toEqual({ status: 200, corpo: '[]' });
  });

  for (const caminho of ['/rest/v1/tabela_nova', '/rest/v1/rpc/funcao_nova', '/auth/v1/token', '/storage/v1/object/sign/avatars', '/functions/v1/edge-nova']) {
    test(`pedido sem simulação reprova o teste: ${caminho}`, async ({ page }) => {
      test.fail(true, 'o esperado é a trava reprovar este caso');
      await installFakeSession(page);
      await abrirPaginaVazia(page);
      await page.evaluate(PEDIR, `${SUPABASE_URL}${caminho}`);
    });
  }

  test('o tempo real também não sai: o canal é aceito pela simulação', async ({ page }) => {
    await installFakeSession(page);
    await abrirPaginaVazia(page);
    const resposta = await page.evaluate((url) => new Promise<string>((pronto, falhou) => {
      const ws = new WebSocket(url);
      ws.onopen = () => ws.send(JSON.stringify(['1', '1', 'realtime:t', 'phx_join', { config: { postgres_changes: [] } }]));
      ws.onmessage = (evento) => pronto(String(evento.data));
      ws.onerror = () => falhou(new Error('websocket recusado'));
    }), `${SUPABASE_URL.replace('https', 'wss')}/realtime/v1/websocket?apikey=x&vsn=2.0.0`);
    expect(JSON.parse(resposta)).toEqual(['1', '1', 'realtime:t', 'phx_reply', { status: 'ok', response: { postgres_changes: [] } }]);
  });
});
