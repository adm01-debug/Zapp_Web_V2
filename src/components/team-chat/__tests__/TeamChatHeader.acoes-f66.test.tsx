/**
 * F66 — ações do cabeçalho do Team Chat: fixar, arquivar, renomear, sair e
 * transferir propriedade. Antes Fixar/Arquivar eram itens `disabled` e o Panel
 * não passava os callbacks de renomear/sair/transferir (os diálogos existiam,
 * mas não eram montados). Aqui: o cabeçalho mostra e dispara cada ação, a lista
 * respeita fixada/arquivada e o diálogo de grupo usa o profile_id do membro.
 */
import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import type { TeamConversation } from '@/hooks/team-chat/teamChatTypes';

vi.mock('../MoveDepartmentDialog', () => ({ MoveDepartmentDialog: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('@/hooks/team-chat/useActiveDepartments', () => ({
  useActiveDepartments: () => ({ data: [], isLoading: false }),
}));

// Radix DropdownMenu não abre sob jsdom (mesmo padrão de MoveDepartmentDialog.test).
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => (
    <button type="button" onClick={onClick} disabled={disabled}>{children}</button>
  ),
  DropdownMenuLabel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DropdownMenuSeparator: () => <hr />,
}));

import { TeamChatHeader } from '../TeamChatHeader';
import { TeamConversationList } from '../TeamConversationList';
import { GroupManagementDialog } from '../GroupManagementDialog';
import { TooltipProvider } from '@/components/ui/tooltip';

const grupo = {
  id: 'conv-1', type: 'group', name: 'Time Comercial', avatar_url: null, created_by: 'u1',
  created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z',
  members: [
    { id: 'row-1', conversation_id: 'conv-1', profile_id: 'u1', joined_at: '', last_read_at: null, is_muted: false, profile: { id: 'u1', name: 'Ana', email: null, avatar_url: null, is_active: true } },
    { id: 'row-2', conversation_id: 'conv-1', profile_id: 'u2', joined_at: '', last_read_at: null, is_muted: false, profile: { id: 'u2', name: 'Bruno', email: null, avatar_url: null, is_active: true } },
  ],
} as unknown as TeamConversation;

const base = { voiceId: 'v1', speed: 1, showSearch: false, onBack: vi.fn(), onVoiceChange: vi.fn(), onSpeedChange: vi.fn() };

function renderHeader(props: Partial<Parameters<typeof TeamChatHeader>[0]> = {}) {
  return render(<TooltipProvider><TeamChatHeader conversation={grupo} {...base} {...props} /></TooltipProvider>);
}

describe('TeamChatHeader — fixar/arquivar', () => {
  it('sem callback não há item (nem placeholder desabilitado)', () => {
    renderHeader();
    expect(screen.queryByRole('button', { name: /Fixar conversa/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Arquivar/ })).toBeNull();
  });

  it('itens habilitados disparam o callback e o rótulo segue o estado', () => {
    const onTogglePin = vi.fn();
    const onToggleArchive = vi.fn();
    const { rerender } = renderHeader({ onTogglePin, onToggleArchive });

    const fixar = screen.getByRole('button', { name: 'Fixar conversa' });
    expect(fixar).not.toBeDisabled();
    fireEvent.click(fixar);
    fireEvent.click(screen.getByRole('button', { name: 'Arquivar' }));
    expect(onTogglePin).toHaveBeenCalledTimes(1);
    expect(onToggleArchive).toHaveBeenCalledTimes(1);

    rerender(<TooltipProvider><TeamChatHeader conversation={grupo} {...base} pinned archived onTogglePin={onTogglePin} onToggleArchive={onToggleArchive} /></TooltipProvider>);
    expect(screen.getByRole('button', { name: 'Desafixar conversa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desarquivar' })).toBeInTheDocument();
  });
});

describe('TeamChatHeader — renomear, sair, transferir', () => {
  it('criador vê Renomear, Transferir propriedade e Sair (F46: a RPC promove outro dono)', () => {
    const onRenameGroup = vi.fn();
    const onTransfer = vi.fn();
    const onLeaveGroup = vi.fn();
    renderHeader({ isGroupCreator: true, canTransfer: true, onRenameGroup, onLeaveGroup, onTransfer });

    fireEvent.click(screen.getByRole('button', { name: 'Renomear grupo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Transferir propriedade' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sair do grupo' }));
    expect(onRenameGroup).toHaveBeenCalledTimes(1);
    expect(onTransfer).toHaveBeenCalledTimes(1);
    expect(onLeaveGroup).toHaveBeenCalledTimes(1);
  });

  it('membro comum vê Sair do grupo e não vê Renomear', () => {
    const onLeaveGroup = vi.fn();
    renderHeader({ isGroupCreator: false, canTransfer: false, onRenameGroup: vi.fn(), onLeaveGroup, onTransfer: vi.fn() });

    fireEvent.click(screen.getByRole('button', { name: 'Sair do grupo' }));
    expect(onLeaveGroup).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Renomear grupo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Transferir propriedade' })).toBeNull();
  });

  it('em chat direto não oferece transferir (a RPC só aceita grupo)', () => {
    render(
      <TooltipProvider>
        <TeamChatHeader conversation={{ ...grupo, type: 'direct' }} {...base} canTransfer onTransfer={vi.fn()} />
      </TooltipProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Transferir propriedade' })).toBeNull();
  });
});

describe('TeamConversationList — fixadas e arquivadas', () => {
  const conv = (id: string, name: string, extra: Partial<TeamConversation> = {}) => ({
    id, type: 'group', name, avatar_url: null, created_by: null, created_at: '', updated_at: '', members: [], ...extra,
  }) as TeamConversation;
  const conversas = [
    conv('a', 'Alfa'),
    conv('b', 'Bravo', { pinned_by_me: true }),
    conv('c', 'Charlie', { archived_by_me: true }),
    conv('d', 'Delta'),
  ];
  const nomes = () => within(screen.getByRole('list', { name: 'Conversas' }))
    .getAllByRole('listitem').map(li => li.textContent ?? '');

  it('fixada vem primeiro, arquivada fica fora de "Todos" e a ordem do resto se mantém', () => {
    render(<TeamConversationList conversations={conversas} selectedId={null} onSelect={vi.fn()} />);
    const lista = nomes();
    expect(lista).toHaveLength(3);
    expect(lista[0]).toContain('Bravo');
    expect(lista[1]).toContain('Alfa');
    expect(lista[2]).toContain('Delta');
  });

  it('o filtro "Arquivadas" mostra só as arquivadas', () => {
    render(<TeamConversationList conversations={conversas} selectedId={null} onSelect={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Arquivadas' }));
    const lista = nomes();
    expect(lista).toHaveLength(1);
    expect(lista[0]).toContain('Charlie');
  });
});

describe('GroupManagementDialog — membros vêm da linha de membership', () => {
  it('mostra o nome do profile, marca "você" e remove pelo profile_id', () => {
    const onRemoveMember = vi.fn();
    render(
      <GroupManagementDialog open onOpenChange={vi.fn()} conversation={grupo} isGroupCreator currentUserId="u1"
        onRename={vi.fn()} onRemoveMember={onRemoveMember} onLeave={vi.fn()} />,
    );
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeInTheDocument();
    expect(screen.getByText('você')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remover Bruno' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(onRemoveMember).toHaveBeenCalledWith('u2');
  });
});

describe('GroupManagementDialog — sair com promoção de dono (F46)', () => {
  const comPapeis = (papeis: Record<string, 'owner' | 'member'>, membros = grupo.members!) => ({
    ...grupo,
    members: membros.map(m => ({ ...m, member_role: papeis[m.profile_id] ?? 'member' })),
  }) as TeamConversation;
  const abrirSaida = () => fireEvent.click(screen.getByRole('button', { name: 'Sair do grupo' }));

  it('o criador e único dono vê Sair e o aviso de promoção do membro mais antigo', () => {
    const onLeave = vi.fn();
    render(
      <GroupManagementDialog open onOpenChange={vi.fn()} conversation={comPapeis({ u1: 'owner' })} isGroupCreator
        currentUserId="u1" onRename={vi.fn()} onRemoveMember={vi.fn()} onLeave={onLeave} />,
    );
    abrirSaida();
    expect(screen.getByText(/o membro mais antigo passa a ser o dono do grupo/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('único membro é avisado de que o grupo e as mensagens serão excluídos', () => {
    render(
      <GroupManagementDialog open onOpenChange={vi.fn()} conversation={comPapeis({ u1: 'owner' }, [grupo.members![0]])}
        isGroupCreator currentUserId="u1" onRename={vi.fn()} onRemoveMember={vi.fn()} onLeave={vi.fn()} />,
    );
    abrirSaida();
    expect(screen.getByText(/o grupo e as mensagens serão excluídos/)).toBeInTheDocument();
  });

  it('membro comum vê o aviso padrão e não vê remover', () => {
    render(
      <GroupManagementDialog open onOpenChange={vi.fn()} conversation={comPapeis({ u1: 'owner' })} isGroupCreator={false}
        currentUserId="u2" onRename={vi.fn()} onRemoveMember={vi.fn()} onLeave={vi.fn()} />,
    );
    expect(screen.queryByRole('button', { name: /^Remover / })).toBeNull();
    abrirSaida();
    expect(screen.getByText(/precisará ser adicionado novamente/)).toBeInTheDocument();
  });

  it('dono promovido (não criador) remove membros, mas não renomeia (RLS exige created_by)', () => {
    const onRemoveMember = vi.fn();
    render(
      <GroupManagementDialog open onOpenChange={vi.fn()} conversation={comPapeis({ u2: 'owner' })} isGroupCreator={false}
        canManageMembers currentUserId="u2" onRename={vi.fn()} onRemoveMember={onRemoveMember} onLeave={vi.fn()} />,
    );
    expect(screen.queryByLabelText('Nome do grupo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Ana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(onRemoveMember).toHaveBeenCalledWith('u1');
  });
});
