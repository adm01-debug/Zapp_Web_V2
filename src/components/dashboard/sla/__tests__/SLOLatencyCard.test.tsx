// OBS-2 — latência diária de 1ª resposta: dados, sem dados e erro são estados distintos.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { formatSegundos } from '@/lib/formatDuration';

let estado: { data?: unknown[]; isLoading?: boolean; isError?: boolean } = {};

vi.mock('@/hooks/sla/useSLOLatency', () => ({ useSLOLatency: () => estado }));

import { SLOLatencyCard } from '../SLOLatencyCard';

describe('formatSegundos', () => {
  it('escreve segundos, minutos, horas e dias sem estourar', () => {
    expect(formatSegundos(45)).toBe('45s');
    expect(formatSegundos(59.6)).toBe('1min');
    expect(formatSegundos(744)).toBe('12min');
    expect(formatSegundos(3660)).toBe('1h01');
    expect(formatSegundos(200000)).toBe('2d7h');
    expect(formatSegundos(Number.NaN)).toBe('—');
  });
});

describe('SLOLatencyCard', () => {
  beforeEach(() => {
    estado = {};
  });

  it('mostra os dias do mais recente para o mais antigo, com p50, p90 e % no prazo', () => {
    estado = {
      isLoading: false,
      data: [
        { dia: '2026-12-01', respondidas: 80, latenciaMediaS: 900, latenciaP50S: 744, latenciaP90S: 12252, latenciaP95S: 0, latenciaMaximaS: 0, estouradas: 45, dentroDoPrazoPct: 32.5 },
        { dia: '2026-12-02', respondidas: 81, latenciaMediaS: 900, latenciaP50S: 1372, latenciaP90S: 70234, latenciaP95S: 0, latenciaMaximaS: 0, estouradas: 50, dentroDoPrazoPct: 35.8 },
      ],
    };
    render(<SLOLatencyCard />);
    const linhas = screen.getAllByTestId('slo-latencia-linha');
    expect(linhas).toHaveLength(2);
    // Mais recente primeiro.
    expect(within(linhas[0]).getByText('02/12')).toBeInTheDocument();
    expect(within(linhas[0]).getByText('23min')).toBeInTheDocument();
    expect(within(linhas[0]).getByText('35,8%')).toBeInTheDocument();
    expect(within(linhas[1]).getByText('01/12')).toBeInTheDocument();
  });

  it('sem linhas mostra "não medida", não 0%', () => {
    estado = { isLoading: false, data: [] };
    render(<SLOLatencyCard />);
    expect(screen.getByTestId('slo-latencia-sem-dados')).toBeInTheDocument();
    expect(screen.queryAllByTestId('slo-latencia-linha')).toHaveLength(0);
  });

  it('falha de consulta não vira ausência de dado', () => {
    estado = { isError: true };
    render(<SLOLatencyCard />);
    expect(screen.getByTestId('slo-latencia-erro')).toBeInTheDocument();
    expect(screen.queryByTestId('slo-latencia-sem-dados')).not.toBeInTheDocument();
  });
});
