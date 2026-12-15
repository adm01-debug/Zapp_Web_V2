import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * N-135 — "Mais vistos" da Ajuda do Talk X. A secao existia na main sem nenhuma
 * tela montando: a tabela `talkx_help_views` nunca recebia linha porque ninguem
 * registrava a abertura. Aqui travamos os tres estados e o clique que grava.
 */
const rpc = vi.hoisted(() => vi.fn());
const recordView = vi.hoisted(() => vi.fn(() => Promise.resolve()));

vi.mock('@/lib/supabaseHelpers', () => ({ supabase: { rpc }, fromTable: vi.fn() }));
vi.mock('../help/recordTalkXHelpView', () => ({ recordTalkXHelpView: recordView }));
vi.mock('../help/talkxHelpIndex', () => ({
  loadTalkXHelpDocs: () => Promise.resolve([
    { id: 'campanhas/disparo', slug: 'disparo', topicSlug: 'campanhas', topic: 'Campanhas', title: 'Como disparar uma campanha', minutes: 3 },
  ]),
  findHelpDoc: (docs: { id: string; title: string }[], id: string | undefined) =>
    docs.find((d) => d.id === id) ?? null,
}));

import { TalkXHelp } from '../TalkXHelp';

function renderHelp(onOpenArticle = vi.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TalkXHelp days={30} onOpenArticle={onOpenArticle} />
    </QueryClientProvider>,
  );
  return { onOpenArticle };
}

describe('TalkXHelp — tópicos mais vistos da Ajuda', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lista os mais vistos com o título do artigo e a contagem', async () => {
    rpc.mockResolvedValue({ data: [{ article_id: 'campanhas/disparo', views: 7, unique_viewers: 4 }], error: null });
    renderHelp();

    expect(await screen.findByRole('button', { name: /Como disparar uma campanha/ })).toBeInTheDocument();
    expect(screen.getByText('7 visualizações')).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('talkx_help_top_topics', { p_days: 30 });
  });

  it('clique grava a visualização e abre o artigo', async () => {
    rpc.mockResolvedValue({ data: [{ article_id: 'campanhas/disparo', views: 1, unique_viewers: 1 }], error: null });
    const { onOpenArticle } = renderHelp();

    const botao = await screen.findByRole('button', { name: /Como disparar uma campanha/ });
    expect(screen.getByText('1 visualização')).toBeInTheDocument();
    fireEvent.click(botao);

    expect(recordView).toHaveBeenCalledWith('campanhas/disparo');
    await waitFor(() => expect(onOpenArticle).toHaveBeenCalledWith('campanhas/disparo'));
  });

  it('sem visualizações mostra o estado vazio honesto', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    renderHelp();

    expect(await screen.findByText('Ainda não há visualizações.')).toBeInTheDocument();
  });

  it('falha da RPC mostra alerta em vez de lista vazia', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'rpc indisponível' } });
    renderHelp();

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os mais vistos.');
  });
});
