import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { UserMinus, LogOut, Users, Archive, ArchiveRestore } from 'lucide-react';
import type { TeamConversation, TeamMemberRole } from '@/hooks/team-chat/teamChatTypes';

interface MemberItem {
  id: string;
  name: string | null;
  avatar_url?: string | null;
  role?: TeamMemberRole;
}

/** Vocabulário do CHECK `team_conversation_members_member_role_check` em PT-BR. */
const ROLE_LABEL: Record<TeamMemberRole, string> = {
  owner: 'Dono',
  admin: 'Admin',
  member: 'Membro',
};

const ROLE_OPTIONS: TeamMemberRole[] = ['owner', 'admin', 'member'];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  conversation: TeamConversation;
  /** Renomear e excluir: a RLS de UPDATE/DELETE em team_conversations exige o created_by. */
  isGroupCreator: boolean;
  /** Remover membro: a RPC remove_team_member aceita dono (member_role) ou criador. */
  canManageMembers?: boolean;
  /**
   * Mudar o papel de um membro (RPC `set_team_member_role`). Sem a prop o papel
   * aparece só como selo — nunca um controle que o banco recusaria.
   */
  onChangeMemberRole?: (profileId: string, role: TeamMemberRole) => void;
  isRoleChangePending?: boolean;
  currentUserId: string;
  isRenamePending?: boolean;
  isRemovePending?: boolean;
  isLeavePending?: boolean;
  /** Mantida por compatibilidade com quem ja passa a prop; o caminho de exclusao saiu no ZAPP-03. */
  isDeletePending?: boolean;
  /** ZAPP-03: grupo arquivado (archived_at preenchido). */
  isArchived?: boolean;
  isArchivePending?: boolean;
  onRename: (name: string) => void;
  onRemoveMember: (profileId: string) => void;
  onLeave: () => void;
  onArchive?: () => void;
  onUnarchive?: () => void;
}

export function GroupManagementDialog({
  open,
  onOpenChange,
  conversation,
  isGroupCreator,
  canManageMembers = isGroupCreator,
  currentUserId,
  isRenamePending,
  isLeavePending,
  isArchived,
  isArchivePending,
  isRoleChangePending,
  onRename,
  onRemoveMember,
  onChangeMemberRole,
  onLeave,
  onArchive,
  onUnarchive,
}: Props) {
  const [name, setName] = useState(conversation.name ?? '');

  // `members` são linhas de team_conversation_members: o id do membro para "você" e
  // para a remoção é o profile_id (o id da linha não casa com nada na RLS).
  const members: MemberItem[] = (conversation.members ?? []).map(m => ({
    id: m.profile_id,
    name: m.profile?.name ?? null,
    avatar_url: m.profile?.avatar_url ?? null,
    role: m.member_role,
  }));

  // A RPC leave_team_group promove o membro mais antigo quando sai o último dono e
  // exclui o grupo quando sai o único membro: o aviso de saída diz o que vai acontecer.
  const membros = conversation.members ?? [];
  const eu = membros.find(m => m.profile_id === currentUserId);
  const souMembro = !!eu;
  const souDono = eu?.member_role === 'owner';
  const donos = membros.filter(m => m.member_role === 'owner').length;
  const saidaAviso = membros.length <= 1
    ? 'Você é o único membro: o grupo e as mensagens serão excluídos.'
    : souDono && donos === 1
      ? 'Você é o único dono: o membro mais antigo passa a ser o dono do grupo.'
      : 'Você precisará ser adicionado novamente para participar.';

  const handleRename = () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === conversation.name) return;
    onRename(trimmed);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-4 h-4" aria-hidden />
            Gerenciar grupo
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {isGroupCreator && (
            <div className="space-y-2">
              <Label htmlFor="group-name-input">Nome do grupo</Label>
              <div className="flex gap-2">
                <Input
                  id="group-name-input"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Nome do grupo"
                  maxLength={80}
                  onKeyDown={e => { if (e.key === 'Enter') handleRename(); }}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={isRenamePending || !name.trim() || name.trim() === conversation.name}
                  onClick={handleRename}
                >
                  {isRenamePending ? 'Salvando…' : 'Salvar'}
                </Button>
              </div>
            </div>
          )}

          {members.length > 0 && (
            <>
              <Separator />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pb-1">
                  Membros ({members.length})
                </p>
                <ul
                  className="space-y-0.5 max-h-52 overflow-y-auto pr-1"
                  aria-label="Membros do grupo"
                >
                  {members.map(member => {
                    const isMe = member.id === currentUserId;
                    const displayName = member.name ?? 'Sem nome';
                    return (
                      <li
                        key={member.id}
                        className="flex items-center gap-2 py-1 rounded hover:bg-muted/40 px-1"
                      >
                        <Avatar className="w-7 h-7 shrink-0">
                          <AvatarImage src={member.avatar_url ?? undefined} alt={displayName} />
                          <AvatarFallback className="text-3xs">
                            {displayName.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="flex-1 text-sm truncate">{displayName}</span>
                        {/*
                          O papel já existia no banco (`member_role`) e na regra das RPCs,
                          mas a lista não o mostrava nem deixava mudar: promover ou rebaixar
                          só dava por transferência total da posse. Quem pode gerenciar vê o
                          seletor (que já mostra o papel); os demais vêem o selo.
                        */}
                        {canManageMembers && !isMe && onChangeMemberRole ? (
                          <select
                            aria-label={`Papel de ${displayName}`}
                            value={member.role ?? 'member'}
                            disabled={isRoleChangePending}
                            onChange={e => onChangeMemberRole(member.id, e.target.value as TeamMemberRole)}
                            className="h-6 rounded border border-input bg-background px-1 text-3xs text-muted-foreground disabled:opacity-50"
                          >
                            {ROLE_OPTIONS.map(papel => (
                              <option key={papel} value={papel}>{ROLE_LABEL[papel]}</option>
                            ))}
                          </select>
                        ) : member.role ? (
                          <span className="text-3xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                            {ROLE_LABEL[member.role]}
                          </span>
                        ) : null}
                        {isMe && (
                          <span className="text-3xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                            você
                          </span>
                        )}
                        {canManageMembers && !isMe && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="w-7 h-7 text-destructive/60 hover:text-destructive hover:bg-destructive/10"
                                aria-label={`Remover ${displayName}`}
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remover membro</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Remover <strong>{displayName}</strong> do grupo?
                                  Eles precisarão ser adicionados novamente.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive hover:bg-destructive/90"
                                  onClick={() => onRemoveMember(member.id)}
                                >
                                  Remover
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          )}

          {souMembro && (
            <>
              <Separator />
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full justify-start gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={isLeavePending}
                  >
                    <LogOut className="w-4 h-4" aria-hidden />
                    {isLeavePending ? 'Saindo…' : 'Sair do grupo'}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Sair do grupo</AlertDialogTitle>
                    <AlertDialogDescription>
                      Sair de <strong>{conversation.name}</strong>? {saidaAviso}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive hover:bg-destructive/90"
                      onClick={onLeave}
                    >
                      Sair
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}

          {/* ZAPP-03: arquivar, nao apagar. O botao antigo chamava DELETE em
              team_conversations e levava junto mensagens e anexos por CASCADE,
              sem volta. Arquivar guarda o historico e tem desfazer. */}
          {isGroupCreator && onArchive && !isArchived && (
            <>
              <Separator />
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full justify-start gap-2"
                    disabled={isArchivePending}
                  >
                    <Archive className="w-4 h-4" aria-hidden />
                    {isArchivePending ? 'Arquivando…' : 'Arquivar grupo'}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Arquivar grupo</AlertDialogTitle>
                    <AlertDialogDescription>
                      Arquivar <strong>{conversation.name || 'este grupo'}</strong>? O grupo sai da lista de todo mundo, mas as mensagens e os anexos continuam guardados — dá para desarquivar depois.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={onArchive}>
                      Arquivar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}

          {isGroupCreator && onUnarchive && isArchived && (
            <>
              <Separator />
              <Button
                type="button"
                variant="ghost"
                className="w-full justify-start gap-2"
                disabled={isArchivePending}
                onClick={onUnarchive}
              >
                <ArchiveRestore className="w-4 h-4" aria-hidden />
                {isArchivePending ? 'Desarquivando…' : 'Desarquivar grupo'}
              </Button>
            </>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
