import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * TC-79/F-86: a mencao so pode sugerir quem participa da conversa. A versao anterior listava
 * todos os perfis do time (get_team_profiles), oferecendo gente que nao recebe a mensagem.
 */
const f = vi.hoisted(() => {
  const membros = { select: vi.fn(), eq: vi.fn() };
  membros.select.mockReturnValue(membros);
  membros.eq.mockReturnValue(membros);
  const perfis = { select: vi.fn(), in: vi.fn(), limit: vi.fn() };
  perfis.select.mockReturnValue(perfis);
  perfis.in.mockReturnValue(perfis);
  const rpcBuilder = { select: vi.fn(), limit: vi.fn() };
  rpcBuilder.select.mockReturnValue(rpcBuilder);
  const from = vi.fn(() => membros);
  return { membros, perfis, rpcBuilder, from, rpc: vi.fn() };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: f.from, rpc: f.rpc },
}));

import { MentionAutocomplete } from '@/components/inbox/chat/MentionAutocomplete';
import { mencionadosNoTexto, type AgentMention } from '@/components/inbox/chat/mentions';

const ana: AgentMention = { id: 'p-ana', name: 'Ana Souza', email: 'ana@promo.com', avatar_url: null };
const bia: AgentMention = { id: 'p-bia', name: 'Bia Lima', email: 'bia@promo.com', avatar_url: null };

describe('MentionAutocomplete — TC-79/F-86 (membros da conversa)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.from.mockImplementation(((tabela: string) =>
      tabela === 'profiles' ? f.perfis : f.membros) as never);
    f.membros.eq.mockResolvedValue({ data: [{ profile_id: 'p-ana' }], error: null });
    f.perfis.in.mockReturnValue(f.perfis);
    f.perfis.limit.mockResolvedValue({ data: [ana], error: null });
    f.rpc.mockReturnValue(f.rpcBuilder);
    f.rpcBuilder.limit.mockResolvedValue({ data: [ana, bia], error: null });
  });

  it('com conversa informada, sugere apenas quem e membro dela', async () => {
    render(
      <MentionAutocomplete
        inputValue="@"
        cursorPosition={1}
        onSelect={vi.fn()}
        onClose={vi.fn()}
        isOpen
        conversationId="conv-1"
      />,
    );

    await waitFor(() => expect(screen.getByText('Ana Souza')).toBeInTheDocument());
    expect(screen.queryByText('Bia Lima')).not.toBeInTheDocument();
    expect(f.membros.eq).toHaveBeenCalledWith('conversation_id', 'conv-1');
    // Nao cai no fallback de "todos os perfis do time" quando a conversa tem membros.
    expect(f.rpc).not.toHaveBeenCalledWith('get_team_profiles', expect.anything());
  });

  it('sem conversa informada (inbox), mantem todos os perfis do time', async () => {
    render(
      <MentionAutocomplete
        inputValue="@"
        cursorPosition={1}
        onSelect={vi.fn()}
        onClose={vi.fn()}
        isOpen
      />,
    );

    await waitFor(() => expect(screen.getByText('Bia Lima')).toBeInTheDocument());
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
    expect(f.membros.eq).not.toHaveBeenCalled();
  });
});

describe('mencionadosNoTexto — TC-79/F-86', () => {
  it('descarta quem foi apagado do texto antes do envio', () => {
    expect(mencionadosNoTexto('oi @Ana Souza, tudo bem?', [ana, bia])).toEqual(['p-ana']);
    expect(mencionadosNoTexto('oi pessoal', [ana, bia])).toEqual([]);
    expect(mencionadosNoTexto('oi @Ana Souza @Bia Lima', [ana, bia])).toEqual(['p-ana', 'p-bia']);
  });

  it('nao deixa o rotulo parcial casar por engano', () => {
    expect(mencionadosNoTexto('oi @Ana', [ana])).toEqual([]);
  });
});
