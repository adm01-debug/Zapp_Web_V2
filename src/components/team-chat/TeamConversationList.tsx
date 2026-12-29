import { useState, useRef, useCallback, KeyboardEvent } from 'react';
import { Eye, Search, X, Plus, MessageSquare, Users, Hash, Settings2, Pin, AtSign } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { TeamConversation } from '@/hooks/team-chat/teamChatTypes';
import { useActiveDepartments, ActiveDepartment } from '@/hooks/team-chat/useActiveDepartments';
import { DepartmentManagementDialog } from './DepartmentManagementDialog';
import { TeamMentionsDialog } from './TeamMentionsDialog';
import { DepartmentChannelReadDialog } from './DepartmentChannelReadDialog';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { motion } from 'framer-motion';
import { Skeleton } from '@/components/ui/skeleton';
import { useAgentPresenceMap } from '@/hooks/crm/useAgentPresence';
import { PRESENCE_UI, presenceOf } from './teamPresence';

// Mesmo padrão de carregamento da lista do Inbox (ConversationListSidebar).
const SKELETON_WIDTHS = [
  { name: 68, msg: 55 }, { name: 82, msg: 70 }, { name: 74, msg: 62 },
  { name: 91, msg: 80 }, { name: 65, msg: 48 }, { name: 78, msg: 65 },
  { name: 88, msg: 73 },
];

type FilterType = 'all' | 'direct' | 'group' | 'department' | 'archived';

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'direct', label: 'Diretas' },
  { key: 'group', label: 'Grupos' },
  { key: 'department', label: 'Deptos' },
  { key: 'archived', label: 'Arquivadas' },
];

interface Props {
  conversations: TeamConversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNewConversation?: () => void;
  currentUserId?: string;
  /** `true`/`false` para todos, ou funcao por departamento (admin global ou gestor do depto). */
  canManageDepartments?: boolean | ((departmentId: string) => boolean);
  /** So administrador (supervisor nao): le o canal de departamento de que nao participa, com registro. */
  canReadDepartmentChannels?: boolean;
  currentUserName?: string;
  loading?: boolean;
}

export function TeamConversationList({
  conversations,
  selectedId,
  onSelect,
  onNewConversation,
  currentUserId,
  canManageDepartments,
  canReadDepartmentChannels = false,
  currentUserName,
  loading = false,
}: Props) {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [managingDept, setManagingDept] = useState<ActiveDepartment | null>(null);
  const [readingDept, setReadingDept] = useState<ActiveDepartment | null>(null);
  const podeGerenciar = (departmentId: string) =>
    typeof canManageDepartments === 'function'
      ? canManageDepartments(departmentId)
      : canManageDepartments === true;
  // TC-79: `team_message_mentions` existia no banco sem nenhuma tela que a lesse.
  const [mencoesAbertas, setMencoesAbertas] = useState(false);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);

  const { data: departments = [] } = useActiveDepartments(activeFilter === 'department' || !!managingDept);
  const otherDepartments = canReadDepartmentChannels && activeFilter === 'department'
    ? departments.filter(d => !conversations.some(c => c.type === 'department' && c.department_id === d.id))
    : [];

  // F73/TC66: presença real de `agent_presence` (chave = auth user id), não `is_active`.
  const presenceMap = useAgentPresenceMap();

  const filtered = (() => {
    let result = conversations;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(c => (c.name ?? '').toLowerCase().includes(q));
    }
    if (activeFilter === 'direct') result = result.filter(c => c.type === 'direct');
    else if (activeFilter === 'group') result = result.filter(c => c.type === 'group');
    else if (activeFilter === 'department') result = result.filter(c => !!c.department_id);
    // Arquivadas só aparecem no filtro próprio; fixadas sobem mantendo a ordem atual.
    result = result.filter(c => !!c.archived_by_me === (activeFilter === 'archived'));
    return [...result].sort((a, b) => Number(!!b.pinned_by_me) - Number(!!a.pinned_by_me));
  })();

  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLElement>, index: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      itemRefs.current[index + 1]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      itemRefs.current[index - 1]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const conv = filtered[index];
      if (conv) onSelect(conv.id);
    }
  }, [filtered, onSelect]);

  return (
    <div className="flex flex-col h-full bg-inbox-panel">
      <div className="flex items-center gap-2 px-3 py-3 shrink-0">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 h-8 text-sm bg-muted/40 border-0 focus-visible:ring-1"
          />
          {search && (
            <Button
              size="icon"
              variant="ghost"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6"
              onClick={() => setSearch('')}
              aria-label="Limpar busca"
            >
              <X className="w-3 h-3" />
            </Button>
          )}
        </div>
        <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={() => setMencoesAbertas(true)} aria-label="Menções a você">
          <AtSign className="w-4 h-4" />
        </Button>
        {onNewConversation && (
          <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={onNewConversation} aria-label="Nova conversa">
            <Plus className="w-4 h-4" />
          </Button>
        )}
      </div>

      <div className="flex gap-1 px-3 pb-2 shrink-0" role="tablist" aria-label="Filtros de conversa">
        {FILTERS.map(f => (
          <button
            key={f.key}
            role="tab"
            aria-selected={activeFilter === f.key}
            onClick={() => setActiveFilter(f.key)}
            className={cn(
              'px-2.5 py-1 rounded text-xs font-medium transition-colors',
              activeFilter === f.key
                ? 'bg-primary/15 text-primary'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex-1 overflow-y-auto" role="status" aria-label="Carregando conversas">
          <div className="p-3 space-y-1">
            {SKELETON_WIDTHS.map(({ name, msg }, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.06, duration: 0.3, ease: 'easeOut' }}
                className="flex items-center gap-3 p-2.5 rounded-xl"
              >
                <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3.5 rounded-md" style={{ width: `${name}%` }} />
                    <Skeleton className="h-3 w-10 rounded-md" />
                  </div>
                  <Skeleton className="h-3 rounded-md" style={{ width: `${msg}%` }} />
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col items-center justify-center h-32 text-sm text-muted-foreground gap-2">
            <MessageSquare className="w-6 h-6 opacity-40" />
            <span>Nenhuma conversa</span>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto" role="list" aria-label="Conversas">
          {filtered.map((conv, idx) => {
            const isSelected = conv.id === selectedId;
            const dept = conv.department_id
              ? departments.find(d => d.id === conv.department_id)
              : undefined;
            // Numa conversa direta a presença é do outro participante.
            // `currentUserId` chega ora como profile id (TeamChatPanel), ora como auth
            // user id (TeamChatView): exclui o próprio membro pelos dois identificadores.
            const outroMembro = conv.type === 'direct'
              ? conv.members?.find(m => m.profile_id !== currentUserId && m.profile?.user_id !== currentUserId)
              : undefined;
            const presencaOutro = conv.type === 'direct'
              ? presenceOf(presenceMap, outroMembro?.profile?.user_id ?? null)
              : null;

            return (
              <div
                key={conv.id}
                ref={el => { itemRefs.current[idx] = el; }}
                role="listitem"
                aria-current={isSelected ? 'true' : undefined}
                tabIndex={0}
                onClick={() => onSelect(conv.id)}
                onKeyDown={e => handleKeyDown(e, idx)}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors group',
                  isSelected ? 'bg-primary/10' : 'hover:bg-muted/40',
                )}
              >
                <div className="relative shrink-0">
                  <Avatar className="w-9 h-9">
                    <AvatarImage src={conv.avatar_url ?? undefined} />
                    <AvatarFallback className={cn(
                      'text-xs font-semibold',
                      conv.type === 'direct' ? 'bg-primary/15 text-[hsl(var(--primary-text))]' :
                      conv.department_id ? 'bg-violeta/15 text-[hsl(var(--violeta-text))] dark:bg-violeta/10 dark:text-[hsl(var(--violeta-text))]' :
                      'bg-success/15 text-success'
                    )}>
                      {conv.type === 'direct'
                        ? <MessageSquare className="w-4 h-4" />
                        : conv.department_id
                          ? <Hash className="w-4 h-4" />
                          : <Users className="w-4 h-4" />
                      }
                    </AvatarFallback>
                  </Avatar>
                  {presencaOutro && PRESENCE_UI[presencaOutro].dot && (
                    <span
                      data-testid="presence-dot"
                      aria-hidden="true"
                      className={cn(
                        'absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-card',
                        PRESENCE_UI[presencaOutro].dot,
                      )}
                    />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 justify-between">
                    <span className="text-sm font-medium truncate">
                      {conv.name ?? (conv.type === 'direct' ? 'Conversa direta' : 'Grupo')}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {presencaOutro && (
                        <span className="sr-only">{PRESENCE_UI[presencaOutro].label}</span>
                      )}
                      {conv.pinned_by_me && <Pin className="w-3 h-3 text-muted-foreground" aria-label="Fixada" />}
                      {conv.last_message && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDistanceToNow(new Date(conv.last_message.created_at), { addSuffix: false, locale: ptBR })}
                        </span>
                      )}
                      {(conv.unread_count ?? 0) > 0 && (
                        <Badge variant="default" className="h-4 min-w-4 px-1 text-3xs rounded-full">
                          {conv.unread_count}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 justify-between">
                    <p className="text-xs text-muted-foreground truncate">
                      {conv.last_message?.content ?? (dept ? dept.name : '')}
                    </p>
                    {conv.department_id && podeGerenciar(conv.department_id) && dept && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-5 w-5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
                        onClick={e => { e.stopPropagation(); setManagingDept(dept); }}
                        aria-label={`Gerenciar departamento ${dept.name}`}
                      >
                        <Settings2 className="w-3 h-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && otherDepartments.length > 0 && (
        <div className="shrink-0 max-h-48 overflow-y-auto border-t border-border px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground pb-1">Outros departamentos, só leitura</p>
          <ul aria-label="Canais de outros departamentos">
            {otherDepartments.map(d => (
              <li key={d.id}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-between"
                  onClick={() => setReadingDept(d)}
                  aria-label={`Ler o canal ${d.name}`}
                >
                  <span className="truncate">{d.name}</span>
                  <Eye className="w-4 h-4 shrink-0" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {readingDept && <DepartmentChannelReadDialog department={readingDept} onClose={() => setReadingDept(null)} />}

      {managingDept && (
        <DepartmentManagementDialog
          open={!!managingDept}
          onOpenChange={open => { if (!open) setManagingDept(null); }}
          department={managingDept}
          currentUserName={currentUserName ?? ''}
          isAdmin={typeof canManageDepartments === 'function' ? canManageDepartments(managingDept.id) : !!canManageDepartments}
        />
      )}

      {/* Montado só quando aberto: fechado não custa consulta nem exige o provider de query. */}
      {mencoesAbertas && (
        <TeamMentionsDialog
          open
          onOpenChange={setMencoesAbertas}
          onSelect={onSelect}
        />
      )}
    </div>
  );
}
