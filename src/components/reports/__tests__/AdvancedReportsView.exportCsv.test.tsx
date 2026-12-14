import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// L-03 — `getExportData()` era montado por `useReportsData` e nenhuma tela consumia:
// o relatório não saía do app. Este teste prova que o botão existe, fica habilitado
// com dados e dispara um download com conteúdo CSV.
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

describe('AdvancedReportsView — exportar CSV (L-03)', () => {
  let criados: Blob[] = [];

  beforeEach(() => {
    criados = [];
    h.state.rows = [
      { id: 'm1', created_at: hoje, sender: 'agent', agent_id: null },
      { id: 'm2', created_at: hoje, sender: 'contact', agent_id: null },
    ];
    URL.createObjectURL = vi.fn((blob: Blob) => { criados.push(blob); return 'blob:teste'; });
    URL.revokeObjectURL = vi.fn();
    HTMLAnchorElement.prototype.click = vi.fn();
  });

  it('tem o botão e baixa um CSV com cabeçalho e contagem do dia', async () => {
    renderView();

    const botao = await screen.findByRole('button', { name: /Exportar relatório em CSV/i });
    await waitFor(() => expect(botao).toBeEnabled());

    fireEvent.click(botao);

    await waitFor(() => expect(criados.length).toBe(1));
    // `Blob.text()` decodifica UTF-8 e descarta o BOM; confere os bytes crus.
    const bytes = new Uint8Array(await criados[0].arrayBuffer());
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const texto = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
    expect(texto).toContain('Data;Enviadas;Recebidas;Total');
    expect(texto).toMatch(/;\d+;\d+;\d+/);
  });

  it('não baixa quando o período está carregando', async () => {
    h.state.rows = [];
    renderView();
    const botao = await screen.findByRole('button', { name: /Exportar relatório em CSV/i });
    expect(botao).toBeDisabled();
  });
});
