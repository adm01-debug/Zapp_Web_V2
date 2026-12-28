import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TarefaTimesDpPanel } from '../TarefaTimesDpPanel';
import { montarDePara } from '@/hooks/admin/useTarefaTimesDp';

const mocks = vi.hoisted(() => ({
  linhas: vi.fn(),
  colaboradores: vi.fn(),
  upsert: vi.fn(),
  del: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError, info: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      if (tabela === 'tarefa_times_dp') {
        return {
          select: () => ({ order: () => ({ limit: mocks.linhas }) }),
          upsert: mocks.upsert,
          delete: () => ({ eq: (coluna: string, valor: string) => ({ select: () => mocks.del(coluna, valor) }) }),
        };
      }
      return { select: () => ({ not: () => ({ limit: mocks.colaboradores }) }) };
    },
  },
}));

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <TarefaTimesDpPanel />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.linhas.mockResolvedValue({ data: [], error: null });
  mocks.colaboradores.mockResolvedValue({ data: [], error: null });
  mocks.upsert.mockResolvedValue({ error: null });
  mocks.del.mockResolvedValue({ data: [{ dp_departamento: 'dep-a' }], error: null });
});

describe('montarDePara', () => {
  it('conta colaboradores por origem e poe o que falta mapear na frente', () => {
    const resultado = montarDePara(
      [{ dp_departamento: 'dep-a', time_id: 'zapp-a', atualizado_em: '2026-12-27T00:00:00Z' }],
      [
        { departamento_id: 'dep-a' },
        { departamento_id: 'dep-b' }, { departamento_id: 'dep-b' }, { departamento_id: 'dep-b' },
        { departamento_id: 'dep-c' },
      ],
    );

    expect(resultado.linhas).toEqual([{ origem: 'dep-a', destino: 'zapp-a', atualizadoEm: '2026-12-27T00:00:00Z' }]);
    // dep-b (3 colaboradores, sem de-para) antes de dep-c (1, sem de-para), e dep-a mapeado por ultimo.
    expect(resultado.origens.map((o) => o.origem)).toEqual(['dep-b', 'dep-c', 'dep-a']);
    expect(resultado.origens[0]).toMatchObject({ colaboradores: 3, mapeada: false });
    expect(resultado.origens[2]).toMatchObject({ colaboradores: 1, mapeada: true });
  });

  it('descarta linha sem destino e departamento em branco', () => {
    const resultado = montarDePara(
      [{ dp_departamento: 'x', time_id: null }, { dp_departamento: 'y', time_id: 'z' }],
      [{ departamento_id: '   ' }, { departamento_id: null }],
    );
    expect(resultado.linhas).toEqual([{ origem: 'y', destino: 'z', atualizadoEm: null }]);
    expect(resultado.origens).toEqual([]);
  });
});

describe('TarefaTimesDpPanel', () => {
  it('mostra o carregando antes da resposta', () => {
    mocks.linhas.mockReturnValue(new Promise(() => {}));
    montar();
    expect(screen.getByTestId('depara-carregando')).toBeInTheDocument();
  });

  it('mostra o erro com role alert quando a leitura e recusada', async () => {
    mocks.linhas.mockResolvedValue({ data: null, error: { message: 'permission denied', code: '42501' } });
    montar();
    const erro = await screen.findByTestId('depara-erro');
    expect(erro).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('button', { name: /tentar de novo/i })).toBeInTheDocument();
  });

  it('mostra o vazio quando nenhum departamento veio do DP', async () => {
    montar();
    expect(await screen.findByTestId('depara-vazio')).toBeInTheDocument();
    expect(screen.getByText(/nenhum departamento veio do dp/i)).toBeInTheDocument();
  });

  it('lista a origem sem de-para com a contagem de colaboradores', async () => {
    mocks.colaboradores.mockResolvedValue({ data: [{ departamento_id: 'dep-b' }, { departamento_id: 'dep-b' }], error: null });
    montar();
    expect(await screen.findByTestId('depara-lista')).toBeInTheDocument();
    expect(screen.getByText('dep-b')).toBeInTheDocument();
    expect(screen.getByText('sem de-para')).toBeInTheDocument();
    expect(screen.getByText('2 colaboradores')).toBeInTheDocument();
  });

  it('salva o de-para pelo formulario e limpa os campos', async () => {
    montar();
    await screen.findByTestId('depara-vazio');

    fireEvent.change(screen.getByLabelText(/departamento no dp/i), { target: { value: 'dep-x' } });
    fireEvent.change(screen.getByLabelText(/departamento no zapp/i), { target: { value: 'zapp-x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(mocks.upsert).toHaveBeenCalledTimes(1));
    expect(mocks.upsert.mock.calls[0][0]).toMatchObject({ dp_departamento: 'dep-x', time_id: 'zapp-x' });
    expect(mocks.upsert.mock.calls[0][1]).toEqual({ onConflict: 'dp_departamento' });
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('De-para salvo.'));
    expect(screen.getByLabelText(/departamento no dp/i)).toHaveValue('');
  });

  it('avisa quando a gravacao e recusada e nao limpa o que foi digitado', async () => {
    mocks.upsert.mockResolvedValue({ error: { message: 'permission denied', code: '42501' } });
    montar();
    await screen.findByTestId('depara-vazio');

    fireEvent.change(screen.getByLabelText(/departamento no dp/i), { target: { value: 'dep-x' } });
    fireEvent.change(screen.getByLabelText(/departamento no zapp/i), { target: { value: 'zapp-x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText(/departamento no dp/i)).toHaveValue('dep-x');
  });

  it('remove o de-para de uma origem ja mapeada', async () => {
    mocks.linhas.mockResolvedValue({ data: [{ dp_departamento: 'dep-a', time_id: 'zapp-a', atualizado_em: null }], error: null });
    mocks.colaboradores.mockResolvedValue({ data: [{ departamento_id: 'dep-a' }], error: null });
    montar();
    await screen.findByTestId('depara-lista');

    fireEvent.click(screen.getByRole('button', { name: /remover de-para de dep-a/i }));
    await waitFor(() => expect(mocks.del).toHaveBeenCalledWith('dp_departamento', 'dep-a'));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('De-para removido.');
  });

  it('remover que nao apagou nada avisa, em vez de dizer que removeu', async () => {
    mocks.linhas.mockResolvedValue({ data: [{ dp_departamento: 'dep-a', time_id: 'zapp-a', atualizado_em: null }], error: null });
    mocks.colaboradores.mockResolvedValue({ data: [{ departamento_id: 'dep-a' }], error: null });
    mocks.del.mockResolvedValue({ data: [], error: null });
    montar();
    await screen.findByTestId('depara-lista');

    fireEvent.click(screen.getByRole('button', { name: /remover de-para de dep-a/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith(expect.stringMatching(/nada foi removido/i)));
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('o botao Mapear leva a origem para o formulario', async () => {
    mocks.colaboradores.mockResolvedValue({ data: [{ departamento_id: 'dep-b' }], error: null });
    montar();
    await screen.findByTestId('depara-lista');

    fireEvent.click(screen.getByRole('button', { name: 'Mapear' }));
    expect(screen.getByLabelText(/departamento no dp/i)).toHaveValue('dep-b');
  });

  it('o Salvar fica desligado sem os dois campos', async () => {
    montar();
    await screen.findByTestId('depara-vazio');

    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/departamento no dp/i), { target: { value: 'so-a-origem' } });
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });
});
