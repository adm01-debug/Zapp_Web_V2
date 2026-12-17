/**
 * GO-10 ? "No WhatsApp": fixar e silenciar a conversa no aparelho.
 *
 * Contrato travado aqui (UI):
 * 1) o submenu aparece no menu do cabe?alho s? quando a inst?ncia Evolution ?
 *    conhecida (sem inst?ncia n?o h? como chamar a edge);
 * 2) o JID sai completo (@s.whatsapp.net) a partir do telefone do contato;
 * 3) o clique em cada item chama a a??o correspondente com a inst?ncia e o JID;
 * 4) silenciar manda a dura??o em segundos (8 h);
 * 5) `notSupported` (v2 n?o tem /chat/pin) vira aviso na tela, n?o erro mudo.
 *
 * O elo hook ? action do roteador ? provado em
 * `src/hooks/evolution/__tests__/useEvolutionMessaging.test.ts` (as quatro a??es
 * existem no conjunto lido do fonte da edge).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({
  core: { callApi: vi.fn(), withToast: vi.fn(), isLoading: false },
  pinChat: vi.fn(), unpinChat: vi.fn(), muteChat: vi.fn(), unmuteChat: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/hooks/evolution/useEvolutionApiCore', () => ({ useEvolutionApiCore: () => h.core }));
vi.mock('@/hooks/evolution/useEvolutionMessaging', () => ({
  useEvolutionMessaging: () => ({
    pinChat: h.pinChat, unpinChat: h.unpinChat, muteChat: h.muteChat, unmuteChat: h.unmuteChat,
  }),
}));
vi.mock('sonner', () => ({ toast: { error: h.toastError, success: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenuSub: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuSubTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuSubContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={disabled}>{children}</button>
  ),
}));

import { ChatWhatsAppChatMenu } from '../ChatWhatsAppChatMenu';

const instanceName = 'evolution-go-rxj2';
const phone = '5511999999999';
const jid = `${phone}@s.whatsapp.net`;

describe('ChatWhatsAppChatMenu (GO-10)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.pinChat.mockResolvedValue({ success: true });
    h.unpinChat.mockResolvedValue({ success: true });
    h.muteChat.mockResolvedValue({ success: true });
    h.unmuteChat.mockResolvedValue({ success: true });
  });

  it('os quatro itens aparecem com o r?tulo de produto', () => {
    render(<ChatWhatsAppChatMenu instanceName={instanceName} phone={phone} />);
    expect(screen.getByText('No WhatsApp')).toBeTruthy();
    expect(screen.getByText('Fixar conversa')).toBeTruthy();
    expect(screen.getByText('Desafixar conversa')).toBeTruthy();
    expect(screen.getByText(/Silenciar por 8 horas/)).toBeTruthy();
    expect(screen.getByText(/Reativar notifica/i)).toBeTruthy();
  });

  it('fixar manda a inst?ncia e o JID completo', async () => {
    render(<ChatWhatsAppChatMenu instanceName={instanceName} phone={phone} />);
    fireEvent.click(screen.getByText('Fixar conversa'));
    await waitFor(() => expect(h.pinChat).toHaveBeenCalledWith(instanceName, jid));
  });

  it('silenciar manda a dura??o de 8 h em segundos', async () => {
    render(<ChatWhatsAppChatMenu instanceName={instanceName} phone={phone} />);
    fireEvent.click(screen.getByText(/Silenciar por 8 horas/));
    await waitFor(() => expect(h.muteChat).toHaveBeenCalledWith(instanceName, jid, 8 * 3600));
  });

  it('telefone que j? vem em formato JID ? repassado sem duplicar o dom?nio', async () => {
    render(<ChatWhatsAppChatMenu instanceName={instanceName} phone={jid} />);
    fireEvent.click(screen.getByText(/Reativar notifica/i));
    await waitFor(() => expect(h.unmuteChat).toHaveBeenCalledWith(instanceName, jid));
  });

  it('notSupported da v2 vira aviso na tela', async () => {
    h.pinChat.mockResolvedValue({ notSupported: true });
    render(<ChatWhatsAppChatMenu instanceName={instanceName} phone={phone} />);
    fireEvent.click(screen.getByText('Fixar conversa'));
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(String(h.toastError.mock.calls[0][0])).toMatch(/exclusivo da Evolution GO/i);
  });
});