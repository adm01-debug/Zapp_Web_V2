import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const { state } = vi.hoisted(() => ({
  state: { current: {} as Record<string, unknown> },
}));

vi.mock('@/hooks/integrations/useTalkXSegmentVersions', () => ({
  useTalkXSegmentVersions: () => state.current,
}));

import { SegmentVersionsBlock } from '../segments/SegmentVersionsBlock';
import type { TalkXSegmentVersion } from '@/hooks/integrations/useTalkXSegmentVersions';

/**
 * X110 — histórico de versões do segmento. A tabela `talkx_segment_versions` era
 * gravada a cada publicação desde a X101 e nenhuma tela lia: não dava para ver o
 * que estava no ar antes nem voltar atrás depois de publicar a regra errada.
 */

function setState(partial: Record<string, unknown>) {
  state.current = { versions: undefined, isLoading: false, isError: false, error: null, refetch: vi.fn(), ...partial };
  return state.current as unknown as { refetch: () => void };
}

const v1: TalkXSegmentVersion = {
  id: 'ver-1', segment_id: 'seg-1', version_no: 1, rules: { groups: [] },
  estimated_count: 900, note: null, created_by: null, created_at: '2026-11-01T10:00:00.000Z',
};
const v2: TalkXSegmentVersion = {
  id: 'ver-2', segment_id: 'seg-1', version_no: 2, rules: { groups: [] },
  estimated_count: 1234, note: 'Ajuste de tags', created_by: null, created_at: '2026-12-01T10:00:00.000Z',
};

beforeEach(() => { setState({}); });

describe('SegmentVersionsBlock', () => {
  it('mostra o esqueleto enquanto carrega', () => {
    setState({ isLoading: true });
    render(<SegmentVersionsBlock segmentId="seg-1" onRestore={vi.fn()} />);
    expect(screen.getByText('Histórico de versões')).toBeInTheDocument();
    expect(screen.getByLabelText('Carregando histórico de versões')).toHaveAttribute('aria-busy', 'true');
  });

  it('lista as versões, marca a que está no ar e não oferece carregá-la', () => {
    setState({ versions: [v2, v1] });
    render(<SegmentVersionsBlock segmentId="seg-1" currentRevision={2} onRestore={vi.fn()} />);

    expect(screen.getByText('v2')).toBeInTheDocument();
    expect(screen.getByText('no ar')).toBeInTheDocument();
    // v2 é a publicada; só a v1 pode voltar como rascunho.
    expect(screen.getAllByRole('button', { name: 'Carregar como rascunho' })).toHaveLength(1);
    expect(screen.getByText(/1\.234 contatos/)).toBeInTheDocument();
  });

  it('carregar devolve a versão escolhida para quem chamou', () => {
    setState({ versions: [v2, v1] });
    const onRestore = vi.fn();
    render(<SegmentVersionsBlock segmentId="seg-1" currentRevision={2} onRestore={onRestore} />);

    fireEvent.click(screen.getByRole('button', { name: 'Carregar como rascunho' }));
    expect(onRestore).toHaveBeenCalledWith(v1);
  });

  it('sem publicação ainda, explica que o histórico começa na primeira', () => {
    setState({ versions: [] });
    render(<SegmentVersionsBlock segmentId="seg-1" onRestore={vi.fn()} />);
    expect(screen.getByText(/Nenhuma versão publicada ainda/)).toBeInTheDocument();
  });

  it('erro de leitura oferece tentar de novo', () => {
    const s = setState({ isError: true });
    render(<SegmentVersionsBlock segmentId="seg-1" onRestore={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(s.refetch).toHaveBeenCalled();
  });
});
