import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mocks = vi.hoisted(() => ({ erroDoHistorico: null as { message: string } | null, warning: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => tabela === 'sales_deals'
      ? { update: () => ({ eq: async () => ({ error: null }) }) }
      : { insert: async () => ({ error: mocks.erroDoHistorico }) },
  },
}));
vi.mock('sonner', () => ({ toast: { warning: mocks.warning } }));

import { useAdvanceDealStage } from '@/hooks/crm/useContactCrm360';

function montar() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useAdvanceDealStage('c1'), { wrapper });
}

describe('useAdvanceDealStage', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.erroDoHistorico = null; });

  it('avisa quando a etapa muda mas o histórico não é registrado, sem falhar a mudança', async () => {
    mocks.erroDoHistorico = { message: 'sem permissão' };
    const { result } = montar();
    await act(async () => {
      await result.current.mutateAsync({ dealId: 'd1', nextStageId: 's2', nextStageName: 'Proposta' });
    });
    expect(mocks.warning).toHaveBeenCalledTimes(1);
  });

  it('não avisa quando o histórico é registrado', async () => {
    const { result } = montar();
    await act(async () => {
      await result.current.mutateAsync({ dealId: 'd1', nextStageId: 's2', nextStageName: 'Proposta' });
    });
    expect(mocks.warning).not.toHaveBeenCalled();
  });
});
