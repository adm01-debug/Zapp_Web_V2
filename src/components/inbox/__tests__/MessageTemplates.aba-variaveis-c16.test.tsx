import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockFetchTemplates = vi.fn();
const mockAddTemplate = vi.fn();
const mockUpdateTemplate = vi.fn();
const mockIncrementUseCount = vi.fn();
const mockTemplates = vi.fn();

vi.mock('@/hooks/chat/useMessageTemplates', () => ({
  useMessageTemplates: () => ({
    templates: mockTemplates(),
    isLoading: false,
    fetchTemplates: mockFetchTemplates,
    addTemplate: mockAddTemplate,
    updateTemplate: mockUpdateTemplate,
    deleteTemplate: vi.fn(),
    incrementUseCount: mockIncrementUseCount,
  }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u-1' }, profile: { name: 'Maria Santos' } }),
}));

import { MessageTemplates } from '../MessageTemplates';

const template = {
  id: 't-1',
  title: 'Boas-vindas',
  content: 'Olá {{nome}}, sou {{atendente}}.',
  shortcut: '/ola',
  category: 'saudacao',
  use_count: 3,
};

// Radix Tabs ativa a aba no pointerdown, não no click.
async function abrirAbaVariaveis() {
  fireEvent.click(screen.getByTestId('abrir-templates'));
  const aba = await screen.findByTestId('aba-templates-variaveis');
  fireEvent.mouseDown(aba, { button: 0, ctrlKey: false });
  fireEvent.pointerDown(aba, { button: 0, ctrlKey: false, pointerType: 'mouse' });
  fireEvent.click(aba);
  await waitFor(() => expect(aba.getAttribute('data-state')).toBe('active'));
  await screen.findByText('Templates com Variáveis');
}

describe('MessageTemplates — aba "Com variáveis" (C16)', () => {
  beforeEach(() => {
    mockTemplates.mockReturnValue([template]);
    mockFetchTemplates.mockReset();
    mockAddTemplate.mockReset();
    mockUpdateTemplate.mockReset();
    mockIncrementUseCount.mockReset();
  });

  it('aplica o template já com nome do contato e do atendente preenchidos', async () => {
    const onSelectTemplate = vi.fn();
    render(<MessageTemplates onSelectTemplate={onSelectTemplate} contactData={{ name: 'João' }} />);

    await abrirAbaVariaveis();

    fireEvent.click(await screen.findByLabelText('Usar template'));

    await waitFor(() => expect(onSelectTemplate).toHaveBeenCalledTimes(1));
    expect(onSelectTemplate).toHaveBeenCalledWith('Olá João, sou Maria Santos.');
    // O contador de uso também é registrado (paridade com o editor simples).
    expect(mockIncrementUseCount).toHaveBeenCalledWith(expect.objectContaining({ id: 't-1' }));
  });

  it('salvar template novo grava na tabela de verdade e recarrega a lista', async () => {
    mockAddTemplate.mockResolvedValue(true);
    const onSelectTemplate = vi.fn();
    render(<MessageTemplates onSelectTemplate={onSelectTemplate} />);

    await abrirAbaVariaveis();
    fireEvent.click(await screen.findByRole('button', { name: /Novo/ }));

    fireEvent.change(screen.getByPlaceholderText('Ex: Boas-vindas Inicial'), { target: { value: 'Follow-up' } });
    fireEvent.change(screen.getByPlaceholderText(/Digite sua mensagem/), {
      target: { value: 'Oi {{primeiro_nome}}, tudo bem?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Salvar$/ }));

    await waitFor(() => expect(mockAddTemplate).toHaveBeenCalledTimes(1));
    expect(mockAddTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Follow-up', content: 'Oi {{primeiro_nome}}, tudo bem?' }),
    );
    await waitFor(() => expect(mockFetchTemplates).toHaveBeenCalled());
  });
});
