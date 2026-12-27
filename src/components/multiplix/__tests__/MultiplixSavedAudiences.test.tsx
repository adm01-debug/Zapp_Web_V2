/**
 * F75 — públicos salvos do Multiplix. Prova: (1) salvar manda o payload certo
 * para `static_list` e `rule`; (2) aplicar manda as exclusões e devolve os
 * company_ids únicos; (3) erro de leitura não vira lista vazia; (4) sem papel de
 * staff não há salvar/renomear/excluir; (5) renomear/excluir com 0 linhas vira erro.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({
  saved: { data: { audiences: [] as unknown[], canSave: true } as unknown, isLoading: false, isError: false, refetch: vi.fn() },
  save: vi.fn(),
  apply: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  eq: vi.fn(),
  result: { data: [{ id: 'a1' }] as unknown, error: null as unknown },
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => {
  const filtered = { eq: (...args: unknown[]) => { h.eq(...args); return { select: async () => h.result }; } };
  return {
    supabase: {
      from: () => ({
        update: (values: unknown) => { h.update(values); return filtered; },
        delete: () => { h.remove(); return filtered; },
      }),
    },
  };
});
// Renomear/excluir rodam de verdade (contra o client acima); só a leitura é fingida.
vi.mock('@/hooks/integrations/useMultiplixSavedAudiences', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/integrations/useMultiplixSavedAudiences')>()),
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

function renderIt(props: Partial<React.ComponentProps<typeof MultiplixSavedAudiences>> = {}, qc = new QueryClient()) {
  const onApply = vi.fn();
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
  h.result = { data: [{ id: 'a1' }], error: null };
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

  it('renomear grava só o nome do público e invalida a lista', async () => {
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    renderIt({}, qc);
    fireEvent.click(screen.getByRole('button', { name: 'Renomear público Fornecedores SP' }));
    expect(screen.getByRole('button', { name: 'Renomear' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Novo nome do público'), { target: { value: '  Fornecedores MG  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Renomear' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Público renomeado para "Fornecedores MG".'));
    expect(h.update).toHaveBeenCalledWith({ name: 'Fornecedores MG' });
    expect(h.eq).toHaveBeenCalledWith('id', 'a1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['multiplix-saved-audiences'] });
  });

  it('excluir só apaga depois da confirmação e invalida a lista', async () => {
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    renderIt({}, qc);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir público Fornecedores SP' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(h.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir público Fornecedores SP' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Público "Fornecedores SP" excluído.'));
    expect(h.remove).toHaveBeenCalledTimes(1);
    expect(h.eq).toHaveBeenCalledWith('id', 'a1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['multiplix-saved-audiences'] });
  });

  it('0 linhas afetadas (RLS) vira erro visível, ao excluir e ao renomear', async () => {
    h.result = { data: [], error: null };
    renderIt();
    const msg = 'Nada foi alterado: o público já foi apagado ou você não tem permissão.';
    fireEvent.click(screen.getByRole('button', { name: 'Excluir público Fornecedores SP' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(msg));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

    vi.mocked(toast.error).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Renomear público Fornecedores SP' }));
    fireEvent.change(screen.getByLabelText('Novo nome do público'), { target: { value: 'Outro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Renomear' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(msg));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('quem não pode salvar não renomeia nem exclui', () => {
    h.saved = { data: { audiences: [AUD], canSave: false }, isLoading: false, isError: false, refetch: vi.fn() };
    renderIt();
    expect(screen.queryByRole('button', { name: /Renomear público|Excluir público/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aplicar público Fornecedores SP' })).toBeInTheDocument();
  });
});
