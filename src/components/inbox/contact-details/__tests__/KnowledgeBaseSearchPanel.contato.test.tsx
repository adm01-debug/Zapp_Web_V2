import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Accordion } from '@/components/ui/accordion';
import { KnowledgeBaseSearchPanel } from '../KnowledgeBaseSearchPanel';
import { consumirInsercaoComposer, limparInsercaoComposer } from '@/lib/composerInsert';

const h = vi.hoisted(() => ({
  state: {
    query: '',
    articles: [] as { id: string; title: string; content: string; category: string; tags: string[]; rank: number }[],
    isFetching: false,
    isError: false,
    debounced: null as string | null,
  },
  handleSearch: vi.fn(),
  clear: vi.fn(),
}));

vi.mock('@/hooks/integrations/useKnowledgeBaseSearch', () => ({
  useKnowledgeBaseSearch: () => {
    const trimmed = h.state.query.trim();
    const isSearching = trimmed.length >= 2;
    return {
      ...h.state,
      isSearching,
      isDebouncing: isSearching && trimmed !== (h.state.debounced ?? trimmed),
      handleSearch: h.handleSearch,
      clear: h.clear,
      hasResults: h.state.articles.length > 0,
    };
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));

const artigo = {
  id: 'a1',
  title: 'Prazo de entrega',
  content: 'O prazo padrão é de 10 dias úteis.',
  category: 'Logística',
  tags: ['prazo'],
  rank: 1,
};

function montar(contactId = 'c1') {
  return render(
    <Accordion type="multiple" value={['knowledge']}>
      <KnowledgeBaseSearchPanel contactId={contactId} />
    </Accordion>,
  );
}

beforeEach(() => {
  h.state = { query: '', articles: [], isFetching: false, isError: false, debounced: null };
  limparInsercaoComposer();
  vi.clearAllMocks();
});

describe('KnowledgeBaseSearchPanel no painel do contato (peça 7)', () => {
  it('é a seção "Base de Conhecimento" (knowledge) e "Inserir no texto" entrega o artigo à ponte do contato', () => {
    h.state = { ...h.state, query: 'prazo', articles: [artigo], debounced: 'prazo' };
    montar('c1');
    expect(screen.getByTestId('sidebar-section-knowledge')).toHaveTextContent('Base de Conhecimento');
    fireEvent.click(screen.getByRole('button', { name: 'Inserir no texto: Prazo de entrega' }));
    expect(consumirInsercaoComposer('c1')).toBe('O prazo padrão é de 10 dias úteis.');
    expect(consumirInsercaoComposer('outro')).toBeNull();
  });

  it('"Ler" abre a leitura e o botão de dentro também insere', async () => {
    h.state = { ...h.state, query: 'prazo', articles: [artigo], debounced: 'prazo' };
    montar('c1');
    fireEvent.click(screen.getByRole('button', { name: 'Ler o artigo: Prazo de entrega' }));
    await waitFor(() => expect(screen.getByTestId('kb-leitura')).toHaveTextContent('O prazo padrão é de 10 dias úteis.'));
    fireEvent.click(screen.getByRole('button', { name: 'Inserir no texto: Prazo de entrega' }));
    expect(consumirInsercaoComposer('c1')).toBe('O prazo padrão é de 10 dias úteis.');
  });

  it('erro da RPC mostra alerta e não vira "nenhum artigo"', () => {
    h.state = { ...h.state, query: 'prazo', isError: true, debounced: 'prazo' };
    montar('c1');
    expect(screen.getByTestId('kb-erro')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-empty-kb-sem-resultado')).toBeNull();
  });
});
