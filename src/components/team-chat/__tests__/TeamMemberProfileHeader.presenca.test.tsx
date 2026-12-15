import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MemberProfile } from '@/hooks/team-chat/useTeamMemberDetails';
import type { TeamConversation } from '@/hooks/chat/useTeamChat';
import type { PresenceStatus } from '@/hooks/crm/useAgentPresence';

/**
 * F73/TC-66 — o Team Chat mostrava "Online" para quem só tinha a conta ativa
 * (`is_active`), e a RPC get_team_profiles só devolve ativos: todo colega aparecia
 * online. Agora o status vem de `agent_presence` (mapa por auth user id).
 */

const f = vi.hoisted(() => ({
  presence: {} as Record<string, PresenceStatus>,
  groupMembers: [] as MemberProfile[],
}));

vi.mock('@/hooks/crm/useAgentPresence', () => ({ useAgentPresenceMap: () => f.presence }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'p-1' } }) }));
vi.mock('@/hooks/team-chat/useTeamMemberDetails', () => ({
  useTeamMemberDetails: () => ({ memberProfile: null, isLoading: false, groupMembers: f.groupMembers }),
}));

import { DirectProfileHeader } from '../TeamMemberProfileHeader';
import { TeamMemberDetails } from '../TeamMemberDetails';

function perfil(id: string, userId: string | null, name = 'Bruno'): MemberProfile {
  return {
    id, user_id: userId, name, email: null, phone: null, avatar_url: null, job_title: null,
    department: null, role: 'agent', is_active: true, created_at: '2024-01-01T00:00:00.000Z', birthday: null,
  };
}

describe('DirectProfileHeader — presença real', () => {
  beforeEach(() => { f.presence = {}; });

  it('conta ativa sem linha de presença aparece Offline e sem bolinha', () => {
    render(<DirectProfileHeader memberProfile={perfil('p-2', 'u-2')} isLoading={false} />);
    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(screen.queryByText('Online')).toBeNull();
    expect(screen.queryByTestId('presence-dot')).toBeNull();
  });

  it('presença online pelo auth user id mostra Online com bolinha verde', () => {
    f.presence = { 'u-2': 'online' };
    render(<DirectProfileHeader memberProfile={perfil('p-2', 'u-2')} isLoading={false} />);
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByTestId('presence-dot').className).toContain('bg-success');
  });

  it('presença away mostra Ausente', () => {
    f.presence = { 'u-2': 'away' };
    render(<DirectProfileHeader memberProfile={perfil('p-2', 'u-2')} isLoading={false} />);
    expect(screen.getByText('Ausente')).toBeInTheDocument();
    expect(screen.getByTestId('presence-dot').className).toContain('bg-status-away');
  });

  it('a chave é o auth user id, não o profile id', () => {
    f.presence = { 'p-2': 'online' };
    render(<DirectProfileHeader memberProfile={perfil('p-2', 'u-2')} isLoading={false} />);
    expect(screen.getByText('Offline')).toBeInTheDocument();
  });

  it('alternar entre loading e carregado não quebra a ordem dos hooks', () => {
    f.presence = { 'u-2': 'online' };
    const { rerender } = render(<DirectProfileHeader memberProfile={null} isLoading />);
    rerender(<DirectProfileHeader memberProfile={perfil('p-2', 'u-2')} isLoading={false} />);
    expect(screen.getByText('Online')).toBeInTheDocument();
  });
});

describe('TeamMemberDetails — bolinha dos membros do grupo', () => {
  const grupo = {
    id: 'g-1', type: 'group', name: 'Comercial', avatar_url: null, created_by: null,
    created_at: '2024-01-01T00:00:00.000Z', updated_at: '2024-01-01T00:00:00.000Z',
    members: [
      { id: 'm-1', conversation_id: 'g-1', profile_id: 'p-1', joined_at: '', last_read_at: null, is_muted: false },
      { id: 'm-2', conversation_id: 'g-1', profile_id: 'p-2', joined_at: '', last_read_at: null, is_muted: false },
    ],
  } as TeamConversation;

  it('só quem está online/away ganha bolinha', () => {
    f.groupMembers = [perfil('p-1', 'u-1', 'Ana'), perfil('p-2', 'u-2', 'Bruno')];
    f.presence = { 'u-1': 'online' };
    render(<TeamMemberDetails conversation={grupo} onClose={vi.fn()} />);
    fireEvent.click(screen.getByText('Membros (2)'));

    const dots = screen.getAllByTestId('presence-dot');
    expect(dots).toHaveLength(1);
    expect(dots[0]).toHaveAttribute('title', 'Online');
  });
});
