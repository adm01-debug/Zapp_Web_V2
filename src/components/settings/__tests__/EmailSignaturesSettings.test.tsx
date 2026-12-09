import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const hook = vi.hoisted(() => ({
  state: {
    signatures: [] as Array<{ id: string; user_id: string; name: string; html: string; is_default: boolean; created_at: string; updated_at: string }>,
    isLoading: false,
    isError: false,
  },
  refetch: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  setDefault: vi.fn(),
}));

vi.mock('@/hooks/integrations/useEmailSignatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/integrations/useEmailSignatures')>();
  return {
    ...actual,
    useEmailSignatures: () => ({
      ...hook.state,
      defaultSignature: null,
      refetch: hook.refetch,
      create: { mutateAsync: hook.create, isPending: false },
      update: { mutateAsync: hook.update, isPending: false },
      remove: { mutateAsync: hook.remove, isPending: false },
      setDefault: { mutateAsync: hook.setDefault, isPending: false },
    }),
  };
});

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

// Editor stub: o TipTap real não é o alvo aqui; o stub expõe um textarea que dispara onChange com HTML.
vi.mock('@/components/gmail/EmailRichTextEditor', () => ({
  EmailRichTextEditor: ({ content, onChange }: { content: string; onChange: (html: string, text: string) => void }) => (
    <textarea aria-label="Mensagem" defaultValue={content} onChange={(e) => onChange(e.target.value, e.target.value)} />
  ),
}));

import { EmailSignaturesSettings } from '../EmailSignaturesSettings';

const SIG = (over: Partial<(typeof hook.state.signatures)[number]> = {}) => ({
  id: 's1', user_id: 'u1', name: 'Comercial', html: '<p>Att, Maria</p>', is_default: false, created_at: '', updated_at: '', ...over,
});

describe('EmailSignaturesSettings', () => {
  beforeEach(() => {
    hook.state.signatures = [];
    hook.state.isLoading = false;
    hook.state.isError = false;
    hook.refetch.mockReset();
    hook.create.mockReset().mockResolvedValue(undefined);
    hook.update.mockReset().mockResolvedValue(undefined);
    hook.remove.mockReset().mockResolvedValue(undefined);
    hook.setDefault.mockReset().mockResolvedValue(undefined);
    toastMock.success.mockClear();
    toastMock.error.mockClear();
  });

  it('estado de carregamento mostra skeleton acessível', () => {
    hook.state.isLoading = true;
    render(<EmailSignaturesSettings />);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando assinaturas');
  });

  it('estado vazio: avisa que não há assinatura e oferece criar', () => {
    render(<EmailSignaturesSettings />);
    expect(screen.getByText('Você ainda não tem assinatura.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /nova assinatura/i })).toBeInTheDocument();
  });

  it('erro de leitura: mensagem em PT-BR e botão que refaz a consulta', () => {
    hook.state.isError = true;
    render(<EmailSignaturesSettings />);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar suas assinaturas de e-mail.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(hook.refetch).toHaveBeenCalledTimes(1);
  });

  it('lista mostra badge Padrão e "Definir como padrão" só nas demais', () => {
    hook.state.signatures = [SIG({ is_default: true }), SIG({ id: 's2', name: 'Suporte' })];
    render(<EmailSignaturesSettings />);
    expect(screen.getByText('Padrão')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /definir como padrão/i })).toHaveLength(1);
  });

  it('definir como padrão chama a mutation com o id e avisa o usuário', async () => {
    hook.state.signatures = [SIG({ is_default: true }), SIG({ id: 's2', name: 'Suporte' })];
    render(<EmailSignaturesSettings />);
    fireEvent.click(screen.getByRole('button', { name: /definir como padrão/i }));
    await waitFor(() => expect(hook.setDefault).toHaveBeenCalledWith('s2'));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalled());
  });

  it('definir como padrão com conflito mostra o erro traduzido', async () => {
    hook.state.signatures = [SIG({ is_default: true }), SIG({ id: 's2', name: 'Suporte' })];
    hook.setDefault.mockRejectedValue({ code: '23505', message: 'dup' });
    render(<EmailSignaturesSettings />);
    fireEvent.click(screen.getByRole('button', { name: /definir como padrão/i }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining('Já existe outra assinatura padrão')));
  });

  it('nome em branco bloqueia o salvar e não chama o banco', () => {
    render(<EmailSignaturesSettings />);
    fireEvent.click(screen.getByRole('button', { name: /nova assinatura/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Informe um nome para a assinatura.')).toBeInTheDocument();
    expect(hook.create).not.toHaveBeenCalled();
  });

  it('salvar grava HTML sanitizado (sem script nem handler inline)', async () => {
    render(<EmailSignaturesSettings />);
    fireEvent.click(screen.getByRole('button', { name: /nova assinatura/i }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Comercial' } });
    fireEvent.change(screen.getByLabelText('Mensagem'), {
      target: { value: '<p onclick="x()">Oi</p><script>alert(1)</script>' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(hook.create).toHaveBeenCalledTimes(1));
    const payload = hook.create.mock.calls[0][0] as { name: string; html: string };
    expect(payload.name).toBe('Comercial');
    expect(payload.html).toContain('Oi');
    expect(payload.html).not.toContain('<script');
    expect(payload.html).not.toContain('onclick');
  });

  it('HTML acima de 20000 caracteres é recusado com mensagem', async () => {
    render(<EmailSignaturesSettings />);
    fireEvent.click(screen.getByRole('button', { name: /nova assinatura/i }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Grande' } });
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: `<p>${'a'.repeat(20001)}</p>` } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/passa do limite de 20000 caracteres/)).toBeInTheDocument();
    expect(hook.create).not.toHaveBeenCalled();
  });

  it('editar chama update com o id da assinatura', async () => {
    hook.state.signatures = [SIG()];
    render(<EmailSignaturesSettings />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar Comercial' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Comercial 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(hook.update).toHaveBeenCalledWith(expect.objectContaining({ id: 's1', name: 'Comercial 2' })));
  });

  it('excluir pede confirmação antes de remover', async () => {
    hook.state.signatures = [SIG()];
    render(<EmailSignaturesSettings />);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir Comercial' }));
    expect(hook.remove).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(hook.remove).toHaveBeenCalledWith('s1'));
  });
});
