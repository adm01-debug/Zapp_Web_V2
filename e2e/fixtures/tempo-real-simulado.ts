import type { BrowserContext, Page } from '@playwright/test';

/**
 * Servidor de tempo real simulado, para as specs que precisam receber eventos do banco ou
 * contar conexões. As demais ficam com a trava de `rede-fechada.ts`, que só recusa o websocket.
 */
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
