/**
 * IA-080 — trilha gerar → usar → enviar de uma sugestão de IA.
 *
 * A sugestão inserida no rascunho fica marcada por contato. O envio consome a
 * marca ANTES de liberar o campo e só registra `copilot_feedback`
 * (feedback_type='edit_distance') depois do aceite do pipeline de envio. Falha
 * no envio não registra nada e devolve a marca para o retry.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ChangeEvent } from 'react';
import {
  markAiDraftOrigin,
  takeAiDraftOrigin,
  discardAiDraftOriginUnlessText,
  __resetAiDraftOriginsForTests,
} from '@/lib/aiDraftOrigin';

const mocks = vi.hoisted(() => ({
  inserts: [] as { table: string; payload: Record<string, unknown> }[],
  undoToast: vi.fn(),
  toast: vi.fn(),
  enviarSussurro: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      insert: async (payload: Record<string, unknown>) => {
        mocks.inserts.push({ table, payload });
        return { error: null };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  },
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), warn: vi.fn(), info: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })),
}));
vi.mock('@/lib/undoToast', () => ({ undoToast: (...args: unknown[]) => mocks.undoToast(...args) }));
vi.mock('@/lib/ai-vocabulary', () => ({ normalizeOperationalPriority: () => ({ value: null }) }));
vi.mock('@/hooks/ui/use-toast', () => ({ toast: (...args: unknown[]) => mocks.toast(...args) }));
vi.mock('@/hooks/chat/useConversationActions', () => ({
  useConversationActions: () => ({
    isFavorite: () => false,
    favoriteContact: vi.fn(),
    unfavoriteContact: vi.fn(),
    snoozeConversation: vi.fn(),
  }),
}));
vi.mock('@/hooks/chat/useWhisperMessagesMutation', () => ({
  useWhisperMessagesMutation: () => ({ enviarSussurro: mocks.enviarSussurro, isSendingWhisper: false }),
}));
vi.mock('@/vendor/promo-tarefas/hooks/tasks/useMyWorkItems', () => ({
  useMyWorkItems: () => ({ createAndGetId: vi.fn() }),
  tomorrowAtNine: () => new Date('2026-12-01T09:00:00.000Z'),
}));
vi.mock('@/hooks/system/useNavigationHistory', () => ({ navigateToView: vi.fn() }));
vi.mock('@/components/inbox/SlashCommands', () => ({}));

import { useChatPanelHandlers } from '../useChatPanelHandlers';

const CONTATO = '11111111-1111-4111-8111-111111111111';
const OUTRO_CONTATO = '22222222-2222-4222-8222-222222222222';

type OnSend = (content: string, replyToId?: string | null) => Promise<void> | void;

function montar(onSendMessage: OnSend, applySignature: (t: string) => string = (t) => t) {
  return renderHook(() =>
    useChatPanelHandlers({
      conversationId: 'conv-1',
      contactId: CONTATO,
      contactPhone: '5511999999999',
      instanceName: 'instancia-1',
      onSendMessage,
      editMessageApi: vi.fn(),
      applySignature,
      handleTypingStart: vi.fn(),
      handleTypingStop: vi.fn(),
      openDialog: vi.fn(),
      closeDialog: vi.fn(),
      handleSetActiveTool: vi.fn(),
    }),
  );
}

const feedbacks = () => mocks.inserts.filter((i) => i.table === 'copilot_feedback');

async function enviar(result: { current: ReturnType<typeof useChatPanelHandlers> }, texto: string) {
  act(() => result.current.setInputValue(texto));
  await act(async () => {
    await result.current.handleSend();
  });
}

beforeEach(() => {
  __resetAiDraftOriginsForTests();
  mocks.inserts.length = 0;
  mocks.undoToast.mockReset();
  mocks.toast.mockReset();
  mocks.enviarSussurro.mockReset();
});

describe('useChatPanelHandlers — trilha da sugestão de IA até o envio (IA-080)', () => {
  it('sugestão enviada sem edição registra 1 edit_distance "igual" depois do aceite', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const { result } = montar(onSend);
    markAiDraftOrigin(CONTATO, 'Seu pedido sai hoje.', 'aba_ia');

    await enviar(result, 'Seu pedido sai hoje.');

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(feedbacks()).toHaveLength(1);
    expect(feedbacks()[0].payload).toMatchObject({
      conversation_id: 'conv-1',
      contact_id: CONTATO,
      feedback_type: 'edit_distance',
      edit_level: 'igual',
      suggestion_text: 'Seu pedido sai hoje.',
      sent_text: 'Seu pedido sai hoje.',
    });
  });

  it('compara com o texto SEM a assinatura (o que o atendente editou)', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    const { result } = montar(onSend, (t) => `*Ana:*\n${t}`);
    markAiDraftOrigin(CONTATO, 'Bom dia!', 'radar');

    await enviar(result, 'Bom dia!');

    expect(onSend.mock.calls[0][0]).toBe('*Ana:*\nBom dia!');
    expect(feedbacks()[0].payload).toMatchObject({ edit_level: 'igual', sent_text: 'Bom dia!' });
  });

  it('sugestão muito alterada registra "muito"', async () => {
    const { result } = montar(vi.fn().mockResolvedValue(undefined));
    markAiDraftOrigin(CONTATO, 'Olá, posso ajudar?', 'sugestao_ia');

    await enviar(result, 'Pedido confirmado para sexta-feira às 10h.');

    expect(feedbacks()).toHaveLength(1);
    expect(feedbacks()[0].payload.edit_level).toBe('muito');
  });

  it('envio rejeitado pelo pipeline não registra nada e devolve a marca para o retry', async () => {
    const onSend = vi.fn().mockRejectedValue(new Error('falha no envio'));
    const { result } = montar(onSend);
    markAiDraftOrigin(CONTATO, 'Texto da IA', 'aba_ia');

    await enviar(result, 'Texto da IA');

    expect(feedbacks()).toHaveLength(0);
    expect(mocks.undoToast).not.toHaveBeenCalled();
    expect(takeAiDraftOrigin(CONTATO)?.text).toBe('Texto da IA');
  });

  it('marca de outro contato não é consumida', async () => {
    const { result } = montar(vi.fn().mockResolvedValue(undefined));
    markAiDraftOrigin(OUTRO_CONTATO, 'Texto da IA', 'aba_ia');

    await enviar(result, 'Texto da IA');

    expect(feedbacks()).toHaveLength(0);
    expect(takeAiDraftOrigin(OUTRO_CONTATO)?.text).toBe('Texto da IA');
  });

  it('sem marca (texto digitado) não registra nada', async () => {
    const { result } = montar(vi.fn().mockResolvedValue(undefined));
    await enviar(result, 'Texto digitado pelo atendente');
    expect(feedbacks()).toHaveLength(0);
  });

  it('sugestão nova inserida durante o voo pertence ao próximo envio', async () => {
    let liberar!: () => void;
    const onSend = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((r) => { liberar = r; }))
      .mockResolvedValue(undefined);
    const { result } = montar(onSend);
    markAiDraftOrigin(CONTATO, 'Primeira sugestão', 'aba_ia');

    act(() => result.current.setInputValue('Primeira sugestão'));
    let primeiro!: Promise<void>;
    act(() => { primeiro = result.current.handleSend(); });
    // Campo liberado (PK-21): a IA insere outra sugestão enquanto a 1ª está em voo.
    markAiDraftOrigin(CONTATO, 'Segunda sugestão', 'aba_ia');
    await act(async () => { liberar(); await primeiro; });

    expect(feedbacks()).toHaveLength(1);
    expect(feedbacks()[0].payload.suggestion_text).toBe('Primeira sugestão');
    expect(takeAiDraftOrigin(CONTATO)?.text).toBe('Segunda sugestão');
  });

  it('sugestão trocada por template antes do envio não registra feedback', async () => {
    const { result } = montar(vi.fn().mockResolvedValue(undefined));
    markAiDraftOrigin(CONTATO, 'Olá, posso ajudar?', 'sugestao_ia');
    act(() => result.current.setInputValue('Olá, posso ajudar?'));
    // Caminho do ChatPanel (substituirRascunho) ao escolher template/resposta rápida.
    discardAiDraftOriginUnlessText(CONTATO, 'Template: horário de atendimento 8h às 18h.');

    await enviar(result, 'Template: horário de atendimento 8h às 18h.');

    expect(feedbacks()).toHaveLength(0);
  });

  it('apagar o campo descarta a marca', async () => {
    const { result } = montar(vi.fn().mockResolvedValue(undefined));
    markAiDraftOrigin(CONTATO, 'Texto da IA', 'aba_ia');
    act(() => {
      result.current.handleInputChange({ target: { value: '' } } as ChangeEvent<HTMLTextAreaElement>);
    });

    await enviar(result, 'Texto novo digitado do zero');
    expect(feedbacks()).toHaveLength(0);
  });

  it('sussurro (nota interna) não conta como envio da sugestão', async () => {
    mocks.enviarSussurro.mockResolvedValue({ ok: true });
    const onSend = vi.fn().mockResolvedValue(undefined);
    const { result } = montar(onSend);
    markAiDraftOrigin(CONTATO, 'Texto da IA', 'aba_ia');
    act(() => result.current.setIsWhisper(true));

    await enviar(result, 'Texto da IA');

    expect(onSend).not.toHaveBeenCalled();
    expect(feedbacks()).toHaveLength(0);
    expect(takeAiDraftOrigin(CONTATO)).toBeNull();
  });
});
