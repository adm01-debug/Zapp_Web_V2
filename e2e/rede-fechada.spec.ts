/**
 * A sessão falsa nunca alcança a Supabase de produção (ver fixtures/rede-fechada.ts).
 * Se alguém tirar a trava de `installFakeSession`, estes casos caem.
 */
import { test, expect } from '@playwright/test';
import { json } from './fixtures/mapa-mocks';
import { SUPABASE_URL } from './fixtures/supabase-env';
import { installFakeSession } from './fixtures/talkx-demo';

const PEDIR = async (url: string) => {
  const resposta = await fetch(url, { headers: { apikey: 'x' } });
  return { status: resposta.status, corpo: await resposta.text() };
};

test.describe('Rede fechada com sessão falsa', () => {
  test('o que a spec não simulou para na trava, e o mock dela continua valendo', async ({ page }) => {
    // Registrado ANTES da sessão, como fazem várias specs: a ordem não pode importar.
    await page.route(/\/rest\/v1\/contacts/, (route) => json(route, [{ id: 'da-spec' }]));
    await installFakeSession(page);
    await page.route('**/pagina-vazia', (route) => route.fulfill({ contentType: 'text/html', body: '<p>vazia</p>' }));
    await page.goto('/pagina-vazia');

    const barrado = await page.evaluate(PEDIR, `${SUPABASE_URL}/rest/v1/rpc/get_team_inbox`);
    expect(barrado.status).toBe(401);
    expect(barrado.corpo).toContain('rede real fechada no E2E');
    expect(await page.evaluate(PEDIR, `${SUPABASE_URL}/rest/v1/contacts`)).toEqual({ status: 200, corpo: '[{"id":"da-spec"}]' });
  });

  test('o tempo real também não sai: o canal é aceito pela simulação', async ({ page }) => {
    await installFakeSession(page);
    await page.route('**/pagina-vazia', (route) => route.fulfill({ contentType: 'text/html', body: '<p>vazia</p>' }));
    await page.goto('/pagina-vazia');
    const resposta = await page.evaluate((url) => new Promise<string>((pronto, falhou) => {
      const ws = new WebSocket(url);
      ws.onopen = () => ws.send(JSON.stringify(['1', '1', 'realtime:t', 'phx_join', { config: { postgres_changes: [] } }]));
      ws.onmessage = (evento) => pronto(String(evento.data));
      ws.onerror = () => falhou(new Error('websocket recusado'));
    }), `${SUPABASE_URL.replace('https', 'wss')}/realtime/v1/websocket?apikey=x&vsn=2.0.0`);
    expect(JSON.parse(resposta)).toEqual(['1', '1', 'realtime:t', 'phx_reply', { status: 'ok', response: { postgres_changes: [] } }]);
  });
});
