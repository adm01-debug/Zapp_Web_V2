/**
 * Seção "Credenciais recusadas pelo webhook" do Monitoramento
 * (`webhook_auth_event_series`, via `useWebhookAuthEvents`).
 *
 * A lacuna da E021: quando a Evolution mandava a requisição com token errado,
 * ausente ou HMAC inválido, o webhook respondia 401 e nada era gravado — a
 * instância ficava horas batendo no vazio. A migration passou a registrar o
 * evento e a abrir alerta acima do limiar; esta tela é onde o operador vê.
 *
 * O que estes casos travam:
 *  - a tela PEDE a janela certa ao servidor (`p_horas`), e trocar o botão troca o pedido;
 *  - período sem recusa é estado vazio honesto, não "tudo certo" silencioso;
 *  - acima do limiar a situação muda de "Dentro" para "Acima", e o limiar aparece;
 *  - recusa por papel (42501) vira mensagem de acesso, sem texto cru do Postgres.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { ACCESS_DENIED_MESSAGE } from '@/lib/rlsError';

const h = vi.hoisted(() => ({
  chamadas: [] as Array<{ name: string; args: unknown }>,
  resposta: null as unknown,
  erro: null as { message: string; code?: string } | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (name: string, args?: unknown) => {
      h.chamadas.push({ name, args });
      return Promise.resolve(
        h.erro ? { data: null, error: h.erro } : { data: h.resposta, error: null },
      );
    },
  },
}));

import { MonitoringWebhookAuthEvents } from '../MonitoringWebhookAuthEvents';

const VAZIO = {
  total: 0,
  por_hora: [],
  por_motivo: [],
  por_instancia: [],
  limiar: 10,
};

function renderizar() {
  return render(
    <TestQueryWrapper>
      <MonitoringWebhookAuthEvents />
    </TestQueryWrapper>,
  );
}

beforeEach(() => {
  h.chamadas = [];
  h.resposta = VAZIO;
  h.erro = null;
});

describe('MonitoringWebhookAuthEvents', () => {
  it('pede a janela de 24 h ao servidor ao montar', async () => {
    renderizar();

    await waitFor(() => expect(h.chamadas).toHaveLength(1));
    expect(h.chamadas[0].name).toBe('webhook_auth_event_series');
    expect(h.chamadas[0].args).toEqual({ p_horas: 24 });
  });

  it('troca o pedido para 7 dias quando o botão é acionado', async () => {
    renderizar();
    await waitFor(() => expect(h.chamadas).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: '7 dias' }));

    await waitFor(() =>
      expect(h.chamadas.some((c) => (c.args as { p_horas?: number })?.p_horas === 168)).toBe(true),
    );
  });

  it('sem recusa no período mostra estado vazio, não zero disfarçado', async () => {
    renderizar();

    expect(
      await screen.findByText(/Nenhuma credencial recusada nos últimos 24 h/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Recusas no período/i)).not.toBeInTheDocument();
  });

  it('abaixo do limiar mostra total, limiar e situação "Dentro do limiar"', async () => {
    h.resposta = {
      ...VAZIO,
      total: 3,
      por_motivo: [{ motivo: 'token-divergente', total: 2 }, { motivo: 'hmac-invalido', total: 1 }],
      por_instancia: [{ instance: 'promo-01', total: 3 }],
    };
    renderizar();

    expect(await screen.findByText('Dentro do limiar')).toBeInTheDocument();
    const recusas = screen.getByText('Recusas no período').parentElement as HTMLElement;
    expect(within(recusas).getByText('3')).toBeInTheDocument();
    const limiar = screen.getByText('Limiar de alerta').parentElement as HTMLElement;
    expect(within(limiar).getByText('10')).toBeInTheDocument();
    expect(screen.getByText('token-divergente')).toBeInTheDocument();
    expect(screen.getByText('promo-01')).toBeInTheDocument();
  });

  it('no limiar ou acima mostra "Acima do limiar"', async () => {
    h.resposta = {
      ...VAZIO,
      total: 10,
      por_motivo: [{ motivo: 'token-ausente', total: 10 }],
      por_instancia: [{ instance: '', total: 10 }],
    };
    renderizar();

    expect(await screen.findByText('Acima do limiar')).toBeInTheDocument();
    expect(screen.getByText(/sem instância identificada/i)).toBeInTheDocument();
  });

  it('recusa por papel vira mensagem de acesso, sem texto cru do Postgres', async () => {
    h.erro = { message: 'permission denied for function webhook_auth_event_series', code: '42501' };
    renderizar();

    expect(await screen.findByRole('alert')).toHaveTextContent(ACCESS_DENIED_MESSAGE);
    expect(screen.queryByText(/permission denied/i)).not.toBeInTheDocument();
  });
});