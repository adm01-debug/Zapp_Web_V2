import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HistoryTab } from '../HistoryTab';
import { getAnalysisFreshness, staleLabel } from '../analysisFreshness';

/**
 * IA-070 — a análise mostra "Desatualizada" quando chegaram mensagens depois do
 * recorte que ela analisou (coverage.lastMessageAt; sem ele, analyzed_at e
 * depois created_at).
 */
const msg = (created_at: string) => ({ created_at });

describe('getAnalysisFreshness (IA-070)', () => {
  const base = { created_at: '2026-11-30T15:00:00.000Z' };

  it('usa coverage.lastMessageAt e conta as mensagens posteriores', () => {
    const r = getAnalysisFreshness(
      { ...base, coverage: { lastMessageAt: '2026-11-30T10:00:00.000Z' } },
      [msg('2026-11-30T09:00:00.000Z'), msg('2026-11-30T10:00:00.000Z'), msg('2026-11-30T11:00:00.000Z'), msg('2026-11-30T12:00:00.000Z')],
    );
    expect(r).toEqual({ stale: true, newMessages: 2 });
  });

  it('sem coverage cai para analyzed_at e depois created_at', () => {
    const msgs = [msg('2026-11-30T14:00:00.000Z')];
    expect(getAnalysisFreshness({ ...base, analyzed_at: '2026-11-30T13:00:00.000Z' }, msgs).stale).toBe(true);
    expect(getAnalysisFreshness({ ...base, coverage: null }, msgs).stale).toBe(false);
    expect(getAnalysisFreshness({ ...base, coverage: 'lixo' as unknown }, [msg('2026-11-30T16:00:00.000Z')]).newMessages).toBe(1);
  });

  it('nenhuma mensagem nova, created_at inválido e folga de relógio não acendem o rótulo', () => {
    const analysis = { ...base, coverage: { lastMessageAt: '2026-11-30T10:00:00.000Z' } };
    expect(getAnalysisFreshness(analysis, []).stale).toBe(false);
    expect(getAnalysisFreshness(analysis, [msg('invalido')]).stale).toBe(false);
    expect(getAnalysisFreshness(analysis, [msg('2026-11-30T10:00:01.000Z')]).stale).toBe(false);
    expect(getAnalysisFreshness(null, [msg('2026-11-30T16:00:00.000Z')]).stale).toBe(false);
  });

  it('rótulo no singular e no plural', () => {
    expect(staleLabel(1)).toBe('Desatualizada — 1 mensagem nova');
    expect(staleLabel(3)).toBe('Desatualizada — 3 mensagens novas');
  });
});

describe('HistoryTab · rótulo "Desatualizada" por item (IA-070)', () => {
  const item = {
    id: 'a1',
    summary: 'Resumo',
    status: 'resolvido',
    key_points: [],
    next_steps: [],
    sentiment: 'neutro',
    sentiment_score: 50,
    topics: [],
    urgency: null,
    customer_satisfaction: null,
    message_count: 6,
    created_at: '2026-11-30T15:00:00.000Z',
    coverage: { lastMessageAt: '2026-11-30T10:00:00.000Z' },
  };

  it('aparece quando há mensagens depois do recorte', () => {
    render(
      <HistoryTab analyses={[item]} historyLoading={false} onLoadHistory={vi.fn()} messages={[msg('2026-11-30T11:00:00.000Z')]} />,
    );
    expect(screen.getByText('Desatualizada — 1 mensagem nova')).toBeInTheDocument();
  });

  it('some quando não há mensagem nova ou quando a lista não é informada', () => {
    const { rerender } = render(
      <HistoryTab analyses={[item]} historyLoading={false} onLoadHistory={vi.fn()} messages={[msg('2026-11-30T09:00:00.000Z')]} />,
    );
    expect(screen.queryByText(/Desatualizada/)).not.toBeInTheDocument();
    rerender(<HistoryTab analyses={[item]} historyLoading={false} onLoadHistory={vi.fn()} />);
    expect(screen.queryByText(/Desatualizada/)).not.toBeInTheDocument();
  });
});
