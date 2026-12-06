/**
 * Aba "Autenticação" do Monitoramento — eventos por instância contados no banco
 * (`instance_auth_event_series`, via `useInstanceAuthEvents`).
 *
 * A lacuna: nenhuma tela chamava a RPC. O Monitoramento baixava log cru limitado
 * e contava no navegador, então não havia janela de 7 dias nem contagem por
 * instância de "credencial caiu".
 *
 * O que estes casos travam:
 *  - a tela PEDE a janela certa ao servidor (`p_window`), e trocar o botão troca o pedido;
 *  - "Outros checks" existe: a RPC não separa `healthy` de `degraded`, e sem esse
 *    número a tela diria "0 falhas" para quem passou o período degradado;
 *  - recusa por papel (42501) vira mensagem de acesso, sem texto cru do Postgres;
 *  - período sem check nenhum é estado vazio honesto, não "tudo certo".
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { ACCESS_DENIED_MESSAGE } from '@/lib/rlsError';

const h = vi.hoisted(() => ({
  chamadas: [] as Array<{ name: string; args: unknown }>,
  linhas: [] as Array<Record<string, unknown>>,
  erro: null as { message: string; code?: string } | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (name: string, args?: unknown) => {
      h.chamadas.push({ name, args });
      return Promise.resolve(
        h.erro ? { data: null, error: h.erro } : { data: h.linhas, error: null },
      );
    },
  },
}));

import { MonitoringAuthEvents } from '../MonitoringAuthEvents';

function balde(
  bucket: string,
  instance: string,
  auth_failures: number,
  disconnected: number,
  errors: number,
  total: number,
) {
  return { bucket, instance, auth_failures, disconnected, errors, total };
}

function montar() {
  return render(<MonitoringAuthEvents />, { wrapper: TestQueryWrapper });
}

describe('MonitoringAuthEvents', () => {
  beforeEach(() => {
    h.chamadas = [];
    h.linhas = [];
    h.erro = null;
  });

  it('pede 24 h ao servidor e, ao trocar o botão, pede 7 dias', async () => {
    h.linhas = [balde('2026-12-06T04:00:00+00:00', 'PRINCIPAL', 0, 0, 0, 12)];
    montar();

    await waitFor(() =>
      expect(h.chamadas).toEqual([
        { name: 'instance_auth_event_series', args: { p_window: '24h' } },
      ]),
    );

    fireEvent.click(screen.getByRole('button', { name: '7 dias' }));

    await waitFor(() =>
      expect(h.chamadas).toEqual([
        { name: 'instance_auth_event_series', args: { p_window: '24h' } },
        { name: 'instance_auth_event_series', args: { p_window: '7d' } },
      ]),
    );
    expect(screen.getByRole('button', { name: '7 dias' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('soma por instância e separa "Outros checks" do que a RPC não classifica', async () => {
    // 288 checks no dia, 2 sem credencial, 1 desconectada, 0 erro → 285 outros
    // (healthy + degraded, que a RPC não distingue).
    h.linhas = [
      balde('2026-12-05T00:00:00+00:00', 'PRINCIPAL', 1, 1, 0, 144),
      balde('2026-12-06T00:00:00+00:00', 'PRINCIPAL', 1, 0, 0, 144),
    ];
    montar();

    const linha = await screen.findByText('PRINCIPAL');
    const card = linha.closest('div.p-3') as HTMLElement;
    const valores = within(card)
      .getAllByText(/^\d+$/)
      .map((n) => n.textContent);
    // Sem credencial, Desconectada, Erro/timeout, Outros checks — nesta ordem.
    expect(valores).toEqual(['2', '1', '0', '285']);
    expect(within(card).getByText(/288 checks em 2 intervalos/)).toBeInTheDocument();
    expect(within(card).getByText('Credencial caiu')).toBeInTheDocument();
  });

  it('instância sem nenhuma falha aparece como tal, sem badge de problema', async () => {
    h.linhas = [balde('2026-12-06T04:00:00+00:00', 'PRINCIPAL', 0, 0, 0, 12)];
    montar();

    expect(await screen.findByText('Sem falha no período')).toBeInTheDocument();
    expect(screen.queryByText('Credencial caiu')).toBeNull();
    expect(
      screen.getByText(/Nenhuma falha de credencial neste período/),
    ).toBeInTheDocument();
  });

  it('pior instância primeiro: quem perdeu credencial vem antes de quem só oscilou', async () => {
    h.linhas = [
      balde('2026-12-06T04:00:00+00:00', 'ESTAVEL', 0, 0, 0, 12),
      balde('2026-12-06T04:00:00+00:00', 'OSCILANDO', 0, 3, 0, 12),
      balde('2026-12-06T04:00:00+00:00', 'SEM-CREDENCIAL', 5, 0, 0, 12),
    ];
    montar();

    await screen.findByText('SEM-CREDENCIAL');
    const nomes = screen
      .getAllByText(/^(ESTAVEL|OSCILANDO|SEM-CREDENCIAL)$/)
      .map((n) => n.textContent);
    expect(nomes).toEqual(['SEM-CREDENCIAL', 'OSCILANDO', 'ESTAVEL']);
  });

  it('recusa por papel (42501) vira mensagem de acesso, sem texto cru do banco', async () => {
    h.erro = { code: '42501', message: 'sem_permissao_para_ver_eventos_de_auth' };
    montar();

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(ACCESS_DENIED_MESSAGE);
    expect(alerta.textContent).not.toContain('sem_permissao_para_ver_eventos_de_auth');
  });

  it('período sem check nenhum é vazio honesto, não "tudo certo"', async () => {
    h.linhas = [];
    montar();

    expect(
      await screen.findByText('Nenhum check de saúde registrado neste período.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sem falha no período')).toBeNull();
  });
});
