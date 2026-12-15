import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

/**
 * X158 — Visão Geral da tela 13 (Campanha Pausada).
 *
 * Trava o que o mock da tela 13 pede e o código antes não entregava: os 4 KPIs
 * contados por AUDIÊNCIA (antes o relatório só mostrava números absolutos), o anel
 * de 3 fatias com "N% · N de N processados", e o card de segmentos com o status de
 * cada público. A conta do percentual é do componente — o banco devolve contadores.
 */
import { TalkXCampaignPausedOverview } from '../tracking/TalkXCampaignPausedOverview';
import type { TalkXSegmentProgressRpcRow } from '../tracking/talkxSegmentProgress';

const CAMPANHA = {
  total_recipients: 2500,
  sent_count: 1640,
  delivered_count: 1520,
  replied_count: 120,
  failed_count: 40,
  outcome_unknown_count: 0,
};

/** 1.640 enviadas + 40 falhas + 0 a confirmar = 1.680 processados de 2.500 (67%). */
const PROCESSADOS = 1680;

function row(over: Partial<TalkXSegmentProgressRpcRow>): TalkXSegmentProgressRpcRow {
  return {
    segment_id: 'seg-1',
    position: 1,
    total: 1000,
    sent: 800,
    delivered: 780,
    failed: 5,
    remaining: 200,
    percent: 80,
    status: 'running',
    total_segments: 6,
    pending_segments: 2,
    ...over,
  };
}

function view(over: Partial<React.ComponentProps<typeof TalkXCampaignPausedOverview>> = {}) {
  return render(
    <TalkXCampaignPausedOverview
      campaign={CAMPANHA}
      segments={null}
      segmentId={null}
      onSegmentChange={vi.fn()}
      {...over}
    />,
  );
}

describe('TalkXCampaignPausedOverview — Visão Geral da tela 13 (X158)', () => {
  it('mostra 67% da audiência e o anel "1.680 de 2.500 processados"', () => {
    view();
    expect(screen.getByText('67%')).toBeInTheDocument();
    expect(screen.getByText('1.680 de 2.500 processados')).toBeInTheDocument();
    const anel = screen.getByTestId('talkx-progress-ring');
    expect(anel.querySelector('svg')?.getAttribute('aria-label'))
      .toBe('67% da audiência processada: 1.680 de 2.500');
  });

  it('os 4 KPIs são contados por audiência', () => {
    view();
    expect(screen.getByText('Destinatários Totais')).toBeInTheDocument();
    expect(screen.getByText('Processados (Concluídos)')).toBeInTheDocument();
    expect(screen.getByText('Restantes na Fila')).toBeInTheDocument();
    expect(screen.getByText('100% da audiência')).toBeInTheDocument();
    // restantes = 2.500 - 1.680 = 820 → 33%
    expect(screen.getByText('33% da audiência')).toBeInTheDocument();
  });

  it('"Segmentos Pendentes" usa total_segments/pending_segments da RPC', async () => {
    view({ segments: [row({})] });
    const cartao = screen.getByTestId('talkx-kpi-segmentos-pendentes');
    expect(cartao.textContent).toContain('Segmentos Pendentes');
    expect(cartao.textContent).toContain('de 6 segmentos');
    // O valor do cartão passa pelo CountUp (anima de 0 até o número).
    await waitFor(() => expect(cartao.textContent).toContain('2'));
  });

  it('sem a RPC de segmentos o cartão de pendentes não aparece nem mostra zero inventado', () => {
    view({ segments: null });
    expect(screen.queryByText('Segmentos Pendentes')).toBeNull();
  });

  it('status `running` aparece como "Em execução" no card de segmentos', () => {
    view({ segments: [row({ status: 'running' })] });
    expect(screen.getByText('Segmentos da Campanha')).toBeInTheDocument();
    expect(screen.getByText('Em execução')).toBeInTheDocument();
  });

  it('status `done` e `pending` traduzem Concluído e Pendente', () => {
    view({
      segments: [
        row({ segment_id: 'seg-1', position: 1, status: 'done', percent: 100, remaining: 0 }),
        row({ segment_id: 'seg-2', position: 2, status: 'pending', percent: 0, sent: 0, remaining: 1000 }),
      ],
      segmentNames: { 'seg-1': 'VIP', 'seg-2': 'Recompra' },
    });
    expect(screen.getByText('Concluído')).toBeInTheDocument();
    expect(screen.getByText('Pendente')).toBeInTheDocument();
    // O nome aparece duas vezes: na coluna do card e como opção do seletor.
    expect(screen.getAllByText('VIP').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Recompra').length).toBeGreaterThanOrEqual(2);
  });

  it('escolher um público avisa a tela (que repassa p_segment_id ao painel)', () => {
    const onSegmentChange = vi.fn();
    view({
      segments: [row({ segment_id: 'seg-9', position: 1 }), row({ segment_id: 'seg-1', position: 2 })],
      segmentNames: { 'seg-9': 'VIP', 'seg-1': 'Recompra' },
      onSegmentChange,
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Segmento' }), { target: { value: 'seg-9' } });
    expect(onSegmentChange).toHaveBeenCalledWith('seg-9');
    fireEvent.change(screen.getByRole('combobox', { name: 'Segmento' }), { target: { value: 'all' } });
    expect(onSegmentChange).toHaveBeenLastCalledWith(null);
  });

  it('audiência zero não desenha anel — nada de "0%" inventado', () => {
    view({ campaign: { ...CAMPANHA, total_recipients: 0 } });
    expect(screen.getByTestId('talkx-progress-ring-vazio')).toBeInTheDocument();
    expect(screen.queryByTestId('talkx-progress-ring')).toBeNull();
  });
});
