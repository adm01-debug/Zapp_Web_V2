/**
 * Rede fechada para toda spec com sessão FALSA: nada chega à Supabase de produção.
 *
 * Medido em 21 a 26/12/2026: `email-navy-visual.spec.ts` (22 casos em 3 navegadores) e outras
 * specs simulavam parte das rotas e o resto saía para a produção com um token sem assinatura.
 * Cada caso abria um websocket e pedia `get_team_inbox`, `inbox_unread_total`,
 * `rpc_queue_goal_metrics` e `log_audit_event`, tudo recusado com 401 — milhares por dia,
 * no mesmo banco que atende os clientes.
 *
 * A trava fica no CONTEXTO: o Playwright consulta antes as rotas da página (`page.route`),
 * então os mocks de cada spec continuam valendo, em qualquer ordem de registro. O que nenhum
 * deles atende para aqui, com o mesmo 401 que a produção devolvia.
 */
import type { BrowserContext, Page } from '@playwright/test';
import { SUPABASE_URL } from './supabase-env';

export interface EscutaTempoReal {
  topico: string;
  bindings: { id: number; table?: string }[];
  enviar: (evento: string, payload: unknown) => void;
}

interface OpcoesTempoReal {
  aoConectar?: () => void;
  aoEntrar?: (escuta: EscutaTempoReal) => void;
  aoSair?: (escuta: EscutaTempoReal) => void;
}

/** Servidor de tempo real simulado (Phoenix): aceita canal, responde batimento e não envia nada sozinho. */
export async function simularTempoReal(alvo: Page | BrowserContext, opcoes: OpcoesTempoReal = {}): Promise<void> {
  let proximoId = 1;
  await alvo.routeWebSocket((url) => url.pathname.startsWith('/realtime/v1'), (ws) => {
    opcoes.aoConectar?.();
    const doSocket = new Map<string, EscutaTempoReal>();
    ws.onClose(() => { for (const escuta of doSocket.values()) opcoes.aoSair?.(escuta); });
    ws.onMessage((bruta) => {
      if (typeof bruta !== 'string') return;
      const lida = JSON.parse(bruta) as unknown;
      const emLista = Array.isArray(lida);
      const m = emLista
        ? { join_ref: lida[0] as unknown, ref: lida[1] as unknown, topic: String(lida[2]), event: String(lida[3]), payload: lida[4] as unknown }
        : lida as { join_ref?: unknown; ref: unknown; topic: string; event: string; payload: unknown };
      const mandar = (topic: string, event: string, payload: unknown, ref: unknown = null, joinRef: unknown = null) =>
        ws.send(JSON.stringify(emLista ? [joinRef, ref, topic, event, payload] : { topic, event, payload, ref, join_ref: joinRef }));
      let resposta: unknown = {};
      if (m.event === 'phx_join') {
        const config = (m.payload as { config?: { postgres_changes?: Record<string, unknown>[] } }).config;
        const bindings = (config?.postgres_changes ?? []).map((b) => ({ ...b, id: proximoId++ }));
        const escuta: EscutaTempoReal = { topico: m.topic, bindings, enviar: (evento, payload) => mandar(m.topic, evento, payload) };
        doSocket.set(m.topic, escuta);
        opcoes.aoEntrar?.(escuta);
        resposta = { postgres_changes: bindings };
      } else if (m.event === 'phx_leave') {
        const escuta = doSocket.get(m.topic);
        if (escuta) { opcoes.aoSair?.(escuta); doSocket.delete(m.topic); }
      }
      mandar(m.topic, 'phx_reply', { status: 'ok', response: resposta }, m.ref, m.join_ref);
      if (m.event === 'phx_join') {
        mandar(m.topic, 'system', { status: 'ok', extension: 'postgres_changes', message: 'Subscribed to PostgreSQL', channel: m.topic.replace('realtime:', '') });
      }
    });
  });
}

const contextosFechados = new WeakSet<BrowserContext>();

/** Barra todo pedido à Supabase que a spec não simulou. Chamada por `installFakeSession`. */
export async function fecharRedeReal(context: BrowserContext): Promise<void> {
  if (contextosFechados.has(context)) return;
  contextosFechados.add(context);
  await context.route((url) => url.origin === SUPABASE_URL, (route) => {
    // A sonda de conectividade só quer saber se alguém respondeu.
    const saude = new URL(route.request().url()).pathname === '/auth/v1/health';
    return route.fulfill({
      status: saude ? 200 : 401,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(saude ? {} : { code: 'PGRST301', message: 'rede real fechada no E2E', details: null, hint: null }),
    });
  });
  await simularTempoReal(context);
}
