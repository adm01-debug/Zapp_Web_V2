import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// Audit ZAPP-24: o bot?o "Exportar relat?rio em CSV" saiu -- nenhum relat?rio
// sai do sistema (ordem "proibido exportar"). Este teste impede o bot?o de voltar
// e garante que nada ? baixado ao abrir a tela.
const h = vi.hoisted(() => {
  const state = { rows: [] as Record<string, unknown>[] };
  function makeQuery() {
    const q: Record<string, unknown> = {
      select: () => q,
      gte: () => q,
      lte: () => q,
      eq: () => q,
      order: () => q,
      range: (from: number, to: number) =>
        Promise.resolve({ data: state.rows.slice(from, to + 1), error: null }),
    };
    return q;
  }
  return { state, makeQuery };
});
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => h.makeQuery() },
}));
vi.mock('@/hooks/crm/useAgents', () => ({ useAgents: () => ({ agents: [] }) }));
import { AdvancedReportsView } from '../AdvancedReportsView';
const hoje = new Date().toISOString();
function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdvancedReportsView />
    </QueryClientProvider>,
  );
}
describe('AdvancedReportsView ? sem exporta??o (ZAPP-24)', () => {
  beforeEach(() => {
    h.state.rows = [
      { id: 'm1', created_at: hoje, sender: 'agent', agent_id: null },
      { id: 'm2', created_at: hoje, sender: 'contact', agent_id: null },
    ];
    URL.createObjectURL = vi.fn(() => 'blob:teste');
    URL.revokeObjectURL = vi.fn();
  });
  it('n?o tem bot?o de exportar CSV', async () => {
    renderView();
    expect(await screen.findByText(/Relat/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Exportar/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /CSV/i })).toBeNull();
  });
  it('n?o dispara download nenhum ao abrir a tela', async () => {
    renderView();
    await screen.findByText(/Relat/i);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
