import { beforeEach, describe, expect, it, vi } from 'vitest';

const banco = vi.hoisted(() => ({
  pedidos: 0,
  linha: { id: 'c1', blocked_at: null, sales_deals: [] } as Record<string, unknown> | null,
  erro: null as { code?: string; message: string } | null,
  segurar: null as Promise<void> | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const cadeia: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'order', 'limit', 'in']) cadeia[m] = () => cadeia;
      cadeia.maybeSingle = async () => {
        banco.pedidos += 1;
        await banco.segurar;
        return { data: banco.linha, error: banco.erro };
      };
      return cadeia;
    },
  },
}));

import { queryClient } from '@/lib/queryClient';
import { fetchQueAnotaGravacoes, gravouDesde } from '@/lib/escritasRecentes';

const URL_BASE = 'https://x.supabase.co';
const gravar = (caminho: string, method = 'PATCH') => fetchQueAnotaGravacoes(`${URL_BASE}${caminho}`, { method });

describe('ficha da conversa', () => {
  let abrirFicha: typeof import('../fichaDaConversa').abrirFicha;
  let daFicha: typeof import('../fichaDaConversa').daFicha;
  const bloqueio = (chave = ['contact-block', 'c1']) => daFicha('c1', ['contacts'], chave, (f) => f.blocked_at);

  beforeEach(async () => {
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')));
    vi.resetModules();
    queryClient.clear();
    Object.assign(banco, { pedidos: 0, linha: { id: 'c1', blocked_at: null, sales_deals: [] }, erro: null, segurar: null });
    ({ abrirFicha, daFicha } = await import('../fichaDaConversa'));
    // Mesmo cliente dos hooks: o módulo recarregado usa a própria instância.
    (await import('@/lib/queryClient')).queryClient.clear();
    return () => { vi.useRealTimers(); vi.unstubAllGlobals(); };
  });

  it('dez consultas da conversa saem de um pedido', async () => {
    abrirFicha('c1');
    const partes = await Promise.all(Array.from({ length: 10 }, (_, i) => bloqueio(['parte', String(i)])));
    expect(partes).toEqual(Array(10).fill({ valor: null }));
    expect(banco.pedidos).toBe(1);
  });

  it('sem conversa aberta por ela, cada consulta segue o próprio caminho', async () => {
    expect(await bloqueio()).toBeNull();
    expect(banco.pedidos).toBe(0);
  });

  it('parte que não veio, lista cortada ou ficha vencida: vai ao banco', async () => {
    abrirFicha('c1');
    expect(await daFicha('c1', ['csat_surveys'], ['x'], (f) => f.csat_surveys)).toBeNull();
    vi.advanceTimersByTime(10_001);
    expect(await bloqueio()).toBeNull();
    expect(banco.pedidos).toBe(1);
  });

  it('releitura da mesma consulta nunca usa a ficha', async () => {
    abrirFicha('c1');
    const { queryClient: cliente } = await import('@/lib/queryClient');
    cliente.setQueryData(['contact-block', 'c1'], null);
    expect(await bloqueio()).toBeNull();
  });

  it.each([
    ['na tabela lida', '/rest/v1/contacts?id=eq.c1', false],
    ['por RPC que grava', '/rest/v1/rpc/set_contact_blocked', false],
    ['por função que grava', '/functions/v1/evolution-api/send-text', false],
    ['em outra tabela', '/rest/v1/messages?contact_id=eq.c1', true],
    ['por RPC só de leitura', '/rest/v1/rpc/delivery_stats', true],
  ])('gravação %s depois da ficha', async (_nome, caminho, aindaVale) => {
    abrirFicha('c1');
    await vi.advanceTimersByTimeAsync(5);
    const { fetchQueAnotaGravacoes: anotar } = await import('@/lib/escritasRecentes');
    await anotar(`${URL_BASE}${caminho}`, { method: 'POST' });
    expect((await bloqueio()) !== null).toBe(aindaVale);
  });

  it('gravação que começa com a ficha ainda em voo também a descarta', async () => {
    let soltar = () => {};
    banco.segurar = new Promise((r) => { soltar = r; });
    abrirFicha('c1');
    const { fetchQueAnotaGravacoes: anotar } = await import('@/lib/escritasRecentes');
    await vi.advanceTimersByTimeAsync(5);
    await anotar(`${URL_BASE}/rest/v1/contacts?id=eq.c1`, { method: 'PATCH' });
    const parte = bloqueio();
    soltar();
    expect(await parte).toBeNull();
  });

  it('aviso de tempo real descarta: mensagem nova, tudo; mudança do contato, só o contato', async () => {
    const { descartarFicha } = await import('../fichaDaConversa');
    const negocios = () => daFicha('c1', ['sales_deals'], ['negocios'], (f) => f.sales_deals);
    abrirFicha('c1');
    await vi.advanceTimersByTimeAsync(5);
    descartarFicha('c2');
    expect(await bloqueio()).toEqual({ valor: null });
    descartarFicha('c1', 'contacts');
    expect(await bloqueio()).toBeNull();
    expect(await negocios()).toEqual({ valor: [] });
    descartarFicha('c1');
    expect(await negocios()).toBeNull();
  });

  it('recusa permanente desliga a leitura conjunta; falha passageira não', async () => {
    banco.erro = { code: '57014', message: 'timeout' };
    abrirFicha('c1');
    expect(await bloqueio()).toBeNull();
    banco.erro = { code: '42501', message: 'permission denied' };
    abrirFicha('c1');
    expect(await bloqueio()).toBeNull();
    const ate = banco.pedidos;
    abrirFicha('c1');
    abrirFicha('c2');
    expect(banco.pedidos).toBe(ate);
  });
});

describe('gravações vistas no transporte', () => {
  it('leitura não conta; gravação conta por tabela e a resposta passa intacta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ok')));
    const antes = Date.now();
    await gravar('/rest/v1/contacts?select=id', 'GET');
    expect(gravouDesde(antes, ['contacts'])).toBe(false);
    expect(await (await gravar('/rest/v1/contacts?id=eq.1')).text()).toBe('ok');
    expect(gravouDesde(antes, ['contacts'])).toBe(true);
    expect(gravouDesde(antes, ['csat_surveys'])).toBe(false);
    vi.unstubAllGlobals();
  });
});
