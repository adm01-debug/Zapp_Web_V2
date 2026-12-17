import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

vi.mock('@/hooks/team-chat/useActiveDepartments', () => ({
  useActiveDepartments: () => ({ data: [], isLoading: false }),
}));

const presenca = vi.hoisted(() => ({ mapa: {} as Record<string, string> }));

vi.mock('@/hooks/crm/useAgentPresence', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/hooks/crm/useAgentPresence')>();
  return { ...real, useAgentPresenceMap: () => presenca.mapa };
});

import { TeamConversationList } from '../TeamConversationList';
import type { TeamConversation } from '@/hooks/team-chat/teamChatTypes';

const EU_PROFILE = 'profile-eu';
const EU_AUTH = 'auth-eu';
const OUTRO_AUTH = 'auth-outro';

function direta(members?: TeamConversation['members']): TeamConversation {
  return {
    id: 'conv-1',
    type: 'direct',
    name: 'Fulano',
    avatar_url: null,
    created_by: null,
    created_at: '2026-12-13T10:00:00.000Z',
    updated_at: '2026-12-13T10:00:00.000Z',
    members,
  };
}

const MEMBROS: NonNullable<TeamConversation['members']> = [
  { id: 'm1', conversation_id: 'conv-1', profile_id: EU_PROFILE, joined_at: '', last_read_at: null, is_muted: false, profile: { id: EU_PROFILE, user_id: EU_AUTH, name: 'Eu', email: null, avatar_url: null, is_active: true } },
  { id: 'm2', conversation_id: 'conv-1', profile_id: 'profile-outro', joined_at: '', last_read_at: null, is_muted: false, profile: { id: 'profile-outro', user_id: OUTRO_AUTH, name: 'Fulano', email: null, avatar_url: null, is_active: true } },
];

describe('TeamConversationList — presença real (F73/TC66)', () => {
  beforeEach(() => { presenca.mapa = {}; });

  it('marca a bolinha do outro participante quando ele está online', () => {
    presenca.mapa = { [OUTRO_AUTH]: 'online' };
    render(createElement(TeamConversationList, {
      conversations: [direta(MEMBROS)], selectedId: null, onSelect: vi.fn(), currentUserId: EU_AUTH,
    }));

    expect(screen.getByTestId('presence-dot')).toBeInTheDocument();
    expect(screen.getByText('Online')).toHaveClass('sr-only');
  });

  it('não marca nada quando o outro está offline', () => {
    presenca.mapa = { [OUTRO_AUTH]: 'offline' };
    render(createElement(TeamConversationList, {
      conversations: [direta(MEMBROS)], selectedId: null, onSelect: vi.fn(), currentUserId: EU_AUTH,
    }));

    expect(screen.queryByTestId('presence-dot')).not.toBeInTheDocument();
  });

  it('lê a presença quando currentUserId é o profile id (TeamChatPanel)', () => {
    presenca.mapa = { [OUTRO_AUTH]: 'away' };
    render(createElement(TeamConversationList, {
      conversations: [direta(MEMBROS)], selectedId: null, onSelect: vi.fn(), currentUserId: EU_PROFILE,
    }));

    expect(screen.getByTestId('presence-dot')).toBeInTheDocument();
    expect(screen.getByText('Ausente')).toHaveClass('sr-only');
  });

  it('não atribui presença de grupo à conversa', () => {
    presenca.mapa = { [OUTRO_AUTH]: 'online' };
    const grupo = { ...direta(MEMBROS), type: 'group' as const, name: 'Grupo' };
    render(createElement(TeamConversationList, {
      conversations: [grupo], selectedId: null, onSelect: vi.fn(), currentUserId: EU_AUTH,
    }));

    expect(screen.queryByTestId('presence-dot')).not.toBeInTheDocument();
  });

  it('sem user_id no membro (cache antigo) não inventa presença', () => {
    presenca.mapa = { [OUTRO_AUTH]: 'online' };
    const semUserId = MEMBROS.map(m => m);
    for (const m of semUserId) delete m.profile?.user_id;
    render(createElement(TeamConversationList, {
      conversations: [direta(semUserId)], selectedId: null, onSelect: vi.fn(), currentUserId: EU_AUTH,
    }));

    expect(screen.queryByTestId('presence-dot')).not.toBeInTheDocument();
  });
});
