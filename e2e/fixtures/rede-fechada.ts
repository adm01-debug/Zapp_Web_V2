/**
 * Rede fechada para toda spec com sessão FALSA: nada chega à Supabase de produção.
 *
 * Medido em 21 e 22/12/2026: parte das specs simulava só algumas rotas, e o resto saía para a produção
 * com um token sem assinatura. Voltava tudo 401, mas cada caso abria um websocket e gastava conexão no
 * mesmo banco que atende os clientes.
 *
 * A resposta aqui é a que a produção já dava a esse token: 401. A spec não vê diferença; só o pedido
 * deixa de sair. A trava fica no CONTEXTO: o Playwright consulta antes as rotas da página
 * (`page.route`), então os mocks de cada spec continuam valendo, em qualquer ordem de registro.
 */
import { test, type BrowserContext } from '@playwright/test';

export const REDE_FECHADA = 'rede real fechada no E2E';

const contextosFechados = new WeakSet<BrowserContext>();

/** Barra tudo o que a spec não simulou, em qualquer projeto Supabase. Chamada por `installFakeSession`. */
export async function fecharRedeReal(context: BrowserContext): Promise<void> {
  if (contextosFechados.has(context)) return;
  contextosFechados.add(context);
  await context.routeWebSocket((url) => url.hostname.endsWith('.supabase.co'), (ws) => ws.close());
  const anotados = new Set<string>();
  const { annotations } = test.info();
  await context.route((url) => url.hostname.endsWith('.supabase.co'), async (route) => {
    const pedido = `${route.request().method()} ${new URL(route.request().url()).pathname}`;
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ code: 'PGRST301', message: REDE_FECHADA, details: null, hint: null }),
    }).catch(() => undefined); // página fechada no meio do pedido
    if (anotados.has(pedido)) return;
    anotados.add(pedido);
    // Aparece no relatório de quem for simular o pedido na spec.
    annotations.push({ type: 'pedido barrado', description: pedido });
  });
}
