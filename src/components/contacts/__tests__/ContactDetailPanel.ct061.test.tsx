/**
 * CT-061 — "Conversar com um toque": na ficha do contato, um clique em
 * **Conversar** abre o inbox do contato. Não havia teste para o toque na ficha
 * (só para card/lista/tabela); sem ele, uma refatoração do rodapé da ficha podia
 * remover o único caminho de conversa sem ninguém perceber.
 */
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ContactDetailPanel } from '../ContactDetailPanel';
import { baseContact, noop } from './contactDeleteFixtures';

vi.mock('@/services/contact.service', () => ({
  ContactService: {
    fetchStats: vi.fn().mockResolvedValue({
      totalMessages: 0,
      avgResponseTimeMinutes: null,
      totalConversations: 0,
      messagesChangePercent: null,
      conversationsChangePercent: null,
      csatAverage: null,
      csatCount: 0,
    }),
    getLastMessageDates: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

vi.mock('../ContactActivityTimeline', () => ({ ContactActivityTimeline: () => <div data-testid="timeline" /> }));
vi.mock('../ContactNotes', () => ({ ContactNotes: () => <div data-testid="notes" /> }));
vi.mock('@/hooks/integrations/useCatalogSendHistory', () => ({
  useCatalogSendHistory: () => ({ rows: [], isLoading: false, error: null }),
}));
vi.mock('@/components/catalog/ExternalProductCatalog', () => ({
  ExternalProductCatalog: ({ trigger }: { trigger?: React.ReactNode }) => <div>{trigger}</div>,
}));
vi.mock('../ContactEngagementScore', () => ({ ContactEngagementScore: () => <div data-testid="engagement-score" /> }));

describe('CT-061 — conversar com um toque na ficha', () => {
  it('um clique em Conversar abre o inbox do contato', () => {
    const onOpenChat = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <ContactDetailPanel
          contact={baseContact({ id: 'contato-ct061' })}
          onClose={noop}
          onOpenChat={onOpenChat}
          onEdit={noop}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /conversar/i }));

    expect(onOpenChat).toHaveBeenCalledTimes(1);
    expect(onOpenChat).toHaveBeenCalledWith('contato-ct061');
  });
});