/**
 * Exclusão de departamento na aba Departamentos.
 *
 * O defeito: `public.delete_department` existia no banco oficial, com auditoria e
 * movimentação de pessoas/conversas, e NENHUMA tela a chamava — apagar um
 * departamento só era possível por SQL. Antes da correção (vermelho): a tabela não
 * tinha coluna de ações e não havia diálogo nenhum.
 *
 * Mock só no limite (cliente Supabase e toast): a aba, o diálogo e o hook reais rodam.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockRpc, toastSuccess, toastError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mockRpc } }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));
vi.mock('@/lib/logger', () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { DepartamentosTab } from '../DepartamentosTab';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const COMERCIAL = '11111111-1111-4111-8111-111111111111';
const SUPORTE = '22222222-2222-4222-8222-222222222222';

const LINHAS = [
  { department_id: COMERCIAL, name: 'Comercial', is_active: true, member_count: 4, queue_count: 2, conversation_count: 37 },
  { department_id: SUPORTE, name: 'Suporte', is_active: true, member_count: 1, queue_count: 1, conversation_count: 0 },
];

/** `rpc(nome, args)`: a visão geral sempre responde as linhas; o resto é por teste. */
function responderCom(deleteDepartment: () => { data: unknown; error: unknown }) {
  mockRpc.mockImplementation((nome: string) => {
    if (nome === 'departments_overview') return Promise.resolve({ data: LINHAS, error: null });
    if (nome === 'delete_department') return Promise.resolve(deleteDepartment());
    return Promise.resolve({ data: null, error: null });
  });
}

function renderAba() {
  return render(
    <TestQueryWrapper>
      <DepartamentosTab />
    </TestQueryWrapper>,
  );
}

async function abrirExclusaoDoComercial() {
  renderAba();
  fireEvent.click(await screen.findByRole('button', { name: 'Excluir Comercial' }));
  return screen.findByRole('alertdialog');
}

describe('DepartamentosTab — exclusão de departamento', () => {
  beforeEach(() => {
    mockRpc.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  it('cada linha tem botão de excluir com o nome do departamento', async () => {
    responderCom(() => ({ data: { ok: true }, error: null }));
    renderAba();
    expect(await screen.findByRole('button', { name: 'Excluir Comercial' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir Suporte' })).toBeInTheDocument();
  });

  it('departamento vazio some no primeiro passo, sem escolher destino', async () => {
    responderCom(() => ({ data: { ok: true, name: 'Comercial', moved_members: 0, moved_conversations: 0 }, error: null }));
    await abrirExclusaoDoComercial();
    fireEvent.click(screen.getByRole('button', { name: /Excluir$/ }));

    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('delete_department', { p_department_id: COMERCIAL }),
    );
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Departamento "Comercial" excluído.'));
    expect(screen.queryByTestId('destinos-de-mudanca')).not.toBeInTheDocument();
  });

  it('department_in_use abre o passo de destino com as contagens e NÃO fecha o diálogo', async () => {
    responderCom(() => ({
      data: { ok: false, error: 'department_in_use', members: 4, conversations: 37, queues: 2 },
      error: null,
    }));
    await abrirExclusaoDoComercial();
    fireEvent.click(screen.getByRole('button', { name: /Excluir$/ }));

    expect(await screen.findByTestId('destinos-de-mudanca')).toBeInTheDocument();
    expect(screen.getByText(/4 pessoa\(s\), 37 conversa\(s\) de equipe, 2 fila\(s\)/)).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
    // O destino oferecido é o OUTRO departamento, nunca o que está sendo excluído.
    expect(screen.getByRole('button', { name: 'Mover para Suporte e excluir' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mover para Comercial e excluir' })).not.toBeInTheDocument();
  });

  it('escolher o destino manda p_move_to e avisa quantos foram movidos', async () => {
    let chamada = 0;
    responderCom(() => {
      chamada += 1;
      return chamada === 1
        ? { data: { ok: false, error: 'department_in_use', members: 4, conversations: 37, queues: 2 }, error: null }
        : { data: { ok: true, name: 'Comercial', moved_members: 4, moved_conversations: 37 }, error: null };
    });
    await abrirExclusaoDoComercial();
    fireEvent.click(screen.getByRole('button', { name: /Excluir$/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mover para Suporte e excluir' }));

    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('delete_department', { p_department_id: COMERCIAL, p_move_to: SUPORTE }),
    );
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(
        'Departamento "Comercial" excluído. 4 pessoa(s) e 37 conversa(s) foram movidas.',
      ),
    );
  });

  it('recusa de permissão vira aviso de erro e nenhum passo de destino', async () => {
    responderCom(() => ({ data: null, error: { message: 'not_authorized', code: '42501' } }));
    await abrirExclusaoDoComercial();
    fireEvent.click(screen.getByRole('button', { name: /Excluir$/ }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Só administrador pode excluir departamento.'));
    expect(screen.queryByTestId('destinos-de-mudanca')).not.toBeInTheDocument();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('cancelar não chama a RPC de exclusão', async () => {
    responderCom(() => ({ data: { ok: true }, error: null }));
    await abrirExclusaoDoComercial();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(mockRpc).not.toHaveBeenCalledWith('delete_department', expect.anything());
  });
});
