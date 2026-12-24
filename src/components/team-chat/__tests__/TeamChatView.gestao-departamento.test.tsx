import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * TC-005 — o botão de gestão de departamento tem de aparecer para quem o banco
 * autoriza.
 *
 * Antes desta correção `TeamChatView` renderizava `TeamConversationList` sem
 * `canManageDepartments`: a prop ficava `undefined` em todo o app e o botão
 * (`TeamConversationList.tsx:232`) nunca aparecia — nem para admin. A decisão de
 * quem gerencia é do banco (`is_admin_or_supervisor`, lida por
 * `useCRMAdminAccess`), o mesmo guard das RPCs de departamento.
 */

const h = vi.hoisted(() => ({
  admin: false as boolean | null,
  props: null as null | Record<string, unknown>,
}));

vi.mock('@/hooks/team-chat/useTeamConversations', () => ({
  useTeamConversations: () => ({ data: [], isLoading: false, isPending: false, refetch: vi.fn() }),
}));
vi.mock('@/hooks/chat/useTeamChatNotifications', () => ({
  useActiveTeamChatConversation: () => undefined,
}));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'perfil-1' }, profile: { name: 'Ana' } }),
}));
vi.mock('@/hooks/crm/useCRMAdminAccess', () => ({
  useCRMAdminAccess: () => h.admin,
}));
vi.mock('../TeamConversationList', () => ({
  TeamConversationList: (props: Record<string, unknown>) => {
    h.props = props;
    return <div data-testid="lista" />;
  },
}));
vi.mock('../TeamChatPanel', () => ({ TeamChatPanel: () => null }));
vi.mock('../TeamMemberDetails', () => ({ TeamMemberDetails: () => null }));
vi.mock('../NewConversationDialog', () => ({ NewConversationDialog: () => null }));

import { TeamChatView } from '../TeamChatView';

const renderTela = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TeamChatView />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  h.admin = false;
  h.props = null;
});

describe('TC-005 — gestão de departamento no Chat de Equipe', () => {
  it('admin pelo banco: a lista recebe canManageDepartments', async () => {
    h.admin = true;
    renderTela();

    await waitFor(() => expect(h.props?.canManageDepartments).toBe(true));
  });

  it('nome e id do usuário atual chegam à lista (o diálogo de gestão usa os dois)', async () => {
    h.admin = true;
    renderTela();

    await waitFor(() => expect(h.props?.currentUserName).toBe('Ana'));
    expect(h.props?.currentUserId).toBe('perfil-1');
  });

  it('sem autorização do banco: a lista recebe canManageDepartments=false', async () => {
    h.admin = false;
    renderTela();

    await waitFor(() => expect(h.props).not.toBeNull());
    expect(h.props?.canManageDepartments).toBe(false);
  });
});
