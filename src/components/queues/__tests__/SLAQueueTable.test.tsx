import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SLAQueueTable } from '../SLAQueueTable';
import type { QueueSLARow } from '@/hooks/sla/useSLAByQueue';

const fila = (extra: Partial<QueueSLARow>): QueueSLARow => ({
  queueId: 'f1', queueName: 'Comercial', evaluated: 10, onTime: 8, breached: 2, pending: 0, rate: 80, hasSample: true, ...extra,
});

describe('SLAQueueTable (DASH-022 eixo fila)', () => {
  it('mostra a taxa e a contagem de cada fila', () => {
    render(<SLAQueueTable queues={[fila({})]} />);
    expect(screen.getByText('Comercial')).toBeInTheDocument();
    expect(screen.getByText('80% SLA')).toBeInTheDocument();
    expect(screen.getByText(/8 de 10/)).toBeInTheDocument();
  });

  it('fila só com conversas pendentes não aparece com 0%', () => {
    render(<SLAQueueTable queues={[fila({ evaluated: 0, onTime: 0, breached: 0, pending: 3, rate: 0, hasSample: false })]} />);
    expect(screen.getByText('Sem amostra')).toBeInTheDocument();
    expect(screen.queryByText('0% SLA')).not.toBeInTheDocument();
    expect(screen.getByText('3 ainda sem resposta')).toBeInTheDocument();
  });

  it('falha de leitura não vira lista vazia', () => {
    const tentar = vi.fn();
    render(<SLAQueueTable queues={[]} isError onRetry={tentar} />);
    expect(screen.queryByText('Sem dados de filas')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(tentar).toHaveBeenCalledOnce();
  });
});
