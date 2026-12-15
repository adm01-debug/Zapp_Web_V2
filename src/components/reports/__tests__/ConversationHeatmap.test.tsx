import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args), from: (...args: unknown[]) => mockFrom(...args) },
}));

import { ConversationHeatmap } from '../ConversationHeatmap';

describe('ConversationHeatmap — acessibilidade do filtro (N-091)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: [], error: null });
  });

  it('getByRole acha o combobox Período pelo nome acessível', async () => {
    render(<ConversationHeatmap />, { wrapper: TestQueryWrapper });
    expect(screen.getByRole('combobox', { name: 'Período' })).toBeInTheDocument();
  });

  it('axe button-name zerado no filtro de período', async () => {
    const { container } = render(<ConversationHeatmap />, { wrapper: TestQueryWrapper });
    expect(await axe(container)).toHaveNoViolations();
  });
});
