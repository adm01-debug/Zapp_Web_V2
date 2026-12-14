/**
 * CV-089 / CV-090 — os dois cartões do `RadarPhase9Panel` (kit por ocasião e
 * gatilho de mockup) existiam no código e não chegavam à tela: o painel não era
 * montado em lugar nenhum. Aqui os hooks são os REAIS (regra local, sem rede).
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { RadarPhase9Panel } from '../RadarPhase9Panel';

function renderPainel(props: Partial<Parameters<typeof RadarPhase9Panel>[0]> = {}) {
  const onDraftText = vi.fn();
  const r = render(
    <RadarPhase9Panel
      lastClientMessage=""
      messages={[]}
      onDraftText={onDraftText}
      {...props}
    />,
  );
  return { ...r, onDraftText };
}

describe('CV-089 — kit por ocasião', () => {
  it('sem ocasião nem produto na conversa não mostra o cartão', () => {
    renderPainel({ messages: [{ content: 'Bom dia, tudo bem?', sender: 'contact' }] });
    expect(screen.queryByText(/Kit /i)).not.toBeInTheDocument();
  });

  it('ocasião corporativa mostra o kit e manda o script para o rascunho', () => {
    const { onDraftText } = renderPainel({
      messages: [{ content: 'Preciso de 200 canecas para o evento corporativo', sender: 'contact' }],
    });

    expect(screen.getByText('Kit Executivo')).toBeInTheDocument();
    expect(screen.getByText(/Caneta premium/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sugerir kit/i }));
    expect(onDraftText).toHaveBeenCalledWith(expect.stringContaining('Kit Executivo'));
  });

  it('o ✕ do cartão esconde o kit', () => {
    renderPainel({ messages: [{ content: 'kit para a formatura da faculdade', sender: 'contact' }] });
    expect(screen.getByText('Kit Estudante')).toBeInTheDocument();

    fireEvent.click(screen.getAllByText('✕')[0]);
    expect(screen.queryByText('Kit Estudante')).not.toBeInTheDocument();
  });
});

describe('CV-090 — gatilho de mockup', () => {
  it('pedido explícito de mockup mostra o cartão e oferece o script', () => {
    const { onDraftText } = renderPainel({
      lastClientMessage: 'como ficaria com meu logo?',
      messages: [{ content: 'como ficaria com meu logo?', sender: 'contact' }],
    });

    expect(screen.getByText('Momento ideal para mockup')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Oferecer mockup/i }));
    expect(onDraftText).toHaveBeenCalledWith(expect.stringContaining('mockup'));
  });

  it('conversa sem sinal de visualização não mostra o cartão', () => {
    renderPainel({ lastClientMessage: 'Qual o prazo de entrega?', messages: [{ content: 'Qual o prazo de entrega?', sender: 'contact' }] });
    expect(screen.queryByText('Momento ideal para mockup')).not.toBeInTheDocument();
  });
});

describe('sem sinal nenhum o painel não ocupa espaço', () => {
  it('não renderiza nada', () => {
    const { container } = renderPainel({ messages: [{ content: 'ok, obrigado', sender: 'contact' }] });
    expect(container).toBeEmptyDOMElement();
  });
});

describe('upsell não vive mais aqui (evita cartão duplicado)', () => {
  it('menção a produto não gera cartão de upsell neste painel', () => {
    renderPainel({
      lastClientMessage: 'quero 500 canecas personalizadas',
      messages: [{ content: 'quero 500 canecas personalizadas', sender: 'contact' }],
    });
    expect(screen.queryByText(/Oportunidade de upsell/i)).not.toBeInTheDocument();
  });
});
