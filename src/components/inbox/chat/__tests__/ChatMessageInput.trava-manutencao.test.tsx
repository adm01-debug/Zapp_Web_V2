import { useState, type ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ChatMessageInput } from '../ChatMessageInput';
import { TooltipProvider } from '@/components/ui/tooltip';

// E02 — trava honesta no compositor. O dono da janela e a edge `evolution-api`; aqui o
// hook que a consulta e substituido para cobrir os dois estados (janela ativa e inativa)
// sem rede. O resto do componente e o real.
const janelaMock = vi.hoisted(() => ({
  valor: { until: null as string | null, active: false },
}));

vi.mock('@/hooks/integrations/useWhatsAppMaintenanceWindow', () => ({
  useWhatsAppMaintenanceWindow: () => janelaMock.valor,
}));

vi.mock('@/components/inbox/FileUploader', () => ({ FileUploader: () => null }));
vi.mock('@/components/inbox/chat/InputExtraTools', () => ({ InputExtraTools: () => null }));

type PropsDaEntrada = ComponentProps<typeof ChatMessageInput>;

function Harness({ inicial = '', ...overrides }: { inicial?: string } & Partial<PropsDaEntrada>) {
  const [valor, setValor] = useState(inicial);
  const props: PropsDaEntrada = {
    inputValue: valor,
    replyToMessage: null,
    isRecordingAudio: false,
    showSlashCommands: false,
    contactId: 'contato-1',
    contactPhone: '5511999999999',
    contactName: 'Contato Teste',
    messages: [],
    quickReplies: [],
    onInputChange: setValor,
    onSend: vi.fn(),
    onCancelReply: vi.fn(),
    onSlashCommand: vi.fn(),
    onCloseSlashCommands: vi.fn(),
    onQuickReply: vi.fn(),
    onRecordToggle: vi.fn(),
    onAudioSend: vi.fn(),
    onAudioCancel: vi.fn(),
    onOpenInteractiveBuilder: vi.fn(),
    onOpenSchedule: vi.fn(),
    onOpenLocationPicker: vi.fn(),
    onTypingStart: vi.fn(),
    onTypingStop: vi.fn(),
    ...overrides,
  };
  return (
    <TooltipProvider>
      <ChatMessageInput {...props} />
    </TooltipProvider>
  );
}

const campo = () => screen.getByLabelText('Escrever mensagem') as HTMLTextAreaElement;

afterEach(() => {
  cleanup();
  janelaMock.valor = { until: null, active: false };
});

describe('ChatMessageInput — E02 trava de envio durante a janela de manutencao', () => {
  it('com a janela ativa, mostra o motivo na tela e mantem o botao de enviar travado', () => {
    janelaMock.valor = { until: '2026-12-04T18:00:00.000Z', active: true };
    render(<Harness inicial="Ola" />);

    expect(screen.getByRole('status').textContent).toContain('WhatsApp em manutenção');
    expect(screen.getByRole('status').textContent).toContain('envio bloqueado');
    expect((screen.getByLabelText('Enviar mensagem') as HTMLButtonElement).disabled).toBe(true);
  });

  it('nao envia pelo Enter enquanto a janela estiver ativa', () => {
    janelaMock.valor = { until: '2026-12-04T18:00:00.000Z', active: true };
    const onSend = vi.fn();
    render(<Harness inicial="Ola" onSend={onSend} />);

    fireEvent.keyDown(campo(), { key: 'Enter' });

    expect(onSend).not.toHaveBeenCalled();
  });

  it('sem janela, o envio continua normal e nao ha faixa de motivo', () => {
    const onSend = vi.fn();
    render(<Harness inicial="Ola" onSend={onSend} />);

    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.keyDown(campo(), { key: 'Enter' });

    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
