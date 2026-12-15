/**
 * F75 — públicos salvos do Multiplix. Prova: (1) salvar manda o payload certo
 * para `static_list` e `rule`; (2) aplicar manda as exclusões e devolve os
 * company_ids únicos; (3) erro de leitura não vira lista vazia; (4) sem papel de
 * staff o botão "Salvar público" não aparece.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({
  saved: { data: { audiences: [] as unknown[], canSave: true } as unknown, isLoading: false, isError: false, refetch: vi.fn() },
  save: vi.fn(),
  apply: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('@/hooks/integrations/useMultiplixSavedAudiences', () => ({
  MULTIPLIX_SAVED_AUDIENCES_KEY: ['multiplix-saved-audiences'],
  useMultiplixSavedAudiences: () => h.saved,
}));
vi.mock('@/hooks/integrations/useMultiplixDispatches', () => ({
  MultiplixDispatchEdgeError: class extends Error { code = ''; },
  useMultiplixAudienceSave: () => ({ mutateAsync: h.save, isPending: false }),
  useMultiplixAudienceApply: () => ({ mutateAsync: h.apply, isPending: false }),
}));

import { toast } from 'sonner';
import { MultiplixSavedAudiences } from '../MultiplixSavedAudiences';

const AUD = { id: 'a1', name: 'Fornecedores SP', kind: 'rule', updated_at: '2026-11-30T10:00:00Z' };

function renderIt(props: Partial<React.ComponentProps<typeof MultiplixSavedAudiences>> = {}) {
  const onApply = vi.fn();
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <MultiplixSavedAudiences
        ruleFilters={{ roles: ['fornecedor'], uf: 'SP' }}
        selectedIds={['c1', 'c2']}
        excludedIds={['c9']}
        onApply={onApply}
        {...props}
      />
    </QueryClientProvider>,
  );
  return onApply;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.saved = { data: { audiences: [AUD], canSave: true }, isLoading: false, isError: false, refetch: vi.fn() };
  h.save.mockResolvedValue({ id: 'a2', name: 'Minha lista', kind: 'static_list', member_count: 2 });
  h.apply.mockResolvedValue({
    recipients: [
      { company_id: 'c3', contact_id: 'p1' },
      { company_id: 'c3', contact_id: 'p2' },
      { company_id: 'c4', contact_id: null },
    ],
  });
});

describe('MultiplixSavedAudiences', () => {
  it('aplicar manda as exclusões e devolve os company_ids únicos', async () => {
    const onApply = renderIt();
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar público Fornecedores SP' }));
    await waitFor(() => expect(onApply).toHaveBeenCalledWith(['c3', 'c4']));
    expect(h.apply).toHaveBeenCalledWith({ audienceId: 'a1', exclude: { companyIds: ['c9'] } });
  });

  it('salvar como lista manda as empresas marcadas; como regra, os filtros', async () => {
    renderIt();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar público' }));
    fireEvent.change(screen.getByLabelText('Nome do público'), { target: { value: 'Minha lista' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(h.save).toHaveBeenCalledWith({
      name: 'Minha lista', kind: 'static_list', members: { companyIds: ['c1', 'c2'] },
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar público' }));
    fireEvent.change(screen.getByLabelText('Nome do público'), { target: { value: 'Regra SP' } });
    fireEvent.click(screen.getByLabelText('Regra (filtros da busca)'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(h.save).toHaveBeenLastCalledWith({
      name: 'Regra SP', kind: 'rule', definition: { roles: ['fornecedor'], uf: 'SP' },
    }));
  });

  it('regra sem filtro não deixa salvar', () => {
    renderIt({ ruleFilters: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar público' }));
    fireEvent.change(screen.getByLabelText('Nome do público'), { target: { value: 'X' } });
    fireEvent.click(screen.getByLabelText('Regra (filtros da busca)'));
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('erro de leitura não vira lista vazia', () => {
    h.saved = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() };
    renderIt();
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar os públicos salvos.');
    expect(screen.queryByText('Nenhum público salvo ainda.')).not.toBeInTheDocument();
  });

  it('sem papel de staff não mostra "Salvar público"; vazio mostra o estado vazio', () => {
    h.saved = { data: { audiences: [], canSave: false }, isLoading: false, isError: false, refetch: vi.fn() };
    renderIt();
    expect(screen.queryByRole('button', { name: 'Salvar público' })).not.toBeInTheDocument();
    expect(screen.getByText('Nenhum público salvo ainda.')).toBeInTheDocument();
  });

  it('falha ao aplicar vira aviso e não mexe na seleção', async () => {
    h.apply.mockRejectedValue(new Error('rede'));
    const onApply = renderIt();
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar público Fornecedores SP' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Não foi possível aplicar o público. Tente de novo.'));
    expect(onApply).not.toHaveBeenCalled();
  });
});
