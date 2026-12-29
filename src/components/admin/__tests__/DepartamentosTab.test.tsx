/**
 * Aba Departamentos — `public.departments_overview()`.
 *
 * O defeito: a RPC existia no banco oficial e NENHUMA tela a chamava. Antes da
 * correção (vermelho): `DepartamentosTab` não existia, e o app só mostrava um
 * departamento por vez — nada apontava o departamento ativo sem ninguém dentro
 * nem contava filas e conversas por departamento.
 *
 * Mock só no limite (cliente Supabase): a tela e o hook reais rodam. As linhas usam
 * a forma exata da TABLE que a função devolve.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockRpc } = vi.hoisted(() => ({ mockRpc: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mockRpc } }));
const { toastMock } = vi.hoisted(() => ({ toastMock: { success: vi.fn(), error: vi.fn() } }));
vi.mock('sonner', () => ({ toast: toastMock }));

import { DepartamentosTab } from '../DepartamentosTab';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

/** Forma exata da TABLE de `departments_overview()` (os counts são bigint). */
const LINHAS = [
  {
    department_id: '11111111-1111-4111-8111-111111111111',
    name: 'Comercial',
    is_active: true,
    member_count: 4,
    queue_count: 2,
    conversation_count: 37,
  },
  {
    department_id: '22222222-2222-4222-8222-222222222222',
    name: 'Suporte',
    is_active: true,
    member_count: 0,
    queue_count: 0,
    conversation_count: 0,
  },
  {
    department_id: '33333333-3333-4333-8333-333333333333',
    name: 'Financeiro',
    is_active: true,
    member_count: 3,
    queue_count: 0,
    conversation_count: 5,
  },
  {
    department_id: '44444444-4444-4444-8444-444444444444',
    name: 'Antigo',
    is_active: false,
    member_count: 1,
    queue_count: 0,
    conversation_count: 0,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockRpc.mockResolvedValue({ data: LINHAS, error: null });
});

function montar() {
  return render(<DepartamentosTab />, { wrapper: TestQueryWrapper });
}

describe('DepartamentosTab — o que cada departamento tem', () => {
  it('chama a RPC pelo nome e mostra os números do banco', async () => {
    montar();

    expect(await screen.findByText('Comercial')).toBeInTheDocument();
    expect(mockRpc).toHaveBeenCalledWith('departments_overview');
    const linha = screen.getByText('Comercial').closest('tr');
    expect(linha).not.toBeNull();
    expect(linha!.textContent).toContain('37');
    expect(screen.getByTestId('resumo-departamentos').textContent).toBe('4');
    expect(screen.getByTestId('resumo-ativos').textContent).toBe('3');
    expect(screen.getByTestId('resumo-membros').textContent).toBe('8');
  });

  it('aponta o ativo sem ninguém e o ativo sem fila', async () => {
    montar();
    await screen.findByText('Comercial');

    expect(screen.getByTestId('resumo-sem-membro').textContent).toBe('1');
    expect(screen.getByTestId('resumo-sem-fila').textContent).toBe('1');
    expect(screen.getByText('Ativo sem ninguém')).toBeInTheDocument();
    expect(screen.getByText('Sem fila')).toBeInTheDocument();
    expect(screen.getByText('Desativado')).toBeInTheDocument();
    expect(screen.getByRole('status').textContent).toContain('sem ninguém dentro');
  });

  it('"só quem precisa de atenção" deixa fora o que está saudável e o desativado', async () => {
    montar();
    await screen.findByText('Comercial');

    fireEvent.click(screen.getByRole('button', { name: 'Só quem precisa de atenção' }));

    expect(screen.queryByText('Comercial')).toBeNull();
    expect(screen.queryByText('Antigo')).toBeNull();
    expect(screen.getByText('Suporte')).toBeInTheDocument();
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
  });

  it('busca filtra por nome e avisa quando o filtro não acha nada', async () => {
    montar();
    await screen.findByText('Comercial');

    fireEvent.change(screen.getByLabelText('Buscar departamentos'), { target: { value: 'finan' } });
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
    expect(screen.queryByText('Comercial')).toBeNull();

    fireEvent.change(screen.getByLabelText('Buscar departamentos'), { target: { value: 'xpto' } });
    expect(screen.getByText('Nenhum departamento encontrado com esse filtro.')).toBeInTheDocument();
  });

  it('ambiente sem departamento mostra o vazio próprio, não o do filtro', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    montar();

    expect(await screen.findByText('Nenhum departamento cadastrado neste ambiente.')).toBeInTheDocument();
  });

  it('recusa do banco (42501) vira acesso negado com "tentar novamente", sem vazar a policy', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied for function departments_overview' } });
    montar();

    await waitFor(() => expect(screen.getByTestId('departamentos-erro')).toBeInTheDocument());
    const aviso = screen.getByRole('alert').textContent ?? '';
    expect(aviso).toContain('Acesso negado');
    expect(aviso).not.toContain('departments_overview');
    expect(screen.getByRole('button', { name: /Tentar novamente/ })).toBeInTheDocument();
  });
});

describe('DepartamentosTab — desativar em vez de excluir', () => {
  /** `departments_overview` devolve as linhas; `set_department_active` devolve a resposta dada. */
  function responder(resposta: unknown) {
    mockRpc.mockImplementation((nome: string) =>
      Promise.resolve(nome === 'departments_overview' ? { data: LINHAS, error: null } : resposta));
  }
  const chamadas = () => mockRpc.mock.calls.filter(([nome]) => nome === 'set_department_active');

  it('desativar pede confirmação, diz o que continua vinculado e chama a RPC', async () => {
    responder({ data: { ok: true, is_active: false }, error: null });
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar Comercial' }));

    const dialogo = await screen.findByRole('alertdialog');
    expect(dialogo.textContent).toContain('nada é apagado');
    expect(dialogo.textContent).toContain('4 pessoa(s)');
    expect(chamadas()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Comercial foi desativado.'));
    expect(chamadas()).toEqual([
      ['set_department_active', { p_department_id: LINHAS[0].department_id, p_active: false }],
    ]);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('o desativado volta com "Reativar"; nenhuma tela oferece excluir', async () => {
    responder({ data: { ok: true, is_active: true }, error: null });
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Reativar Antigo' }));

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Antigo foi reativado.'));
    expect(chamadas()[0][1]).toEqual({ p_department_id: LINHAS[3].department_id, p_active: true });
    expect(screen.queryByRole('button', { name: /excluir/i })).toBeNull();
  });

  it('recusa do banco mostra erro, não anuncia sucesso e mantém o diálogo', async () => {
    responder({ data: null, error: { code: '42501', message: 'not_authorized' } });
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar Comercial' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar' }));

    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining('Acesso negado')));
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
});
