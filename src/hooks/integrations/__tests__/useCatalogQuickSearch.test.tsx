import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

import { useCatalogQuickSearch } from '../useCatalogQuickSearch';

const buscar = (termo: string) => renderHook(() => useCatalogQuickSearch()).result.current(termo);

describe('useCatalogQuickSearch — produtos no Ctrl+K', () => {
  beforeEach(() => vi.clearAllMocks());

  it('manda o termo dentro de `params` (fora dele o catálogo o descarta) e lê `data`', async () => {
    invoke.mockResolvedValue({
      data: { data: [{ id: 'p1', name: 'Garrafa Térmica', sku: '18737F', sale_price: 12.5, brand: 'X' }], meta: { total: 1 } },
      error: null,
    });
    const itens = await buscar('18737F');
    expect(invoke).toHaveBeenCalledWith('promogifts-catalog', {
      body: { action: 'list_products', params: { search: '18737F', limit: 8, compact: true } },
    });
    expect(itens).toEqual([expect.objectContaining({
      id: 'catalog-p1', title: 'Garrafa Térmica', description: 'SKU 18737F · R$ 12,50', href: '/?view=catalog&product=p1&send=1',
    })]);
  });

  it('erro, resposta sem lista ou termo curto não quebram o atalho', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new Error('fora') }).mockResolvedValueOnce({ data: { error: 'x' }, error: null });
    expect(await buscar('caneta')).toEqual([]);
    expect(await buscar('caneta')).toEqual([]);
    expect(await buscar('c')).toEqual([]);
    expect(invoke).toHaveBeenCalledTimes(2);
  });
});
