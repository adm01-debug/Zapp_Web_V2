/**
 * E37 — o "Salvar" do WhatsApp do departamento não pode falhar em silêncio.
 *
 * A RPC `set_department_whatsapp_config` recusa com `{ok:false, error}` em HTTP 200
 * (not_authorized, invalid_mode, department_not_found) e o hook converte isso em erro
 * da mutation. Sem retorno na tela, o admin clicava em Salvar, o botão voltava ao
 * normal e ele achava que tinha gravado.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  toast: vi.fn(),
  estado: { isPending: false, isError: false, isSuccess: false, error: null as Error | null },
}));

vi.mock('@/hooks/team-chat/useDepartmentManagement', () => ({
  useDepartmentWhatsAppCredentials: () => ({ data: { mode: 'evolution', instance_id: null }, isError: false }),
  useDepartmentWhatsAppConnectionName: () => ({ data: undefined, isLoading: false, isError: false }),
  useSaveDepartmentWhatsApp: () => ({ ...mocks.estado, mutate: mocks.mutate }),
}));
vi.mock('@/hooks/ui/use-toast', () => ({
  toast: (...args: unknown[]) => mocks.toast(...args),
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock('@/hooks/integrations/useMultiplixSendConnections', () => ({
  useMultiplixSendConnections: () => ({ data: [] }),
}));

import { DepartmentWhatsAppView } from '../DepartmentWhatsAppView';

/** `mutate(vars, opcoes)` falso que executa o retorno combinado que a view passa. */
function simularMutacao(estado: Partial<typeof mocks.estado>) {
  mocks.mutate.mockImplementation((_vars: unknown, opcoes?: { onSuccess?: () => void; onError?: (e: unknown) => void }) => {
    if (estado.isSuccess) opcoes?.onSuccess?.();
    if (estado.isError) opcoes?.onError?.(estado.error ?? new Error('falha'));
  });
}

describe('DepartmentWhatsAppView — retorno de erro ao salvar (E37)', () => {
  beforeEach(() => {
    cleanup();
    mocks.mutate.mockReset();
    mocks.toast.mockReset();
    mocks.estado.isPending = false;
    mocks.estado.isError = false;
    mocks.estado.isSuccess = false;
    mocks.estado.error = null;
  });

  it('manda o modo salvo e as credenciais digitadas para a mutation', () => {
    simularMutacao({});
    render(<DepartmentWhatsAppView departmentId="dep-1" currentUserName="Ana" isAdmin />);
    // O card "Evolution" já está ativo (modo salvo); a chave é a única entrada nova.
    fireEvent.change(screen.getByLabelText(/API Key/), { target: { value: 'chave-nova' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));

    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(mocks.mutate.mock.calls[0][0]).toMatchObject({
      mode: 'evolution',
      config: { evolution_api_key: 'chave-nova' },
      actorName: 'Ana',
    });
  });

  it('avisa quando a RPC recusa e mostra o erro em tela', async () => {
    mocks.estado.isError = true;
    mocks.estado.error = new Error('not_authorized');
    simularMutacao({ isError: true, error: mocks.estado.error });
    render(<DepartmentWhatsAppView departmentId="dep-1" currentUserName="Ana" isAdmin />);
    fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toHaveTextContent('not_authorized');
  });

  it('confirma na tela quando a gravação passa', async () => {
    mocks.estado.isSuccess = true;
    simularMutacao({ isSuccess: true });
    render(<DepartmentWhatsAppView departmentId="dep-1" currentUserName="Ana" isAdmin />);
    fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
    expect(mocks.toast.mock.calls[0][0]).toMatchObject({ title: 'WhatsApp do departamento salvo' });
  });

  it('não mostra o formulário como "Nenhum" quando a leitura falha', () => {
    // Coberto em DepartmentWhatsAppView.erro-vs-nenhum.test.tsx — aqui só garante que o
    // caminho feliz continua renderizando o modo salvo.
    render(<DepartmentWhatsAppView departmentId="dep-1" currentUserName="Ana" isAdmin />);
    expect(screen.getByRole('button', { name: /Evolution/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
