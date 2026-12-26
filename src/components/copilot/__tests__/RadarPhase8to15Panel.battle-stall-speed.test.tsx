/**
 * CV-073 / CV-077 / CV-093 — os três cards viviam nos painéis `RadarPhase8Panel`
 * e `RadarPhase10Panel`, que não são montados em lugar nenhum: battlecard,
 * estagnação e speed-to-lead estavam escritos e nunca chegavam à tela.
 *
 * Aqui os hooks são os REAIS (a regra é local, sem rede): o teste prova que
 * `RadarPhase8to15Panel` — o painel montado pelo `ChatInputArea` — mostra cada
 * card quando e só quando o sinal existe.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// CV-087: o painel agora também lê o estado do contato (useContactCrmAttributes,
// via React Query) para a estimativa de frete. Sem contactId nestes testes, dublamos
// para não exigir um QueryClientProvider real.
vi.mock('@/hooks/crm/useContactCrmAttributes', () => ({
  useContactCrmAttributes: () => ({ data: null, isLoading: false, isError: false, error: null }),
}));

import { RadarPhase8to15Panel } from '../RadarPhase8to15Panel';

// O painel monta a recomendação por IA (CV-105), que chama a edge ao clicar.
// Nenhum teste deste arquivo clica nela; o mock só evita rede acidental.
vi.mock('@/lib/invokeEdge', () => ({ invokeEdge: vi.fn() }));

const agora = Date.now();

function renderPainel(props: Partial<Parameters<typeof RadarPhase8to15Panel>[0]> = {}) {
  return render(
    <RadarPhase8to15Panel
      lastClientMessage=""
      draftText=""
      onInsertText={() => {}}
      {...props}
    />,
  );
}

describe('CV-073 — battlecard de concorrente', () => {
  it('sem menção a concorrente não mostra o card', () => {
    renderPainel({ lastClientMessage: 'Quero 200 canecas para dezembro.' });
    expect(screen.queryByText(/Concorrente mencionado/i)).not.toBeInTheDocument();
  });

  it('menção ao concorrente mostra o card com diferenciadores', () => {
    renderPainel({ lastClientMessage: 'Cotei em outra empresa e o preço estava menor.' });
    expect(screen.getByText(/Concorrente mencionado/i)).toBeInTheDocument();
    expect(screen.getByText(/Material importado com laudo de qualidade/i)).toBeInTheDocument();
  });
});

describe('CV-077 — estagnação', () => {
  it('nada a sinalizar quando a conversa está andando', () => {
    renderPainel({ lastClientMessage: 'Perfeito, pode mandar a proposta.', minutesSinceLastMessage: 3 });
    expect(screen.queryByText(/Travado em|Cliente ocupado|Sem resposta|Sumiu após orçamento/i)).not.toBeInTheDocument();
  });

  it('"vou pensar" dispara o card e o rascunho vai para o campo', () => {
    const onInsertText = vi.fn();
    renderPainel({ lastClientMessage: 'Deixa eu ver e te falo, vou pensar.', onInsertText });
    expect(screen.getByText(/Travado em "vou pensar"/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Usar rascunho/i }));
    expect(onInsertText).toHaveBeenCalledTimes(1);
    expect(onInsertText.mock.calls[0][0]).toMatch(/mockup/i);
  });

  it('Ignorar some com o card', () => {
    renderPainel({ lastClientMessage: 'Vou pensar melhor.' });
    expect(screen.getByText(/Travado em "vou pensar"/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Ignorar$/i }));
    expect(screen.queryByText(/Travado em "vou pensar"/i)).not.toBeInTheDocument();
  });

  it('mais de 2h sem mensagem vira "Sem resposta"', () => {
    renderPainel({ lastClientMessage: 'ok', minutesSinceLastMessage: 180 });
    expect(screen.getByText(/Sem resposta/i)).toBeInTheDocument();
  });
});

describe('CV-093 — speed-to-lead', () => {
  it('resposta rápida não gera alerta', () => {
    renderPainel({
      lastClientMessage: 'Oi, queria um orçamento.',
      firstClientMessageAt: new Date(agora - 2 * 60_000),
    });
    expect(screen.queryByText(/sem resposta|esperando resposta/i)).not.toBeInTheDocument();
  });

  it('mais de 30 min sem resposta do atendente vira alerta crítico', () => {
    renderPainel({
      lastClientMessage: 'Oi, queria um orçamento.',
      firstClientMessageAt: new Date(agora - 45 * 60_000),
    });
    expect(screen.getByText(/45 min sem resposta — lead esfriando/i)).toBeInTheDocument();
    expect(screen.getByText(/Responda agora/i)).toBeInTheDocument();
  });

  it('atendente já respondeu depois do cliente: relógio para', () => {
    renderPainel({
      lastClientMessage: 'Oi, queria um orçamento.',
      firstClientMessageAt: new Date(agora - 45 * 60_000),
      lastAgentMessageAt: new Date(agora - 40 * 60_000),
    });
    expect(screen.queryByText(/lead esfriando/i)).not.toBeInTheDocument();
  });
});
