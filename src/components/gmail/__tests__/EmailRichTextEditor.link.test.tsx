import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EmailRichTextEditor } from '../EmailRichTextEditor';

const montar = (content = '') => {
  const onChange = vi.fn();
  render(<EmailRichTextEditor content={content} onChange={onChange} onSubmit={vi.fn()} />);
  return onChange;
};

describe('EmailRichTextEditor — inserir link', () => {
  it('insere o link pelo campo da própria tela, sem janela do navegador', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null);
    const onChange = montar();

    fireEvent.click(await screen.findByRole('button', { name: 'Inserir link' }));
    const campo = screen.getByRole('textbox', { name: 'Endereço do link' });
    fireEvent.change(campo, { target: { value: 'exemplo.com.br' } });
    fireEvent.keyDown(campo, { key: 'Enter' });

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.lastCall?.[0]).toContain('href="https://exemplo.com.br/"');
    expect(screen.queryByRole('textbox', { name: 'Endereço do link' })).not.toBeInTheDocument();
    expect(prompt).not.toHaveBeenCalled();
    prompt.mockRestore();
  });

  it('endereço inválido avisa e não altera a mensagem', async () => {
    const onChange = montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Inserir link' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Endereço do link' }), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Informe um endereço válido.');
    expect(onChange).not.toHaveBeenCalled();
  });
});
