import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CatalogRail } from '../CatalogRail';
import { sumSendCounts } from '@/hooks/integrations/useCatalogSendCounts';

const NOW = Date.parse('2026-11-30T15:00:00Z');

describe('CT-49 — sumSendCounts (view catalog_send_stats, grão dia)', () => {
  it('soma enviados + parciais de hoje e dos últimos 7 dias (hoje incluso)', () => {
    const rows = [
      { chave: '2026-11-30', enviados: 2, parciais: 1 },
      { chave: '2026-11-27', enviados: 4, parciais: 0 },
      { chave: '2026-11-24', enviados: 1, parciais: 1 },
      { chave: '2026-11-23', enviados: 9, parciais: 9 },
      { chave: null, enviados: 5, parciais: 5 },
    ];
    expect(sumSendCounts(rows, NOW)).toEqual({ today: 3, last7Days: 9 });
  });

  it('sem linhas zera os dois contadores', () => {
    expect(sumSendCounts([], NOW)).toEqual({ today: 0, last7Days: 0 });
  });
});

describe('CT-49 — card "Envios do catálogo" no rail', () => {
  it('aparece com ao menos 1 envio na semana', () => {
    render(<CatalogRail sendCounts={{ today: 3, last7Days: 12 }} />);
    expect(screen.getByText('Envios do catálogo')).toBeInTheDocument();
    expect(screen.getByText('Hoje')).toBeInTheDocument();
    expect(screen.getByText('Últimos 7 dias')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('some com zero envios na semana ou sem dados', () => {
    const { rerender } = render(<CatalogRail sendCounts={{ today: 0, last7Days: 0 }} />);
    expect(screen.queryByText('Envios do catálogo')).not.toBeInTheDocument();
    rerender(<CatalogRail />);
    expect(screen.queryByText('Envios do catálogo')).not.toBeInTheDocument();
  });
});
