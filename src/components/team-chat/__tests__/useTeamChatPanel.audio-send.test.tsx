import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';

/**
 * R2-INB-058 (#350-B) — `handleAudioSend` devolvia `undefined` em TODOS os
 * caminhos (inclusive falha). O `TextToAudioButton` lê esse retorno como
 * sucesso e descarta a prévia do áudio gerado. Contrato: `Promise<boolean>`,
 * `true` SÓ quando a mutação de envio confirma.
 */
const send = vi.hoisted(() => ({ mutateAsync: vi.fn() }));
const upload = vi.hoisted(() => ({ uploadTeamMedia: vi.fn() }));
const auth = vi.hoisted(() => ({
  profile: { id: 'user-1', role: 'admin' } as { id?: string; role?: string } | null,
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: auth.profile }),
}));

vi.mock('@/hooks/communication/useTextToSpeech', () => ({
  useTextToSpeech: () => ({ setVoiceId: vi.fn(), setSpeed: vi.fn() }),
  LOCAL_VOICE_ID: 'local',
}));

vi.mock('@/hooks/system/useUserSettings', () => ({
  useUserSettings: () => ({ settings: {}, isLoading: false }),
}));

vi.mock('@/hooks/chat/useTeamChat', () => ({
  useSendTeamMessage: () => send,
  useDeleteTeamMessage: () => ({ mutateAsync: vi.fn() }),
  useEditTeamMessage: () => ({ mutateAsync: vi.fn() }),
  useToggleMuteConversation: () => ({ mutate: vi.fn() }),
}));

vi.mock('@/hooks/team-chat/useTeamChatMutations', () => ({
  useRenameConversation: () => ({ mutateAsync: vi.fn() }),
  useRemoveConversationMember: () => ({ mutateAsync: vi.fn() }),
  useSetTeamMemberRole: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  useLeaveConversation: () => ({ mutateAsync: vi.fn() }),
  useDeleteConversation: () => ({ mutateAsync: vi.fn() }),
  useArchiveConversation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  useUnarchiveConversation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useDeleteConversation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useSetTeamMemberFlags: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
}));

vi.mock('@/hooks/team-chat/useTeamMessages', () => ({
  useTeamMessages: () => ({ messages: [], isLoading: false }),
}));

vi.mock('@/hooks/team-chat/useTeamMessageReactions', () => ({
  useTeamMessageReactions: () => ({}),
}));

vi.mock('@/hooks/team-chat/uploadTeamMedia', () => ({
  uploadTeamMedia: upload.uploadTeamMedia,
  TEAM_CHAT_FILES_BUCKET: 'team-chat-files',
}));

vi.mock('@/integrations/supabase/client', () => {
  // F85: o painel passou a abrir o canal de "digitando" (useTeamTyping) — o mock
  // precisa do canal, senão o renderHook morre em `supabase.channel is not a function`.
  const canal: Record<string, unknown> = {};
  canal.on = () => canal;
  canal.subscribe = () => canal;
  canal.send = vi.fn(() => Promise.resolve('ok'));
  return {
    supabase: { from: vi.fn(), storage: { from: vi.fn() }, channel: () => canal, removeChannel: () => Promise.resolve('ok') },
  };
});

import { toast } from 'sonner';
import { useTeamChatPanel } from '../useTeamChatPanel';

const conv = { id: 'conv-a' } as TeamConversation;
const blob = new Blob(['audio'], { type: 'audio/webm' });

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useTeamChatPanel — handleAudioSend sinaliza o resultado do envio (#350-B)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.profile = { id: 'user-1', role: 'admin' };
  });

  it('devolve true quando o upload e o envio confirmam', async () => {
    upload.uploadTeamMedia.mockResolvedValueOnce({
      mediaPath: 'conv-a/audio.webm',
      mediaBucket: 'team-chat-files',
    });
    send.mutateAsync.mockResolvedValueOnce({ id: 'msg-1' });

    const { result } = renderHook(() => useTeamChatPanel(conv), { wrapper });

    let enviado: unknown;
    await act(async () => { enviado = await result.current.handleAudioSend(blob); });

    expect(enviado).toBe(true);
    expect(send.mutateAsync).toHaveBeenCalledTimes(1);
    expect(send.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({
      conversationId: 'conv-a',
      mediaPath: 'conv-a/audio.webm',
      mediaBucket: 'team-chat-files',
      mediaType: 'audio',
    }));
  });

  /**
   * SL-072 — a gravação de áudio NÃO é sempre webm: o MediaRecorder do Safari
   * entrega `audio/mp4` (m4a) e o TTS do chat interno entrega `audio/mpeg`
   * (mp3). O upload declarava `webm` fixo, então o objeto ficava rotulado com
   * um formato que o navegador não toca. A extensão e o contentType têm de sair
   * do blob real.
   */
  it('declara no upload a extensão e o contentType reais de um áudio mp4 (Safari)', async () => {
    upload.uploadTeamMedia.mockResolvedValueOnce({
      mediaPath: 'user-1/conv-a/audio.m4a',
      mediaBucket: 'team-chat-files',
    });
    send.mutateAsync.mockResolvedValueOnce({ id: 'msg-1' });

    const { result } = renderHook(() => useTeamChatPanel(conv), { wrapper });

    const blobMp4 = new Blob(['audio'], { type: 'audio/mp4' });
    await act(async () => { await result.current.handleAudioSend(blobMp4); });

    expect(upload.uploadTeamMedia).toHaveBeenCalledWith(expect.objectContaining({
      file: blobMp4,
      extension: 'm4a',
      contentType: 'audio/mp4',
    }));
  });

  it('declara mp3 para o áudio gerado pelo TTS (audio/mpeg)', async () => {
    upload.uploadTeamMedia.mockResolvedValueOnce({
      mediaPath: 'user-1/conv-a/audio.mp3',
      mediaBucket: 'team-chat-files',
    });
    send.mutateAsync.mockResolvedValueOnce({ id: 'msg-2' });

    const { result } = renderHook(() => useTeamChatPanel(conv), { wrapper });

    const blobMp3 = new Blob(['audio'], { type: 'audio/mpeg' });
    await act(async () => { await result.current.handleAudioSend(blobMp3); });

    expect(upload.uploadTeamMedia).toHaveBeenCalledWith(expect.objectContaining({
      file: blobMp3,
      extension: 'mp3',
      contentType: 'audio/mpeg',
    }));
  });

  it('mantém webm para o blob gravado em webm (Chrome)', async () => {
    upload.uploadTeamMedia.mockResolvedValueOnce({
      mediaPath: 'user-1/conv-a/audio.webm',
      mediaBucket: 'team-chat-files',
    });
    send.mutateAsync.mockResolvedValueOnce({ id: 'msg-3' });

    const { result } = renderHook(() => useTeamChatPanel(conv), { wrapper });

    await act(async () => { await result.current.handleAudioSend(blob); });

    expect(upload.uploadTeamMedia).toHaveBeenCalledWith(expect.objectContaining({
      file: blob,
      extension: 'webm',
      contentType: 'audio/webm',
    }));
  });

  it('devolve false (e não chama upload nem envio) quando falta profile.id', async () => {
    auth.profile = { role: 'admin' };

    const { result } = renderHook(() => useTeamChatPanel(conv), { wrapper });

    let enviado: unknown;
    await act(async () => { enviado = await result.current.handleAudioSend(blob); });

    expect(enviado).toBe(false);
    expect(upload.uploadTeamMedia).not.toHaveBeenCalled();
    expect(send.mutateAsync).not.toHaveBeenCalled();
  });

  it('devolve false quando o upload não devolve locator', async () => {
    upload.uploadTeamMedia.mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useTeamChatPanel(conv), { wrapper });

    let enviado: unknown;
    await act(async () => { enviado = await result.current.handleAudioSend(blob); });

    expect(enviado).toBe(false);
    expect(send.mutateAsync).not.toHaveBeenCalled();
  });

  it('devolve false e avisa na tela quando o envio rejeita', async () => {
    upload.uploadTeamMedia.mockResolvedValueOnce({
      mediaPath: 'conv-a/audio.webm',
      mediaBucket: 'team-chat-files',
    });
    send.mutateAsync.mockRejectedValueOnce(new Error('offline'));

    const { result } = renderHook(() => useTeamChatPanel(conv), { wrapper });

    let enviado: unknown;
    await act(async () => { enviado = await result.current.handleAudioSend(blob); });

    expect(enviado).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Erro ao enviar áudio');
  });
});
