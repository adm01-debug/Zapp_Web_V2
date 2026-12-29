/**
 * E02 — trava honesta do compositor durante a janela de manutenção do WhatsApp.
 *
 * Antes: o agente digitava, apertava Enter e a mensagem não saía sem explicação (só a
 * edge sabia da janela). Aqui o `ChatInputArea` é o REAL: a edge
 * `evolution-api/maintenance-status` é a única fronteira mockada.
 */
import { useRef } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { FileUploaderRef } from '@/components/inbox/FileUploader';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => mocks.invoke(...args) },
    auth: { getUser: async () => ({ data: { user: { id: 'agente-1' } } }) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
    }),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: vi.fn(),
  },
}));
vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), info: vi.fn() },
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), warn: vi.fn(), info: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'agente-1' }, session: null, profile: null, loading: false }),
}));
vi.mock('@/hooks/ui/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/ui/use-mobile', () => ({ useIsMobile: () => false }));

vi.mock('@/components/inbox/FileUploader', () => ({ FileUploader: () => null }));
vi.mock('@/components/inbox/chat/ChatInputToolbars', () => ({
  SecondaryToolbar: () => null,
  TertiaryToolsMenu: () => null,
}));
vi.mock('@/components/inbox/chat/QuickActionChips', () => ({ QuickActionChips: () => null }));
vi.mock('@/components/inbox/chat/InputPreviewBars', () => ({ InputPreviewBars: () => null }));
vi.mock('@/components/inbox/chat/RichTextToolbar', () => ({
  RichTextToolbar: () => null,
  RichTextToggle: () => null,
}));
vi.mock('@/components/inbox/chat/MentionAutocomplete', () => ({
  MentionAutocomplete: () => null,
  useMentions: () => ({ isOpen: false, cursorPos: 0, checkForMention: vi.fn(), handleSelect: vi.fn(), close: vi.fn() }),
}));
vi.mock('@/components/inbox/chat/MarkdownPreview', () => ({ MarkdownPreview: () => null }));
vi.mock('@/components/inbox/chat/AIRewriteButton', () => ({ AIRewriteButton: () => null }));
vi.mock('@/components/inbox/SlashCommands', () => ({ SlashCommands: () => null }));
vi.mock('@/components/inbox/AudioRecorder', () => ({ AudioRecorder: () => null }));
vi.mock('@/components/inbox/StickerPicker', () => ({ StickerPicker: () => null }));
vi.mock('@/components/inbox/CustomEmojiPicker', () => ({ CustomEmojiPicker: () => null }));
vi.mock('@/components/copilot/RadarPhase7Panel', () => ({ RadarPhase7Panel: () => null }));
vi.mock('@/components/copilot/RadarPhase8to15Panel', () => ({ RadarPhase8to15Panel: () => null }));
vi.mock('@/components/inbox/copilot/RadarLive', () => ({ default: () => null }));
vi.mock('@/components/inbox/copilot/RadarBoundary', () => ({ RadarBoundary: ({ children }: { children?: React.ReactNode }) => <>{children}</> }));

import { queryClient } from '@/lib/queryClient';
import { ChatInputArea } from '../ChatInputArea';

function Harness({ onSend, texto = 'mensagem pronta' }: { onSend: () => void; texto?: string }) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileUploaderRef = useRef<FileUploaderRef>(null);
  return (
    <TooltipProvider>
      <ChatInputArea
        inputValue={texto}
        replyToMessage={null}
        isRecordingAudio={false}
        showSlashCommands={false}
        contactId="contato-e02"
        contactPhone="5511999999999"
        contactName="Contato Teste"
        instanceName="instancia-1"
        messages={[]}
        quickReplies={[]}
        isSending={false}
        onInputChange={vi.fn()}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); } }}
        onBlur={vi.fn()}
        onSend={onSend}
        onCancelReply={vi.fn()}
        onSlashCommand={vi.fn()}
        onCloseSlashCommands={vi.fn()}
        onQuickReply={vi.fn()}
        onRecordToggle={vi.fn()}
        onAudioSend={vi.fn()}
        onAudioCancel={vi.fn()}
        onOpenInteractiveBuilder={vi.fn()}
        onOpenSchedule={vi.fn()}
        onOpenLocationPicker={vi.fn()}
        onSendSticker={vi.fn()}
        onSendAudioMeme={vi.fn()}
        onSendCustomEmoji={vi.fn()}
        onSelectSuggestion={vi.fn()}
        onSelectTemplate={vi.fn()}
        fileUploaderRef={fileUploaderRef}
        inputRef={inputRef}
      />
    </TooltipProvider>
  );
}

const FUTURO = new Date(Date.now() + 3_600_000).toISOString();

/** Primeira chamada = resposta da edge pedida pelo teste; as demais liberam. */
function edgeResponde(primeira: { data?: unknown; error?: unknown }) {
  mocks.invoke.mockReset();
  mocks.invoke.mockResolvedValueOnce(primeira).mockResolvedValue({ data: { active: false, until: null }, error: null });
}

describe('ChatInputArea — janela de manutenção trava o envio com motivo (E02)', () => {
  beforeEach(() => {
    cleanup();
    // A resposta da edge fica no cache compartilhado: sem limpar, o caso anterior
    // responde pelo seguinte e a sonda nem chega a ser chamada.
    queryClient.clear();
    edgeResponde({ data: { active: false, until: null }, error: null });
  });

  it('dentro da janela: avisa o motivo com data e o botão Enviar fica desabilitado', async () => {
    edgeResponde({ data: { active: true, until: FUTURO }, error: null });
    render(<Harness onSend={vi.fn()} />);

    const aviso = await screen.findByTestId('manutencao-composer-banner');
    expect(aviso).toHaveTextContent('WhatsApp em manutenção até');
    expect(aviso).toHaveTextContent('horário de Brasília');
    expect(aviso).toHaveTextContent('Seu rascunho está salvo.');
    expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
  });

  it('dentro da janela: Enter não envia e o texto continua no editor', async () => {
    edgeResponde({ data: { active: true, until: FUTURO }, error: null });
    const onSend = vi.fn();
    render(<Harness onSend={onSend} />);
    await screen.findByTestId('manutencao-composer-banner');

    const campo = screen.getByLabelText('Digite sua mensagem');
    fireEvent.keyDown(campo, { key: 'Enter' });

    expect(onSend).not.toHaveBeenCalled();
    expect((campo as HTMLTextAreaElement).value).toBe('mensagem pronta');
  });

  it('janela vencida no relógio do navegador: não trava nem avisa', async () => {
    edgeResponde({ data: { active: true, until: new Date(Date.now() - 60_000).toISOString() }, error: null });
    const onSend = vi.fn();
    render(<Harness onSend={onSend} />);

    await waitFor(() => expect(mocks.invoke).toHaveBeenCalled());
    expect(screen.queryByTestId('manutencao-composer-banner')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeEnabled();
  });

  it('sonda com erro não cala o atendente: compositor liberado', async () => {
    edgeResponde({ error: { message: 'offline' } });
    render(<Harness onSend={vi.fn()} />);

    await waitFor(() => expect(mocks.invoke).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('manutencao-composer-banner')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeEnabled();
  });
});
