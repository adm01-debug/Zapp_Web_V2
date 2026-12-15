/**
 * Papel do membro no grupo — a gestão do grupo agora MUDA o papel, não só mostra.
 *
 * A coluna `member_role` e a RPC `set_team_member_role` (dono/admin/membro, com
 * recusa de rebaixar o último dono) já existiam no banco e nenhuma tela chamava:
 * `GroupManagementDialog` lia `member_role` só para o aviso de saída, então
 * promover ou rebaixar alguém só dava transferindo a posse inteira do grupo.
 *
 * Aqui o alvo é o que a tela entrega: quem pode gerenciar vê o papel e consegue
 * trocá-lo; quem não pode vê o papel como selo, sem controle que o banco recusaria.
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TeamConversation, TeamMember, TeamMemberRole } from '@/hooks/team-chat/teamChatTypes';

import { GroupManagementDialog } from '../GroupManagementDialog';

function membro(profileId: string, nome: string, role: TeamMemberRole): TeamMember {
  return {
    id: `m-${profileId}`,
    conversation_id: 'c-1',
    profile_id: profileId,
    joined_at: '2026-01-01T00:00:00.000Z',
    last_read_at: null,
    is_muted: false,
    member_role: role,
    profile: { id: profileId, name: nome, email: null, avatar_url: null, is_active: true },
  };
}

const conversa: TeamConversation = {
  id: 'c-1',
  type: 'group',
  name: 'Comercial',
  avatar_url: null,
  created_by: 'p-1',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  members: [membro('p-1', 'Ana', 'owner'), membro('p-2', 'Bruno', 'member')],
};

function renderizar(props: Partial<React.ComponentProps<typeof GroupManagementDialog>> = {}) {
  const onChangeMemberRole = vi.fn();
  render(
    <GroupManagementDialog
      open
      onOpenChange={vi.fn()}
      conversation={conversa}
      isGroupCreator
      currentUserId="p-1"
      onRename={vi.fn()}
      onRemoveMember={vi.fn()}
      onChangeMemberRole={onChangeMemberRole}
      onLeave={vi.fn()}
      {...props}
    />,
  );
  return { onChangeMemberRole };
}

describe('GroupManagementDialog — papel do membro', () => {
  it('quem gerencia vê o papel atual e promover chama set_team_member_role pelo handler', () => {
    const { onChangeMemberRole } = renderizar();

    const seletor = screen.getByLabelText('Papel de Bruno') as HTMLSelectElement;
    expect(seletor.value).toBe('member');

    fireEvent.change(seletor, { target: { value: 'admin' } });

    expect(onChangeMemberRole).toHaveBeenCalledWith('p-2', 'admin');
  });

  it('o seletor fica bloqueado enquanto o banco responde', () => {
    renderizar({ isRoleChangePending: true });

    expect((screen.getByLabelText('Papel de Bruno') as HTMLSelectElement).disabled).toBe(true);
  });

  it('sem permissão de gerenciar o papel aparece como selo, sem seletor', () => {
    renderizar({ isGroupCreator: false, canManageMembers: false, currentUserId: 'p-2' });

    expect(screen.queryByLabelText('Papel de Ana')).toBeNull();
    expect(screen.getByText('Dono')).toBeInTheDocument();
  });

  it('sem o handler de papel o bloco não oferece troca (nada que o banco recusaria)', () => {
    render(
      <GroupManagementDialog
        open
        onOpenChange={vi.fn()}
        conversation={conversa}
        isGroupCreator
        currentUserId="p-1"
        onRename={vi.fn()}
        onRemoveMember={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText('Papel de Bruno')).toBeNull();
    expect(screen.getByText('Membro')).toBeInTheDocument();
  });
});
