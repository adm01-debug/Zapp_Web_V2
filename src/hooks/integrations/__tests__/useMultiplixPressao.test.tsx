/**
 * EVO-2 — pressão de contato unificada.
 *
 * A regra é do servidor; aqui se trava o CONTRATO do hook: sem empresa não
 * consulta, o retorno cru da RPC vira número de verdade (bigint chega como
 * string) e o texto do alerta distingue marketing de operacional.
 */
import { describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import {
  acionadasNaJanela,
  descreverPressao,
  useMultiplixPressao,
} from '@/hooks/integrations/useMultiplixPressao';

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('useMultiplixPressao', () => {
  it('seleção vazia não consulta o servidor', () => {
    rpc.mockReset();
    renderHook(() => useMultiplixPressao([]), { wrapper: montar() });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('normaliza o retorno da RPC (bigint vem como string)', async () => {
    rpc.mockReset();
    rpc.mockResolvedValue({
      data: [
        {
          company_id: 'c1',
          empresa: 'ACME',
          acionamentos: '2',
          ultimo_acionamento: '2026-12-01T10:00:00Z',
          origens: ['campanha', 'multiplix'],
          canal_marketing: '1',
          canal_operacional: '1',
          em_conversa: true,
        },
      ],
      error: null,
    });

    const { result } = renderHook(() => useMultiplixPressao(['c1', 'c1']), { wrapper: montar() });
    await waitFor(() => expect(result.current.data).toHaveLength(1));

    expect(rpc).toHaveBeenCalledWith('multiplix_pressao_de_contato', {
      p_company_ids: ['c1'],
      p_dias: 30,
    });
    expect(result.current.data?.[0]).toMatchObject({
      acionamentos: 2,
      canal_marketing: 1,
      canal_operacional: 1,
      origens: ['campanha', 'multiplix'],
      em_conversa: true,
    });
  });

  it('só as empresas acionadas entram no alerta', () => {
    const rows = [
      { company_id: 'a', empresa: 'A', acionamentos: 0, ultimo_acionamento: null, origens: [], canal_marketing: 0, canal_operacional: 0, em_conversa: false },
      { company_id: 'b', empresa: 'B', acionamentos: 1, ultimo_acionamento: null, origens: ['multiplix'], canal_marketing: 0, canal_operacional: 1, em_conversa: false },
    ];
    expect(acionadasNaJanela(rows).map((r) => r.company_id)).toEqual(['b']);
  });

  it('o texto diz a frequência, os canais e separa marketing de operacional', () => {
    const texto = descreverPressao({
      company_id: 'c1',
      empresa: 'ACME',
      acionamentos: 2,
      ultimo_acionamento: null,
      origens: ['campanha', 'multiplix'],
      canal_marketing: 1,
      canal_operacional: 1,
      em_conversa: true,
    });
    expect(texto).toContain('2 vezes');
    expect(texto).toContain('campanha e Multiplix');
    expect(texto).toContain('1 de marketing');
    expect(texto).toContain('conversa em andamento');
  });
});
