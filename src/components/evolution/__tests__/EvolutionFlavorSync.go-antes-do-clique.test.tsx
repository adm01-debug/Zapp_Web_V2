import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * E43 — em cada aba nova, o primeiro clique nos botões que a Evolution GO não
 * tem ainda dava erro antes de eles sumirem: a marca `notSupported` só nascia
 * depois da resposta da Edge. O flavor é decisão de deploy e a Edge o anuncia;
 * o componente marca as ações antes de qualquer tela consultar.
 */
const f = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: f.invoke } },
}));

import { EvolutionFlavorSync } from '@/components/evolution/EvolutionFlavorSync';
import { ACOES_INDISPONIVEIS_NO_GO } from '@/hooks/evolution/acaoIndisponivelNoGo';
import {
  __resetUnsupportedForTests,
  useIsUnsupported,
} from '@/hooks/evolution/useUnsupportedActions';
import { renderHook } from '@testing-library/react';

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <EvolutionFlavorSync />
    </QueryClientProvider>,
  );
}

describe('EvolutionFlavorSync — marca as ações ausentes na GO antes do clique', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    __resetUnsupportedForTests();
  });

  it('provedor GO marca TODAS as ações indisponíveis sem nenhum clique', async () => {
    f.invoke.mockResolvedValue({ data: { until: null, active: false, flavor: 'go' }, error: null });

    montar();
    // A marca é observável no sessionStorage (mesma chave do hook).
    await waitFor(() => {
      const salvas = JSON.parse(sessionStorage.getItem('zapp:evolution-acoes-nao-suportadas') ?? '[]') as string[];
      expect(salvas.sort()).toEqual([...ACOES_INDISPONIVEIS_NO_GO].sort());
    });

    const { result } = renderHook(() => ({
      template: useIsUnsupported('send-template'),
      config: useIsUnsupported('get-settings'),
      presence: useIsUnsupported('set-presence'),
    }));
    expect(result.current).toEqual({ template: true, config: true, presence: true });
  });

  it('provedor v2 não marca nada', async () => {
    f.invoke.mockResolvedValue({ data: { until: null, active: false, flavor: 'v2' }, error: null });

    montar();
    await waitFor(() => expect(f.invoke).toHaveBeenCalled());

    const { result } = renderHook(() => useIsUnsupported('send-template'));
    expect(result.current).toBe(false);
  });

  it('resposta sem flavor (edge antiga ou erro de transporte) não marca nada', async () => {
    f.invoke.mockResolvedValue({ data: { until: null, active: false }, error: null });

    montar();
    await waitFor(() => expect(f.invoke).toHaveBeenCalled());

    const { result } = renderHook(() => useIsUnsupported('set-presence'));
    expect(result.current).toBe(false);
  });

  it('falha da chamada não quebra a tela nem marca ação', async () => {
    f.invoke.mockRejectedValue(new Error('offline'));

    montar();
    await waitFor(() => expect(f.invoke).toHaveBeenCalled());

    const { result } = renderHook(() => useIsUnsupported('invite-info'));
    expect(result.current).toBe(false);
  });
});