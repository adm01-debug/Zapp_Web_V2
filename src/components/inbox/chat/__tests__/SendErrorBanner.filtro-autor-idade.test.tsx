/**
 * SendErrorBanner · filtro por autor e idade (PK-23, fechado pela E028).
 *
 * Antes o banner contava a falha de QUALQUER atendente e "Enviar de novo" disparava
 * o texto da última falha — dava para mandar ao cliente a frase de outra pessoa.
 * Agora: só falha do próprio `agent_id`, falha com mais de 24 h não oferece reenvio
 * e acima de 1 h o reenvio pede confirmação. Este arquivo cobre exatamente essas
 * três regras; o comportamento vigente do banner fica em `SendErrorBanner.test.tsx`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { Message } from '@/types/chat';

type PropsDoMock = Record<string, unknown> & { children?: React.ReactNode };

vi.mock('framer-motion', async () => {
  const React = await import('react');
  const motion = new Proxy({}, {
    get: () => ({ children, ...rest }: PropsDoMock) =>
      React.createElement('div', rest, children),
  });
  return {
    motion,
    AnimatePresence: ({ children }: PropsDoMock) => React.createElement(React.Fragment, null, children),
    useReducedMotion: () => true,
  };
});

vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/lib/motion', () => ({ zappMotion: { distance: { medium: 12 }, duration: { fast: 0.2 } } }));

import { SendErrorBanner } from '../SendErrorBanner';

const EU = 'b0000000-0000-0000-0000-000000000001';
const OUTRO = 'b0000000-0000-0000-0000-000000000002';

function falha(over: Partial<Message> & Record<string, unknown> = {}): Message {
  return {
    id: `m-${Math.random().toString(36).slice(2)}`,
    conversation_id: 'c1',
    sender: 'agent',
    type: 'text',
    content: 'texto',
    status: 'failed',
    agent_id: EU,
    created_at: new Date().toISOString(),
    ...over,
  } as unknown as Message;
}

const agora = Date.now();
const haHoras = (h: number) => new Date(agora - h * 60 * 60 * 1000).toISOString();

describe('SendErrorBanner · filtro por autor e idade (PK-23 / E028)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(agora);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('falha de outro atendente não entra no contador nem no reenvio do usuário atual', () => {
    const onSendMessage = vi.fn();
    render(
      <SendErrorBanner
        myProfileId={EU}
        messages={[falha({ id: 'meu', content: 'meu texto' }), falha({ id: 'alheio', agent_id: OUTRO, content: 'texto do colega' })]}
        onSendMessage={onSendMessage}
      />,
    );

    const banner = screen.getByRole('alert');
    expect(banner).toHaveTextContent('1 mensagem não foi enviada');
    expect(banner).not.toHaveTextContent('dois');

    fireEvent.click(screen.getByRole('button', { name: 'Enviar de novo' }));
    expect(onSendMessage).toHaveBeenCalledWith('meu texto');
    expect(onSendMessage).not.toHaveBeenCalledWith('texto do colega');
  });

  it('sem myProfileId o banner não renderiza nada', () => {
    const { container } = render(<SendErrorBanner messages={[falha()]} onSendMessage={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('falha com mais de 24 h aparece como "Falha antiga", sem botão de reenvio automático', () => {
    render(
      <SendErrorBanner myProfileId={EU} messages={[falha({ created_at: haHoras(30) })]} onSendMessage={vi.fn()} />,
    );

    expect(screen.getByTestId('send-error-banner-antiga')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar de novo' })).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('1 mensagem não foi enviada');
  });

  it('"Enviar de novo" reenvia a falha escolhida (não a última) e pede confirmação acima de 1 h', () => {
    const onSendMessage = vi.fn();
    render(
      <SendErrorBanner
        myProfileId={EU}
        messages={[
          falha({ id: 'antiga', content: 'texto de duas horas atrás', created_at: haHoras(2) }),
          falha({ id: 'nova', content: 'texto de agora', created_at: haHoras(0) }),
        ]}
        onSendMessage={onSendMessage}
      />,
    );

    const seletor = screen.getByTestId('send-error-banner-seletor');
    expect(seletor).toBeInTheDocument();

    fireEvent.change(seletor, { target: { value: 'antiga' } });
    expect(onSendMessage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar de novo' }));
    // Acima de 1 h: primeiro confirma, não envia.
    expect(onSendMessage).not.toHaveBeenCalled();
    expect(screen.getByTestId('send-error-banner-confirmacao')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reenviar' }));
    expect(onSendMessage).toHaveBeenCalledWith('texto de duas horas atrás');
    expect(onSendMessage).not.toHaveBeenCalledWith('texto de agora');
  });
});
