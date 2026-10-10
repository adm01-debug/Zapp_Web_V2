import React from 'react';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TalkXRecipientRowActions } from '../tracking/TalkXRecipientRowActions';
import type { TalkXRecipient } from '@/hooks/integrations/useTalkX';
import { toast } from 'sonner';

const rpcMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabaseHelpers', () => ({ supabase: { rpc: rpcMock } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

const baseRecipient: TalkXRecipient = {
  id: 'r1',
  campaign_id: 'c1',
  contact_id: 'ct1',
  personalized_message: 'Oi',
  status: 'failed',
  sent_at: '2026-01-01T10:00:00Z',
  delivered_at: null,
  error_message: 'timeout',
  manual_retry_count: 0,
  created_at: '2026-01-01T09:00:00Z',
  contacts: { name: 'João', phone: '+551****9999', nickname: null, company: null, avatar_url: null },
};

function wrap(recipient: TalkXRecipient = baseRecipient, onActionDone = vi.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TalkXRecipientRowActions recipient={recipient} onActionDone={onActionDone} />
    </QueryClientProvider>,
  );
  return onActionDone;
}

const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const confirm = (name: RegExp) => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }));

beforeEach(() => {
  vi.clearAllMocks();
  rpcMock.mockResolvedValue({ data: { ok: true }, error: null });
});

describe('TalkXRecipientRowActions', () => {
  it('mostra Reenviar só quando a linha é elegível', () => {
    wrap(baseRecipient);
    expect(screen.getByRole('button', { name: /^reenviar$/i })).toBeInTheDocument();

    const blockedCases: TalkXRecipient[] = [
      { ...baseRecipient, manual_retry_count: 3 },
      { ...baseRecipient, status: 'delivered' },
      { ...baseRecipient, can_retry: false },
    ];
    for (const recipient of blockedCases) {
      cleanup();
      wrap(recipient);
      expect(screen.queryByRole('button', { name: /^reenviar$/i })).not.toBeInTheDocument();
    }
  });

  it('Abrir conversa dispara open-contact-chat com contactId real', () => {
    const dispatch = vi.fn();
    vi.spyOn(window, 'dispatchEvent').mockImplementation(dispatch);
    wrap();
    click(/abrir conversa/i);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'open-contact-chat', detail: { contactId: 'ct1' } }));
  });

  it('Bloquear abre confirmação sem chamar RPC antes de confirmar', () => {
    wrap();
    click(/^bloquear$/i);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText(/bloquear contato/i)).toBeInTheDocument();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('confirmar bloqueio chama talkx_suppress_contact sem uuid vazio e chama onActionDone UMA vez', async () => {
    rpcMock.mockResolvedValue({ data: 'suppression-uuid-1', error: null });
    const onActionDone = wrap();
    click(/^bloquear$/i);
    confirm(/^bloquear$/i);

    await waitFor(() => expect(rpcMock).toHaveBeenCalledWith('talkx_suppress_contact', expect.objectContaining({
      p_campaign_id: 'c1',
      p_contact_id: 'ct1',
      p_reason_code: 'manual',
    })));
    const params = rpcMock.mock.calls[0][1] as Record<string, unknown>;
    expect(params.p_source_message_id).not.toBe('');
    expect(params.p_phone).not.toBe('');
    expect(vi.mocked(toast.success)).toHaveBeenCalled();
    expect(vi.mocked(toast.warning)).not.toHaveBeenCalled();
    await waitFor(() => expect(onActionDone).toHaveBeenCalledTimes(1));
  });

  it('bloqueio já suprimido mostra toast.warning sem sucesso duplicado', async () => {
    rpcMock.mockResolvedValue({ data: null, error: null });
    wrap();
    click(/^bloquear$/i);
    confirm(/^bloquear$/i);

    await waitFor(() => expect(vi.mocked(toast.warning)).toHaveBeenCalledWith(expect.stringMatching(/já estava bloqueado/i)));
    expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
  });

  it('falha real do bloqueio mostra erro e não chama onActionDone', async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error('db down') });
    const onActionDone = wrap();
    click(/^bloquear$/i);
    confirm(/^bloquear$/i);

    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalledWith('db down'));
    expect(onActionDone).not.toHaveBeenCalled();
  });

  it('Reenviar abre modal e NÃO chama a RPC antes de confirmar', () => {
    wrap();
    click(/^reenviar$/i);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText(/reenviar para joão/i)).toBeInTheDocument();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('confirmar reenvio chama retry_talkx_recipients e mostra sucesso', async () => {
    rpcMock.mockResolvedValue({ data: { ok: true, retried: 1 }, error: null });
    const onActionDone = wrap();
    click(/^reenviar$/i);
    confirm(/^reenviar$/i);

    await waitFor(() => expect(rpcMock).toHaveBeenCalledWith('retry_talkx_recipients', { p_campaign_id: 'c1', p_recipient_ids: ['r1'] }));
    await waitFor(() => expect(vi.mocked(toast.success)).toHaveBeenCalled());
    expect(vi.mocked(toast.warning)).not.toHaveBeenCalled();
    expect(onActionDone).toHaveBeenCalledTimes(1);
  });

  it('recusa do retry por erro vira toast.warning e não chama onActionDone', async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error('talkx_retry_recipient_suppressed') });
    const onActionDone = wrap();
    click(/^reenviar$/i);
    confirm(/^reenviar$/i);

    await waitFor(() => expect(vi.mocked(toast.warning)).toHaveBeenCalledWith(expect.stringMatching(/bloqueado/i)));
    expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
    expect(onActionDone).not.toHaveBeenCalled();
  });

  it('recusa do retry no corpo jsonb vira toast.warning', async () => {
    rpcMock.mockResolvedValue({ data: { ok: false, reason: 'talkx_retry_limit_reached' }, error: null });
    const onActionDone = wrap();
    click(/^reenviar$/i);
    confirm(/^reenviar$/i);

    await waitFor(() => expect(vi.mocked(toast.warning)).toHaveBeenCalledWith(expect.stringMatching(/limite/i)));
    expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
    expect(onActionDone).not.toHaveBeenCalled();
  });
});
