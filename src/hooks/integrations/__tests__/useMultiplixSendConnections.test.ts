/**
 * F60 — conexões que o compositor do Multiplix oferece. Prova: fixture do E2E
 * nunca aparece; staff vê todas; os demais veem conexão sem fila ou ligada a uma
 * fila da qual são membros ativos (mesma regra do envio 1:1).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  isStaff: false,
}));

function builder(table: string) {
  const result = () => {
    const rows = h.tables[table] ?? [];
    return { data: table === 'profiles' ? rows[0] ?? null : rows, error: null };
  };
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'in']) b[m] = () => b;
  b.maybeSingle = () => Promise.resolve(result());
  b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result()).then(resolve);
  return b;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } }, error: null }) },
    from: (table: string) => builder(table),
    rpc: () => Promise.resolve({ data: h.isStaff, error: null }),
  },
}));

import { fetchMultiplixSendConnections } from '../useMultiplixSendConnections';

const CONNS = [
  { id: 'livre', name: 'Livre', instance_id: 'i1', capabilities: {} },
  { id: 'vendas', name: 'Vendas', instance_id: 'i2', capabilities: { max_chars: 1000 } },
  { id: 'suporte', name: 'Suporte', instance_id: 'i3', capabilities: null },
  { id: 'e2e', name: '[E2E] Conexão WhatsApp Teste', instance_id: 'E2E_FIXTURE', capabilities: {} },
];

beforeEach(() => {
  h.isStaff = false;
  h.tables = {
    whatsapp_connections: CONNS,
    whatsapp_connection_queues: [
      { whatsapp_connection_id: 'vendas', queue_id: 'q-vendas' },
      { whatsapp_connection_id: 'suporte', queue_id: 'q-suporte' },
    ],
    profiles: [{ id: 'p1' }],
    queue_members: [
      { queue_id: 'q-vendas', is_active: true },
      { queue_id: 'q-suporte', is_active: false },
    ],
  };
});

describe('fetchMultiplixSendConnections', () => {
  it('não-staff: conexão sem fila + fila em que é membro ativo; nunca a fixture E2E', async () => {
    const out = await fetchMultiplixSendConnections();
    expect(out.map((c) => c.id)).toEqual(['livre', 'vendas']);
    expect(out[1].capabilities).toEqual({ max_chars: 1000 });
  });

  it('staff vê todas as conectadas (menos a fixture) e capabilities nula vira {}', async () => {
    h.isStaff = true;
    const out = await fetchMultiplixSendConnections();
    expect(out.map((c) => c.id)).toEqual(['livre', 'vendas', 'suporte']);
    expect(out[2].capabilities).toEqual({});
  });
});
