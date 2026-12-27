import { useState } from 'react';
import { TeamConversation } from '@/hooks/team-chat/teamChatTypes';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MoveDepartmentDialog } from './MoveDepartmentDialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ArrowLeft,
  ArrowLeftRight,
  Building2,
  Users,
  User,
  UserPlus,
  PanelRightOpen,
  PanelRightClose,
  Search,
  MoreVertical,
  Archive,
  Bell,
  BellOff,
  Pin,
  BarChart2,
  Activity,
  Volume2,
  Pencil,
  LogOut,
  Paperclip,
} from 'lucide-react';

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5] as const;

interface TeamChatHeaderProps {
  conversation: TeamConversation;
  showDetails?: boolean;
  voiceId: string;
  speed: number;
  showSearch: boolean;
  showStats?: boolean;
  showPerformance?: boolean;
  showFiles?: boolean;
  isMuted?: boolean;
  canTransfer?: boolean;
  /**
   * E035: colegas na conversa agora (presenca Realtime privada). Sem
   * `useTeamPresence` montado, o chat de equipe nao mostrava quem estava la.
   */
  onlineCount?: number;
  onlineNames?: string[];
  /** Move a conversa de departamento (RPC guardada). Vem de `useTeamChatPanel`. */
  canTransferDepartment?: boolean;
  isGroupCreator?: boolean;
  onBack: () => void;
  onToggleDetails?: () => void;
  onToggleSearch?: () => void;
  onToggleStats?: () => void;
  onTogglePerformance?: () => void;
  onToggleFiles?: () => void;
  onAddMembers?: () => void;
  onVoiceChange: (voiceId: string) => void;
  onSpeedChange: (speed: number) => void;
  onToggleMute?: () => void;
  onTransfer?: () => void;
  onRenameGroup?: () => void;
  onLeaveGroup?: () => void;
  /** Fixar/arquivar da membership do usuário; sem callback o item não aparece. */
  pinned?: boolean;
  archived?: boolean;
  onTogglePin?: () => void;
  onToggleArchive?: () => void;
}

export function TeamChatHeader({
  conversation,
  showDetails,
  voiceId: _voiceId,
  speed,
  showSearch,
  showStats,
  showPerformance,
  showFiles,
  isMuted,
  canTransfer,
  onlineCount = 0,
  onlineNames = [],
  canTransferDepartment,
  isGroupCreator,
  onBack,
  onToggleDetails,
  onToggleSearch,
  onToggleStats,
  onTogglePerformance,
  onToggleFiles,
  onAddMembers,
  onVoiceChange: _onVoiceChange,
  onSpeedChange,
  onToggleMute,
  onTransfer,
  onRenameGroup,
  onLeaveGroup,
  pinned,
  archived,
  onTogglePin,
  onToggleArchive,
}: TeamChatHeaderProps) {
  const isGroup = conversation.type === 'group';
  // O diálogo fica montado com o cabeçalho para sobreviver ao erro do banco
  // (fechar no erro esconderia o motivo de a conversa não ter mudado).
  const [showMoveDepartment, setShowMoveDepartment] = useState(false);

  return (
    <div className="flex items-center justify-between px-3 md:px-5 h-[56px] md:h-[65px] pr-24 border-b border-border bg-card shrink-0" role="banner" aria-label="Cabeçalho da conversa">
      <div className="flex items-center gap-2 md:gap-3 min-w-0">
        <Button variant="ghost" size="icon" className="md:hidden shrink-0 w-8 h-8" onClick={onBack} aria-label="Voltar para lista de conversas">
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <Avatar className="w-9 h-9 md:w-10 md:h-10 shrink-0">
          <AvatarImage src={conversation.avatar_url || undefined} alt={conversation.name || 'Avatar'} />
          <AvatarFallback className="bg-primary/10 text-primary">
            {conversation.type === 'group' ? <Users className="w-4 h-4" /> : <User className="w-4 h-4" />}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-[15px] text-foreground truncate">{conversation.name}</h3>
          <p className="text-xs text-muted-foreground" data-testid="team-online-status">
            {conversation.type === 'group'
              ? `${conversation.members?.length || 0} membros`
              : 'Chat direto'}
            {onlineCount > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400">
                {' · '}
                {onlineCount} online
                {onlineNames.length > 0 && (
                  <span className="text-muted-foreground"> ({onlineNames.slice(0, 3).join(', ')}{onlineNames.length > 3 ? '…' : ''})</span>
                )}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5">
        {onToggleSearch && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn('w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted', showSearch && "text-primary bg-primary/10")}
              onClick={onToggleSearch}
              aria-label={showSearch ? 'Fechar busca' : 'Buscar mensagens'}
              aria-pressed={showSearch}
            >
              <Search className="w-[18px] h-[18px]" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">Buscar mensagens (⌘K)</TooltipContent>
        </Tooltip>
        )}

        {onToggleStats !== undefined && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn('w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted', showStats && 'text-primary bg-primary/10')}
                onClick={onToggleStats}
                aria-label={showStats ? 'Fechar estatísticas' : 'Ver estatísticas'}
                aria-pressed={showStats}
              >
                <BarChart2 className="w-[18px] h-[18px]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Estatísticas</TooltipContent>
          </Tooltip>
        )}

        {onToggleFiles !== undefined && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn('w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted', showFiles && 'text-primary bg-primary/10')}
                onClick={onToggleFiles}
                aria-label={showFiles ? 'Fechar arquivos da equipe' : 'Ver arquivos da equipe'}
                aria-pressed={showFiles}
              >
                <Paperclip className="w-[18px] h-[18px]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Arquivos</TooltipContent>
          </Tooltip>
        )}

        {onTogglePerformance && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn('w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted', showPerformance && 'text-primary bg-primary/10')}
                onClick={onTogglePerformance}
                aria-label={showPerformance ? 'Fechar performance' : 'Ver performance'}
                aria-pressed={showPerformance}
              >
                <Activity className="w-[18px] h-[18px]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Performance</TooltipContent>
          </Tooltip>
        )}

        {isGroup && onAddMembers && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted"
                onClick={onAddMembers}
                aria-label="Adicionar membros"
              >
                <UserPlus className="w-[18px] h-[18px]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Adicionar membros</TooltipContent>
          </Tooltip>
        )}

        {onToggleDetails && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn('w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted', showDetails && "text-primary bg-primary/10")}
                onClick={onToggleDetails}
                aria-label={showDetails ? 'Fechar detalhes' : 'Ver detalhes'}
                aria-pressed={showDetails}
              >
                {showDetails ? <PanelRightClose className="w-[18px] h-[18px]" /> : <PanelRightOpen className="w-[18px] h-[18px]" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{showDetails ? 'Fechar detalhes' : 'Ver detalhes'}</TooltipContent>
          </Tooltip>
        )}

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted"
                  aria-label="Mais ações"
                >
                  <MoreVertical className="w-[18px] h-[18px]" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom">Mais ações</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-52 bg-popover border-border">
            {onToggleMute && (
              <DropdownMenuItem onClick={onToggleMute}>
                {isMuted ? (
                  <><Bell className="w-4 h-4 mr-2" />Ativar notificações</>
                ) : (
                  <><BellOff className="w-4 h-4 mr-2" />Silenciar</>
                )}
              </DropdownMenuItem>
            )}
            {isGroup && canTransfer && onTransfer && (
              <DropdownMenuItem onClick={onTransfer}>
                <ArrowLeftRight className="w-4 h-4 mr-2" />
                Transferir propriedade
              </DropdownMenuItem>
            )}
            {canTransferDepartment && (
              <DropdownMenuItem onClick={() => setShowMoveDepartment(true)}>
                <Building2 className="w-4 h-4 mr-2" />
                Mover para outro departamento
              </DropdownMenuItem>
            )}
            {isGroup && isGroupCreator && onRenameGroup && (
              <DropdownMenuItem onClick={onRenameGroup}>
                <Pencil className="w-4 h-4 mr-2" />
                Renomear grupo
              </DropdownMenuItem>
            )}
            {/* leave_team_group promove outro dono quando sai o último: o criador também sai. */}
            {isGroup && onLeaveGroup && (
              <DropdownMenuItem onClick={onLeaveGroup} className="text-destructive focus:text-destructive">
                <LogOut className="w-4 h-4 mr-2" />
                Sair do grupo
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-1.5 text-xs text-muted-foreground font-normal py-1.5">
              <Volume2 className="w-3.5 h-3.5" aria-hidden />
              Velocidade de voz
            </DropdownMenuLabel>
            <div className="flex gap-1 px-2 pb-2" role="group" aria-label="Velocidade de leitura">
              {SPEED_OPTIONS.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onSpeedChange(s)}
                  className={cn(
                    'flex-1 text-xs rounded px-1 py-0.5 border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    speed === s
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                  aria-pressed={speed === s}
                  aria-label={`Velocidade ${s}x`}
                >
                  {s}×
                </button>
              ))}
            </div>
            {(onTogglePin || onToggleArchive) && <DropdownMenuSeparator />}
            {onTogglePin && (
              <DropdownMenuItem onClick={onTogglePin}>
                <Pin className="w-4 h-4 mr-2" />
                {pinned ? 'Desafixar conversa' : 'Fixar conversa'}
              </DropdownMenuItem>
            )}
            {onToggleArchive && (
              <DropdownMenuItem onClick={onToggleArchive}>
                <Archive className="w-4 h-4 mr-2" />
                {archived ? 'Desarquivar' : 'Arquivar'}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {showMoveDepartment && (
        <MoveDepartmentDialog
          open={showMoveDepartment}
          onOpenChange={setShowMoveDepartment}
          conversation={conversation}
        />
      )}
    </div>
  );
}
