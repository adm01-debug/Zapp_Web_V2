import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({
  estado: { suggestions: [] as { text: string; source: { article_id: string; title: string } | null }[], loading: false, error: null as unknown, isDismissed: false, dismiss: vi.fn() },
}));

vi.mock('@/hooks/chat/useAutomationSuggestions', () => ({
  useAutomationSuggestions: () => h.estado,
}));

import { AutomationSuggestionsBar } from '../AutomationSuggestionsBar';

beforeEach(() => {
  h.estado = { suggestions: [], loading: false, error: null, isDismissed: false, dismiss: vi.fn() };
});

describe('AutomationSuggestionsBar', () => {
  it('silencia quando não há sugestão', () => {
    const { container } = render(<AutomationSuggestionsBar contactId="c1" lastInboundMessageId="m1" onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('silencia quando o atendente dispensou', () => {
    h.estado = { ...h.estado, isDismissed: true, suggestions: [{ text: 'Bom dia!', source: null }] };
    const { container } = render(<AutomationSuggestionsBar contactId="c1" lastInboundMessageId="m1" onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra skeleton enquanto carrega', () => {
    h.estado = { ...h.estado, loading: true };
    render(<AutomationSuggestionsBar contactId="c1" lastInboundMessageId="m1" onSelect={vi.fn()} />);
    expect(screen.getByTestId('automation-suggestions-loading')).toBeInTheDocument();
  });

  it('entrega o texto escolhido ao compositor', () => {
    const onSelect = vi.fn();
    h.estado = {
      ...h.estado,
      suggestions: [{ text: 'Segue o catálogo.', source: { article_id: 'a1', title: 'Catálogo' } }],
    };
    render(<AutomationSuggestionsBar contactId="c1" lastInboundMessageId="m1" onSelect={onSelect} />);
    fireEvent.click(screen.getByText('Segue o catálogo.'));
    expect(onSelect).toHaveBeenCalledWith('Segue o catálogo.');
  });

  it('dispensa a barra pelo botão', () => {
    const dismiss = vi.fn();
    h.estado = { ...h.estado, dismiss, suggestions: [{ text: 'Oi', source: null }] };
    render(<AutomationSuggestionsBar contactId="c1" lastInboundMessageId="m1" onSelect={vi.fn()} />);
    fireEvent.click(screen.getByLabelText('Dispensar sugestões automáticas'));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
