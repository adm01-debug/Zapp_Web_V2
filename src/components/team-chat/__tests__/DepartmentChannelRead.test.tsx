import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), rpc: h.rpc } }));
vi.mock('@/hooks/team-chat/useActiveDepartments', () => ({
  useActiveDepartments: () => ({ data: [{ id: 'd1', name: 'Vendas', is_active: true }, { id: 'd2', name: 'Compras', is_active: true }], isLoading: false }),
}));
vi.mock('@/hooks/crm/useAgentPresence', async (original) => ({
  ...(await original<typeof import('@/hooks/crm/useAgentPresence')>()), useAgentPresenceMap: () => ({}),
}));

import { TeamConversationList } from '../TeamConversationList';
import type { TeamConversation } from '@/hooks/team-chat/teamChatTypes';

const MEU = { id: 'c1', type: 'department', department_id: 'd1', name: 'Vendas' } as unknown as TeamConversation;
const msg = (i: number, resto = {}) => ({
  message_id: `m${i}`, sender_name: 'Ana', content: `texto ${i}`, message_type: 'text', has_attachment: false, is_deleted: false,
  created_at: new Date(Date.UTC(2026, 11, 27, 12, 0, 60 - i)).toISOString(), ...resto,
});

function abrir(canReadDepartmentChannels?: boolean) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <TeamConversationList conversations={[MEU]} selectedId={null} onSelect={vi.fn()} canManageDepartments canReadDepartmentChannels={canReadDepartmentChannels} />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe('canal de outro departamento', () => {
  beforeEach(() => { h.rpc.mockReset(); });

  it('quem não é administrador não vê a opção, mesmo gerindo departamentos', async () => {
    const user = abrir(undefined);
    await user.click(screen.getByRole('tab', { name: 'Deptos' }));
    expect(screen.queryByRole('list', { name: 'Canais de outros departamentos' })).not.toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('o administrador vê só os departamentos de que não participa, e nada é lido antes do clique', async () => {
    const user = abrir(true);
    expect(screen.queryByRole('list', { name: 'Canais de outros departamentos' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Deptos' }));
    expect(screen.getByRole('button', { name: 'Ler o canal Compras' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ler o canal Vendas' })).not.toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('abre só para ler, avisa que ficou registrado e lê uma vez por abertura', async () => {
    h.rpc.mockResolvedValue({ data: [msg(1), msg(2, { is_deleted: true, content: 'original' }), msg(3, { has_attachment: true })], error: null });
    const user = abrir(true);
    await user.click(screen.getByRole('tab', { name: 'Deptos' }));
    await user.click(screen.getByRole('button', { name: 'Ler o canal Compras' }));
    await waitFor(() => expect(screen.getByText('texto 1')).toBeInTheDocument());
    expect(screen.getByText(/ficou registrada na auditoria/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent).filter((t) => t?.includes('Ana'))).toHaveLength(3);
    expect(screen.queryByText('original')).not.toBeInTheDocument();
    expect(screen.getByText(/visível só para quem participa/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /mensagem/i })).not.toBeInTheDocument();
    window.dispatchEvent(new Event('focus'));
    expect(h.rpc).toHaveBeenCalledTimes(1);
    expect(h.rpc).toHaveBeenCalledWith('read_department_channel', { p_department_id: 'd2', p_before: null, p_limit: 50 });
  });

  it('página cheia oferece as anteriores a partir da mais antiga', async () => {
    const cheia = Array.from({ length: 50 }, (_, i) => msg(i));
    h.rpc.mockResolvedValueOnce({ data: cheia, error: null }).mockResolvedValueOnce({ data: [msg(50, { content: 'a primeira' })], error: null });
    const user = abrir(true);
    await user.click(screen.getByRole('tab', { name: 'Deptos' }));
    await user.click(screen.getByRole('button', { name: 'Ler o canal Compras' }));
    await user.click(await screen.findByRole('button', { name: 'Ver mensagens anteriores' }));
    await waitFor(() => expect(screen.getByText('a primeira')).toBeInTheDocument());
    expect(h.rpc.mock.calls[1][1].p_before).toBe(cheia[49].created_at);
    expect(screen.queryByRole('button', { name: 'Ver mensagens anteriores' })).not.toBeInTheDocument();
  });

  it.each([['42501', /Só o administrador/], ['P0002', /ainda não tem canal/], ['08006', /Tente de novo/]])('recusa %s vira explicação, sem tentar sozinha', async (code, texto) => {
    h.rpc.mockResolvedValue({ data: null, error: { code } });
    const user = abrir(true);
    await user.click(screen.getByRole('tab', { name: 'Deptos' }));
    await user.click(screen.getByRole('button', { name: 'Ler o canal Compras' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });
});
