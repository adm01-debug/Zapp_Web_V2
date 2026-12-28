/**
 * Rede fechada para toda spec com sessão FALSA: nada chega à Supabase de produção.
 *
 * Medido em 22/12/2026, nos registros da produção: 129.614 pedidos do dia vieram de `localhost:5173`,
 * mais da metade do total. Parte das specs simulava só algumas rotas, e o resto saía com um token sem
 * assinatura. Voltava tudo 401, e cada caso ainda abria um websocket no mesmo banco que atende os
 * clientes.
 *
 * A resposta aqui é a que a produção já dava a esse token: 401, e 200 na sonda de saúde. A spec não vê
 * diferença; só o pedido deixa de sair. A trava fica no CONTEXTO: o Playwright consulta antes as rotas da página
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
    const { pathname } = new URL(route.request().url());
    const saude = pathname === '/auth/v1/health';
    const pedido = `${route.request().method()} ${pathname}`;
    await route.fulfill({
      status: saude ? 200 : 401,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(saude ? { description: REDE_FECHADA } : { code: 'PGRST301', message: REDE_FECHADA, details: null, hint: null }),
    }).catch(() => undefined); // página fechada no meio do pedido
    if (anotados.has(pedido)) return;
    anotados.add(pedido);
    // Aparece no relatório de quem for simular o pedido na spec.
    annotations.push({ type: 'pedido barrado', description: pedido });
  });
}
