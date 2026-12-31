import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InboxSavedFilterChips } from '../InboxSavedFilterChips';
import type { InboxFilterPresetContent } from '@/hooks/inbox/useInboxFilterPresets';

const CURRENT: InboxFilterPresetContent = { chipTab: 'all', contactType: null, queueId: null };
const presets = [
  { id: 'p1', name: 'Aguardando', filters: { chipTab: 'waiting', contactType: null, queueId: null } as InboxFilterPresetContent },
  { id: 'p2', name: 'VIP', filters: { chipTab: 'unread', contactType: 'vip', queueId: 'q1' } as InboxFilterPresetContent },
];

describe('InboxSavedFilterChips', () => {
  it('renderiza um chip por filtro salvo e reaplica o preset ao clicar', () => {
    const onApply = vi.fn();
    render(<InboxSavedFilterChips savedFilters={{ current: CURRENT, onApply }} presets={presets} />);
    const btn = screen.getByRole('button', { name: /Aguardando/ });
    fireEvent.click(btn);
    expect(onApply).toHaveBeenCalledWith(presets[0].filters);
  });

  it('marca aria-pressed no chip ativo a partir do filtro corrente', () => {
    render(<InboxSavedFilterChips savedFilters={{ current: { chipTab: 'unread', contactType: 'vip', queueId: 'q1' }, onApply: vi.fn() }} presets={presets} />);
    expect(screen.getByRole('button', { name: /VIP/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Aguardando/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('não renderiza sem presets ou enquanto carrega', () => {
    const { container } = render(<InboxSavedFilterChips savedFilters={{ current: CURRENT, onApply: vi.fn() }} presets={[]} />);
    expect(container).toBeEmptyDOMElement();
    const { container: c2 } = render(<InboxSavedFilterChips savedFilters={{ current: CURRENT, onApply: vi.fn() }} presets={presets} isLoading />);
    expect(c2).toBeEmptyDOMElement();
  });

  it('não renderiza quando a tela não entrega a integração do menu', () => {
    const { container } = render(<InboxSavedFilterChips presets={presets} />);
    expect(container).toBeEmptyDOMElement();
  });
});
