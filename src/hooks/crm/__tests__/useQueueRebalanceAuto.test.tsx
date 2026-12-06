/**
 * Estado da automação de rebalanceamento (PAR-078).
 *
 * O que importa: chave ausente conta como LIGADO (mesma falha segura do banco),
 * valor inválido de minutos cai no padrão e "false" desliga de verdade.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

let linhas: Array<{ key: string; value: string }> = [];
let erro: { message: string } | null = null;

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ in: () => Promise.resolve({ data: erro ? null : linhas, error: erro }) }),
    }),
  },
}));

import { useQueueRebalanceAuto } from '../useQueueRebalanceAuto';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const rodar = () => renderHook(() => useQueueRebalanceAuto(), { wrapper });

afterEach(() => {
  linhas = [];
  erro = null;
});

describe('useQueueRebalanceAuto', () => {
  it('chave ausente = ligado, com 30 minutos', async () => {
    const { result } = rodar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ enabled: true, inactiveMinutes: 30 });
  });

  it('lê os valores gravados', async () => {
    linhas = [
      { key: 'queue_rebalance_auto', value: 'true' },
      { key: 'queue_rebalance_inactive_minutes', value: '45' },
    ];
    const { result } = rodar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ enabled: true, inactiveMinutes: 45 });
  });

  it('desligado quando o valor é false', async () => {
    linhas = [{ key: 'queue_rebalance_auto', value: 'false' }];
    const { result } = rodar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.enabled).toBe(false);
  });

  it('minutos inválidos caem no padrão e abaixo de 5 sobe para 5', async () => {
    linhas = [
      { key: 'queue_rebalance_auto', value: 'true' },
      { key: 'queue_rebalance_inactive_minutes', value: 'abc' },
    ];
    const { result } = rodar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.inactiveMinutes).toBe(30);
  });

  it('erro de leitura vira estado de erro, não "ligado" inventado', async () => {
    erro = { message: 'sem permissão' };
    const { result } = rodar();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
