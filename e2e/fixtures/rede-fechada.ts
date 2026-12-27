/**
 * Rede fechada para toda spec com sessão FALSA: nada chega à Supabase de produção.
 *
 * Medido em 21 e 22/12/2026: `email-navy-visual.spec.ts` (31 casos em 3 navegadores) e outras
 * specs simulavam parte das rotas e o resto saía para a produção com um token sem assinatura.
 * Cada caso abria um websocket e pedia `get_team_inbox`, `inbox_unread_total`,
 * `rpc_queue_goal_metrics` e `log_audit_event`, tudo recusado com 401. Era a maior parte dos
 * pedidos de navegador do dia, no mesmo banco que atende os clientes.
 *
 * A trava fica no CONTEXTO: o Playwright consulta antes as rotas da página (`page.route`),
 * então os mocks de cada spec continuam valendo, em qualquer ordem de registro. O que nenhum
 * deles atende para aqui: chamada conhecida do shell recebe resposta vazia; qualquer outra é
 * pedido que escapou e REPROVA o teste, com o endereço na mensagem.
 */
import { appendFileSync } from 'node:fs';
import { expect, type BrowserContext, type Page } from '@playwright/test';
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

/**
 * O que o shell pede em QUALQUER tela logada e as specs não costumam simular. Resposta vazia,
 * como a de um usuário sem dados. Spec que precisa de outro valor registra o próprio `page.route`.
 */
const SHELL: Record<string, unknown> = {
  '/auth/v1/health': {},
  '/rest/v1/rpc/get_team_inbox': [],
  '/rest/v1/rpc/inbox_unread_total': 0,
  '/rest/v1/rpc/rpc_queue_goal_metrics': [],
  '/rest/v1/rpc/log_audit_event': null,
  '/rest/v1/rpc/evaluate_feature_flags': [],
};

/** `REDE_FECHADA_REGISTRO=<arquivo>`: uma linha por pedido que iria à produção (para medir a carga evitada). */
function registrar(pedido: string): void {
  if (process.env.REDE_FECHADA_REGISTRO) appendFileSync(process.env.REDE_FECHADA_REGISTRO, `${pedido}\n`);
}

const contextosFechados = new WeakSet<BrowserContext>();

/** Barra todo pedido a qualquer projeto Supabase que a spec não simulou. Chamada por `installFakeSession`. */
export async function fecharRedeReal(context: BrowserContext): Promise<void> {
  if (contextosFechados.has(context)) return;
  contextosFechados.add(context);
  const jaAvisados = new Set<string>();
  await context.route((url) => url.origin === SUPABASE_URL || url.hostname.endsWith('.supabase.co'), async (route) => {
    const { pathname, origin } = new URL(route.request().url());
    const conhecido = origin === SUPABASE_URL && pathname in SHELL;
    await route.fulfill({
      status: conhecido ? 200 : 401,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(conhecido ? SHELL[pathname] : { code: 'PGRST301', message: 'rede real fechada no E2E', details: null, hint: null }),
    }).catch(() => undefined); // página fechada no meio do pedido
    const pedido = `${route.request().method()} ${origin}${pathname}`;
    registrar(pedido);
    if (conhecido || jaAvisados.has(pedido)) return;
    jaAvisados.add(pedido);
    expect.soft(pedido, `pedido escapou da simulação e foi barrado: ${pedido}. Simule com page.route na spec.`).toBe('simulado');
  });
  await simularTempoReal(context, { aoConectar: () => registrar('WEBSOCKET /realtime/v1') });
}
