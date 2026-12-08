import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const h = vi.hoisted(() => ({ rpc: vi.fn(), chamadas: [] as Array<{ nome: string; params: unknown }> }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (nome: string, params: unknown) => {
      h.chamadas.push({ nome, params });
      return h.rpc();
    },
  },
}));

import {
  useContactCrmAttributes,
  mapContactCrmAttributes,
  semConteudo,
} from '../useContactCrmAttributes';

const LINHA = {
  contact_id: '11111111-1111-4111-8111-111111111111',
  company: 'Promo Brindes',
  city: 'Goiânia',
  state: 'GO',
  owner_id: null,
  seller_name: 'Marcos',
  relationship_stage: 'cliente',
  relationship_score: 78,
  crm_sentiment: 'positivo',
  lead_source: 'indicação',
  last_purchase_at: '2026-11-20T15:00:00+00:00',
  orders_count: 12,
  total_spent: 48500.5,
  avg_ticket: 4041.71,
  rfm_recency_days: 16,
  rfm_frequency: 4,
  rfm_monetary: 5,
  rfm_segment: 'campeão',
  updated_at: '2026-12-05T10:00:00+00:00',
};

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  h.rpc.mockReset();
  h.chamadas.length = 0;
  h.rpc.mockResolvedValue({ data: [LINHA], error: null });
});

describe('useContactCrmAttributes', () => {
  it('chama talkx_contact_attributes_batch com o id do contato', async () => {
    const { result } = renderHook(() => useContactCrmAttributes(LINHA.contact_id), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.chamadas[0]).toEqual({
      nome: 'talkx_contact_attributes_batch',
      params: { p_contact_ids: [LINHA.contact_id] },
    });
    expect(result.current.data?.company).toBe('Promo Brindes');
    expect(result.current.data?.ordersCount).toBe(12);
    expect(result.current.data?.totalSpent).toBe(48500.5);
  });

  it('zero linhas (sem projeção ou escondido pela RLS) vira nulo, não erro', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useContactCrmAttributes(LINHA.contact_id), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it('erro da RPC vira estado de erro', async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error('permission denied') });

    const { result } = renderHook(() => useContactCrmAttributes(LINHA.contact_id), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as Error).message).toBe('permission denied');
  });

  it('sem contato não chama a RPC', () => {
    renderHook(() => useContactCrmAttributes(null), { wrapper });

    expect(h.chamadas).toHaveLength(0);
  });
});

describe('mapContactCrmAttributes', () => {
  it('numéricos em texto são lidos como número', () => {
    const mapeado = mapContactCrmAttributes({ ...LINHA, orders_count: '12', total_spent: '48500.50' });
    expect(mapeado?.ordersCount).toBe(12);
    expect(mapeado?.totalSpent).toBe(48500.5);
  });

  it('ticket médio ausente continua ausente (nunca 0)', () => {
    expect(mapContactCrmAttributes({ ...LINHA, avg_ticket: null })?.avgTicket).toBeNull();
  });

  it('linha sem contact_id é descartada', () => {
    expect(mapContactCrmAttributes({ ...LINHA, contact_id: null })).toBeNull();
  });

  it('texto vazio não vira rótulo em branco na tela', () => {
    const mapeado = mapContactCrmAttributes({ ...LINHA, company: '   ', rfm_segment: '' });
    expect(mapeado?.company).toBeNull();
    expect(mapeado?.rfmSegment).toBeNull();
  });
});

describe('semConteudo', () => {
  it('projeção existente mas vazia conta como sem conteúdo', () => {
    const vazio = mapContactCrmAttributes({
      contact_id: LINHA.contact_id,
      orders_count: 0,
      total_spent: 0,
    });
    expect(semConteudo(vazio)).toBe(true);
  });

  it('contato com compra tem conteúdo', () => {
    expect(semConteudo(mapContactCrmAttributes(LINHA))).toBe(false);
  });
});
