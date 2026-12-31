import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ insert: vi.fn() }));

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => ({ insert: h.insert }),
  supabase: { rpc: vi.fn() },
}));

import { TalkXHelp } from './TalkXHelp';
import { recordTalkXHelpView } from './help/recordTalkXHelpView';
import type { TalkXHelpDoc } from './help/talkxHelpIndex';
import type { TalkXHelpTopTopic } from './help/talkxTopTopics';

const doc = (id: string, title: string) => ({ id, title }) as TalkXHelpDoc;
const lido = (article_id: string, views: number): TalkXHelpTopTopic => ({ article_id, views, unique_viewers: 1 });

describe('TalkXHelp — Mais vistos (N-135)', () => {
  beforeEach(() => {
    h.insert.mockReset();
    h.insert.mockResolvedValue({ error: null });
  });

  it('lista título e contagem, abre o artigo e não grava leitura no clique', () => {
    const onOpen = vi.fn();
    const criar = doc('campanhas/criar', 'Criar campanha');
    render(<TalkXHelp top={[lido('campanhas/criar', 3)]} docs={[criar]} onOpenArticle={onOpen} />);

    const botao = screen.getByRole('button', { name: /Criar campanha/ });
    expect(screen.getByText('3 visualizações')).toBeTruthy();
    fireEvent.click(botao);
    expect(onOpen).toHaveBeenCalledWith(criar);
    // Quem grava é a TalkXHelpCenter, no artigo ativo; gravar aqui contaria em dobro.
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('mostra no máximo 5 e pula artigo que saiu do índice sem perder lugar', () => {
    const docs = [1, 2, 3, 4, 5, 6].map((n) => doc(`t/a${n}`, `Artigo ${n}`));
    const top = [lido('t/removido', 99), ...docs.map((d, i) => lido(d.id, 10 - i))];
    render(<TalkXHelp top={top} docs={docs} onOpenArticle={vi.fn()} />);

    expect(screen.getAllByRole('button')).toHaveLength(5);
    expect(screen.queryByText(/removido/)).toBeNull();
    expect(screen.getByText('Artigo 5')).toBeTruthy();
  });

  it('sem leitura registrada a seção não aparece', () => {
    const { container } = render(<TalkXHelp top={[]} docs={[doc('t/a', 'A')]} onOpenArticle={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('recordTalkXHelpView grava só o article_id e não lança em erro', async () => {
    await recordTalkXHelpView('lgpd/optout');
    expect(h.insert).toHaveBeenCalledWith({ article_id: 'lgpd/optout' });

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    h.insert.mockResolvedValueOnce({ error: { message: 'rls' } });
    await expect(recordTalkXHelpView('x')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
