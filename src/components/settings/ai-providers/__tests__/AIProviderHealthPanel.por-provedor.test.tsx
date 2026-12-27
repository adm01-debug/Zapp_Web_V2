import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * IA-057 (lacuna "visão por provedor"): o agregado mostrava a saúde global, mas
 * não dizia qual provedor estava puxando o número para baixo. A tabela por
 * provedor passa a existir com disponibilidade e latência próprias.
 */
const chamada = (id: string, provider: string, status: string, duration_ms: number | null) => ({
  id,
  function_name: 'ai-proxy',
  model: 'gpt-x',
  status,
  duration_ms,
  input_tokens: 1,
  output_tokens: 1,
  total_tokens: 2,
  error_message: null,
  created_at: new Date().toISOString(),
  metadata: { provider_type: provider },
});

const logsDaConsulta = {
  atual: [
    chamada('1', 'openai', 'success', 100),
    chamada('2', 'openai', 'success', 300),
    chamada('3', 'openai', 'error', null),
    chamada('4', 'anthropic', 'success', 800),
    chamada('5', 'anthropic', 'fallback', 900),
  ],
};

vi.mock('@/integrations/supabase/client', () => {
  const construtor = () => {
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.eq = () => b;
    b.gte = () => b;
    b.order = () => b;
    b.limit = () => b;
    b.then = (resolve: (v: unknown) => unknown) =>
      Promise.resolve({ data: logsDaConsulta.atual, error: null }).then(resolve);
    return b;
  };
  return { supabase: { from: construtor } };
});

import { AIProviderHealthPanel } from '@/components/settings/ai-providers/AIProviderHealthPanel';
import { agregarPorProvedor } from '@/components/settings/ai-providers/aiProviderHealth';

type Log = Parameters<typeof agregarPorProvedor>[0][number];

const renderizar = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    React.createElement(QueryClientProvider, { client }, React.createElement(AIProviderHealthPanel)),
  );
};

describe('IA-057 — desempenho por provedor', () => {
  it('agrupa por provider_type e calcula disponibilidade e latência de cada um', () => {
    const resultado = agregarPorProvedor(logsDaConsulta.atual as unknown as Log[]);

    expect(resultado.map(p => p.provedor)).toEqual(['openai', 'anthropic']);

    const openai = resultado[0];
    expect(openai.chamadas).toBe(3);
    expect(openai.falhas).toBe(1);
    expect(openai.disponibilidade).toBe(67);
    expect(openai.p50).not.toBeNull();

    const anthropic = resultado[1];
    expect(anthropic.fallbacks).toBe(1);
    // fallback não é desfecho próprio: 1 sucesso de 1 → 100%
    expect(anthropic.disponibilidade).toBe(100);
  });

  it('provedor sem duração medida não vira 0ms', () => {
    const semDuracao = agregarPorProvedor([
      { ...chamada('9', 'google', 'error', null), metadata: { provider_type: 'google' } },
    ] as unknown as Log[]);
    expect(semDuracao[0].p50).toBeNull();
    expect(semDuracao[0].disponibilidade).toBe(0);
  });

  it('provedor que só atendeu como reserva não vira 0% de disponibilidade', () => {
    const soReserva = agregarPorProvedor([
      { ...chamada('10', 'google', 'fallback', 120), metadata: { provider_type: 'google' } },
    ] as unknown as Log[]);
    expect(soReserva[0].fallbacks).toBe(1);
    expect(soReserva[0].disponibilidade).toBeNull();
  });

  it('mostra a tabela por provedor no painel', async () => {
    renderizar();
    const tabela = await screen.findByRole('table');
    expect(within(tabela).getByText('openai')).toBeTruthy();
    expect(within(tabela).getByText('anthropic')).toBeTruthy();
    expect(within(tabela).getByText('67%')).toBeTruthy();
  });
});
