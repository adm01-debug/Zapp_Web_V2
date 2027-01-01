import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * E53 — o card "Sessões Search Box / 500" existia só como SQL manual
 * (`docs/mapa/USO_SEARCHBOX.md`). Estes testes prendem o que importa na tela:
 * o número do mês sai da soma da view (não de fonte paralela), o teto da Mapbox
 * e o limiar de degradação aparecem, e falha de leitura NUNCA vira zero.
 */
const from = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => from(...args) },
}));

import { SearchboxUsagePanel } from '../SearchboxUsagePanel';
import { LIMIAR_DEGRADACAO, TETO_MENSAL, inicioDoMes, inicioJanela30d, somarUso } from '@/hooks/system/useSearchboxUsage';

const DIA = (offset: number) => {
  const d = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

function responder(rows: Array<Record<string, unknown>>, error: { message: string } | null = null) {
  const builder = {
    select: () => builder,
    gte: () => builder,
    order: async () => ({ data: error ? null : rows, error }),
  };
  from.mockReturnValue(builder);
}

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SearchboxUsagePanel />
    </QueryClientProvider>,
  );
}

describe('SearchboxUsagePanel (E53)', () => {
  beforeEach(() => {
    from.mockReset();
    // Relógio fixo no meio de dezembro/2026: DIA(1)/DIA(2) caem no mês corrente em qualquer data real.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T15:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('mostra as sessões do mês contra o teto da Mapbox e as degradações', async () => {
    responder([
      { dia: DIA(1), sessoes: 120, degradacoes: 0, ultimo_evento_em: `${DIA(1)}T12:00:00Z` },
      { dia: DIA(2), sessoes: 180, degradacoes: 3, ultimo_evento_em: `${DIA(2)}T18:00:00Z` },
    ]);
    montar();
    await waitFor(() => expect(screen.getByText('Sessões Search Box no mês')).toBeTruthy());
    expect(screen.getByText(new RegExp(`/ ${TETO_MENSAL}`))).toBeTruthy();
    // 300 de 500 = 60%
    expect(screen.getByText('60% do teto')).toBeTruthy();
    expect(screen.getByText(`A partir de ${LIMIAR_DEGRADACAO} sessões a busca passa sozinha ao modo alternativo.`)).toBeTruthy();
    expect(screen.getAllByText('3').length).toBeGreaterThan(0);
  });

  it('avisa quando passou do limiar de degradação em vez de dizer que está tudo bem', async () => {
    responder([{ dia: DIA(1), sessoes: 470, degradacoes: 12, ultimo_evento_em: `${DIA(1)}T12:00:00Z` }]);
    montar();
    await waitFor(() => expect(screen.getByText('94% do teto')).toBeTruthy());
    expect(screen.getByText(`Acima de ${LIMIAR_DEGRADACAO}: a busca de endereço já usa o modo alternativo.`)).toBeTruthy();
  });

  it('falha de leitura aparece como falha, nunca como zero sessões', async () => {
    responder([], { message: 'permission denied for view searchbox_usage_daily' });
    montar();
    await waitFor(() =>
      expect(screen.getByText(/Não deu para ler o consumo do Search Box/)).toBeTruthy(),
    );
    expect(screen.queryByText('Sessões Search Box no mês')).toBeNull();
  });

  it('sem nenhum dia registrado mostra estado vazio explicito', async () => {
    responder([]);
    montar();
    await waitFor(() =>
      expect(screen.getByText('Nenhuma sessão do Search Box nos últimos 30 dias')).toBeTruthy(),
    );
  });
});

describe('useSearchboxUsage (E53)', () => {
  it('soma só as linhas do mês corrente em sessoesMes e degradacoesMes', () => {
    const inicio = inicioDoMes(new Date('2026-12-12T15:00:00Z'));
    expect(inicio).toBe('2026-12-01');
    const r = somarUso(
      [
        { dia: '2026-12-01', sessoes: 10, degradacoes: 1, ultimoEventoIso: null },
        { dia: '2026-11-30', sessoes: 7, degradacoes: 5, ultimoEventoIso: null },
      ],
      inicio,
    );
    expect(r.sessoesMes).toBe(10);
    expect(r.degradacoesMes).toBe(1);
    expect(r.sessoes30d).toBe(17);
  });

  it('a janela cobre 30 dias e o mes corrente comeca no dia 1 (fuso BRT)', () => {
    const agora = new Date('2026-12-01T02:00:00Z'); // ainda 30/11 em BRT
    expect(inicioDoMes(agora)).toBe('2026-11-01');
    expect(inicioJanela30d(agora)).toBe('2026-10-31');
  });
});