import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TeamSystemNoticeItem } from '../TeamSystemNoticeItem';
import { isSystemNotice } from '@/hooks/team-chat/systemNotice';
import type { TeamMessage } from '@/hooks/team-chat/teamChatTypes';

const msg = {
  id: 'm1',
  sender_id: null as unknown as string,
  message_type: 'system',
  content: 'Fluxo falhou\nO fluxo **parou**.',
  created_at: '2026-12-25T12:00:00Z',
} as TeamMessage;

describe('aviso de sistema no chat interno', () => {
  it('só mensagem sem remetente conta como aviso', () => {
    expect(isSystemNotice(msg)).toBe(true);
    // Usuário pode gravar `system` com o próprio id: continua mensagem comum.
    expect(isSystemNotice({ sender_id: 'u1', message_type: 'system' })).toBe(false);
  });

  it('mostra o selo, o título e o texto puro, sem ações de copiar', () => {
    render(<TeamSystemNoticeItem msg={msg} showDate={false} />);
    expect(screen.getByText('Aviso do sistema')).toBeInTheDocument();
    expect(screen.getByText('Fluxo falhou')).toBeInTheDocument();
    expect(screen.getByText('O fluxo **parou**.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
