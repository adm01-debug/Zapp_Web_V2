import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

// R3-QA + DASH-035 — o "Total" do heatmap já subcontava quando o período passava de
// 1 000 mensagens (a leitura não paginava). A paginação resolveu o sintoma, mas
// ainda trazia o período inteiro para o navegador; agora a contagem por dia vem
// agregada do banco (`messages_daily_counts`), com uma linha por dia.
const h = vi.hoisted(() => {
  const state = { porDia: [] as Array<{ dia: string; total: number }>, rpcCalls: [] as unknown[][] };

  const rpc = (fn: string, args: unknown) => {
    state.rpcCalls.push([fn, args]);
    return Promise.resolve({ data: state.porDia, error: null });
  };

  return { state, rpc };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => h.rpc(fn, args),
    // Nenhuma leitura de linhas cruas pode acontecer no heatmap depois do DASH-035.
    from: () => { throw new Error('heatmap não deve ler `messages` linha a linha'); },
  },
}));

import { ActivityHeatmap } from '../ActivityHeatmap';

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    motion: {
      div: React.forwardRef((props: Record<string, unknown>, ref: unknown) => {
        const { whileHover, whileTap, initial, animate, exit, transition, variants, ...rest } = props;
        return React.createElement('div', { ...rest, ref });
      }),
    },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
    useReducedMotion: vi.fn(() => null),
  };
});

function diaLocal(deslocamento: number) {
  const d = new Date();
  d.setDate(d.getDate() - deslocamento);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('ActivityHeatmap — contagem agregada no banco (DASH-035)', () => {
  beforeEach(() => {
    h.state.porDia = [];
    h.state.rpcCalls = [];
  });

  it('período com mais de 1 000 mensagens conta todas: o total vem do banco, sem teto de página', async () => {
    // 1 200 mensagens concentradas em dois dias — muito acima do que uma página do
    // PostgREST devolveria, mas só duas linhas para a função.
    h.state.porDia = [
      { dia: diaLocal(0), total: 900 },
      { dia: diaLocal(1), total: 300 },
    ];

    render(<ActivityHeatmap />, { wrapper: TestQueryWrapper });

    await waitFor(() => {
      expect(screen.getByText((1200).toLocaleString())).toBeInTheDocument();
    });
    expect(h.state.rpcCalls[0][0]).toBe('messages_daily_counts');
  });

  it('um único dia acima de 1 000 mensagens não perde contagem nem satura o nível', async () => {
    h.state.porDia = [{ dia: diaLocal(0), total: 5000 }];

    render(<ActivityHeatmap />, { wrapper: TestQueryWrapper });

    await waitFor(() => {
      expect(screen.getByText((5000).toLocaleString())).toBeInTheDocument();
    });
  });

  it('sem atividade no período, o total é zero sem erro', async () => {
    h.state.porDia = [];

    render(<ActivityHeatmap />, { wrapper: TestQueryWrapper });

    await waitFor(() => {
      // Dois contadores podem marcar 0 (Total e outro): escopo na linha "Total:".
      const rotulo = screen.getByText('Total:');
      expect(rotulo.parentElement).toHaveTextContent(/Total:\s*0$/);
    });
  });
});
