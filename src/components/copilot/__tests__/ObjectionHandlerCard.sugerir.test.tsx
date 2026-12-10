/**
 * CV-139 — "Sugerir tratamento ao catálogo": só aparece com a conversa de origem e envia a
 * sugestão para revisão (nasce pendente, nunca direto no catálogo).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const enviar = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock('@/hooks/copilot/useObjectionCatalog', () => ({
  useSubmitObjectionSuggestion: () => ({ mutate: enviar.mutate, isPending: false }),
}));

import { ObjectionHandlerCard } from '../ObjectionHandlerCard';

const resultado = {
  detected: true,
  type: 'preco' as const,
  isSmokescreen: false,
  treatmentSteps: ['Reforce o valor'],
  suggestedReply: 'Posso mostrar o custo por uso?',
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ObjectionHandlerCard — sugerir tratamento', () => {
  it('sem contactId não oferece a sugestão', () => {
    render(<ObjectionHandlerCard result={resultado} onUseSuggestion={vi.fn()} onDismiss={vi.fn()} />);
    expect(screen.queryByText('Sugerir tratamento ao catálogo')).toBeNull();
  });

  it('envia o tipo detectado e o texto digitado', () => {
    render(<ObjectionHandlerCard result={resultado} onUseSuggestion={vi.fn()} onDismiss={vi.fn()} contactId="c1" />);

    fireEvent.click(screen.getByText('Sugerir tratamento ao catálogo'));
    const enviarBtn = screen.getByRole('button', { name: 'Enviar para revisão' });
    expect(enviarBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Tratamento sugerido'), { target: { value: 'Mostrei o custo por uso' } });
    fireEvent.click(enviarBtn);
    expect(enviar.mutate).toHaveBeenCalledWith(
      { objectionType: 'preco', treatmentText: 'Mostrei o custo por uso' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });
});
