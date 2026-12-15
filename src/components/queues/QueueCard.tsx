import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Plus, MoreVertical, Edit, Trash2, Users, Clock, MessageSquare, UserMinus, Eye, Target, Timer, ArrowRightLeft, Link2, Pause, Wrench } from 'lucide-react';
import type { QueueWithMembers } from '@/hooks/business/useQueues';
import type { QueueWaitSummary } from '@/hooks/queues/useInboxWaitSummary';
import { formatSegundos } from '@/lib/formatDuration';
import { QUEUE_DISTRIBUTIONS } from './queueDistribution';

interface QueueCardProps {
  queue: QueueWithMembers;
  alertCount: number;
  /** Medição do servidor (`inbox_wait_summary`); ausente = a fila não tem conversa aberta. */
  espera?: QueueWaitSummary;
  esperaCarregando?: boolean;
  /** Texto do erro quando a medição não pôde ser lida — nunca exibir 0 nesse caso. */
  esperaErro?: string | null;
  /** Nome da fila de transbordo (PAR-077: o card mostra para onde a fila manda o excedente). */
  overflowQueueName?: string | null;
  onAddMember: (queue: QueueWithMembers) => void;
  onRemoveMember: (queueId: string, profileId: string) => void;
  onSetGoals: (queue: QueueWithMembers) => void;
  onEdit: (queue: QueueWithMembers) => void;
  onDelete: (queue: QueueWithMembers) => void;
}

export function QueueCard({ queue, alertCount, espera, esperaCarregando = false, esperaErro = null, overflowQueueName = null, onAddMember, onRemoveMember, onSetGoals, onEdit, onDelete }: QueueCardProps) {
  const navigate = useNavigate();
  const activeMembers = queue.members.filter(m => m.is_active && m.profile?.is_active);

  return (
    <Card className="relative overflow-hidden border border-secondary/20 bg-card hover:border-secondary/40 transition-all hover:shadow-glow-secondary-sm">
      <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: queue.color }} />
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${queue.color}15` }}>
              <MessageSquare className="w-5 h-5" style={{ color: queue.color }} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg text-foreground">{queue.name}</CardTitle>
                {queue.paused && <Badge variant="destructive" className="text-3xs px-1.5">Pausada</Badge>}
              </div>
              {queue.description && <p className="text-sm text-muted-foreground">{queue.description}</p>}
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="w-8 h-8 hover:bg-muted/30" aria-label={`Ações da fila ${queue.name}`}><MoreVertical className="w-4 h-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-card border-border/30">
              <DropdownMenuItem className="hover:bg-primary/10" onClick={() => navigate(`/queue/${queue.id}`)}><Eye className="w-4 h-4 mr-2" />Ver Detalhes</DropdownMenuItem>
              <DropdownMenuItem className="hover:bg-primary/10" onClick={() => onSetGoals(queue)}>
                <Target className="w-4 h-4 mr-2" />Metas e Alertas
                {alertCount > 0 && <Badge variant="destructive" className="ml-auto text-xs px-1.5">{alertCount}</Badge>}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="hover:bg-primary/10" onClick={() => onEdit(queue)}><Edit className="w-4 h-4 mr-2" />Editar</DropdownMenuItem>
              <DropdownMenuItem className="text-destructive hover:bg-destructive/10" onClick={() => onDelete(queue)}><Trash2 className="w-4 h-4 mr-2" />Excluir</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-muted/20 rounded-lg p-3 border border-border/20">
            <div className="flex items-center gap-2 text-muted-foreground mb-1"><Clock className="w-4 h-4" /><span className="text-xs">Aguardando</span></div>
            <span className="text-xl font-bold text-foreground">{queue.waiting_count}</span>
          </div>
          <div className="bg-muted/20 rounded-lg p-3 border border-border/20">
            <div className="flex items-center gap-2 text-muted-foreground mb-1"><Users className="w-4 h-4" /><span className="text-xs">Atendentes</span></div>
            <span className="text-xl font-bold text-foreground">{activeMembers.length}</span>
          </div>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-2 uppercase tracking-wide">Atendentes</p>
          <div className="flex items-center">
            {activeMembers.length > 0 ? (
              <>
                <div className="flex -space-x-2">
                  {activeMembers.slice(0, 4).map((member) => (
                    <div key={member.id} className="relative group">
                      <Avatar className="w-8 h-8 border-2 border-card ring-1 ring-border/30">
                        <AvatarImage src={member.profile?.avatar_url || undefined} alt={member.profile?.name || 'Membro'} />
                        <AvatarFallback className="text-xs bg-primary/10 text-primary">{member.profile?.name?.[0] || '?'}</AvatarFallback>
                      </Avatar>
                      <button type="button" aria-label={`Remover ${member.profile?.name || 'atendente'} da fila`} onClick={() => onRemoveMember(queue.id, member.profile_id)} className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 pointer-events-none group-hover:pointer-events-auto [@media(hover:none)]:pointer-events-auto focus-visible:pointer-events-auto transition-opacity flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 [@media(pointer:coarse)]:after:content-[''] [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:left-1/2 [@media(pointer:coarse)]:after:top-1/2 [@media(pointer:coarse)]:after:-translate-x-1/2 [@media(pointer:coarse)]:after:-translate-y-1/2 [@media(pointer:coarse)]:after:h-11 [@media(pointer:coarse)]:after:w-6">
                        <UserMinus className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
                {activeMembers.length > 4 && <span className="ml-2 text-sm text-muted-foreground">+{activeMembers.length - 4} mais</span>}
              </>
            ) : <span className="text-sm text-muted-foreground">Nenhum atendente</span>}
            <Button aria-label={`Adicionar atendente à fila ${queue.name}`} variant="ghost" size="icon" className="ml-auto w-8 h-8 hover:bg-primary/10 hover:text-primary" onClick={() => onAddMember(queue)}><Plus className="w-4 h-4" /></Button>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-border/20">
          <span className="text-sm text-muted-foreground">Tempo máximo de espera</span>
          <Badge variant="secondary" className="bg-muted/30 text-foreground">{queue.max_wait_time_minutes} min</Badge>
        </div>
        {/* Medição real do servidor (RPC `inbox_wait_summary`): a linha acima é o LIMITE
            configurado da fila, não o que está acontecendo agora. */}
        <div className="pt-2 border-t border-border/20" data-testid={`queue-espera-${queue.id}`}>
          <div className="flex items-center gap-2 text-muted-foreground mb-1"><Timer className="w-4 h-4" /><span className="text-xs uppercase tracking-wide">Espera agora (medida)</span></div>
          {esperaErro ? (
            <p className="text-sm text-destructive">{esperaErro}</p>
          ) : esperaCarregando ? (
            <p className="text-sm text-muted-foreground">Medindo…</p>
          ) : !espera ? (
            <p className="text-sm text-muted-foreground">Sem conversa aberta nesta fila</p>
          ) : (
            <>
              <p className="text-sm text-foreground">
                {espera.waitingCount > 0 && espera.maxWaitSeconds !== null
                  ? `${espera.waitingCount} em espera · a mais antiga há ${formatSegundos(espera.maxWaitSeconds)}`
                  : 'Ninguém em espera agora'}
              </p>
              {espera.avgOpenSeconds !== null && (
                <p className="text-xs text-muted-foreground">Idade média das conversas abertas: {formatSegundos(espera.avgOpenSeconds)}</p>
              )}
            </>
          )}
        </div>
        {/* PAR-077 — o roteamento configurado (mesmos campos do diálogo "Editar fila")
            aparece no card: sem isso, a fila parecia round-robin mesmo em "menos
            ocupado" e ninguém via que a pausa valia. Só aparece o que está ligado. */}
        <div className="pt-2 border-t border-border/20 space-y-1.5" data-testid={`queue-roteamento-${queue.id}`}>
          <div className="flex items-center gap-2 text-muted-foreground mb-1"><Wrench className="w-4 h-4" /><span className="text-xs uppercase tracking-wide">Como distribui</span></div>
          <p className="text-sm text-foreground">
            {QUEUE_DISTRIBUTIONS.find((d) => d.value === queue.distribution)?.label ?? 'Menos ocupado (padrão)'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {queue.sticky_enabled && (
              <Badge variant="secondary" className="bg-primary/10 text-foreground gap-1 text-3xs"><Link2 className="w-3 h-3" aria-hidden />Mantém o último atendente</Badge>
            )}
            {queue.max_per_agent != null && (
              <Badge variant="secondary" className="bg-muted/30 text-foreground text-3xs">Até {queue.max_per_agent} conversa{queue.max_per_agent > 1 ? 's' : ''} por atendente</Badge>
            )}
            {queue.overflow_queue_id && (
              <Badge variant="secondary" className="bg-muted/30 text-foreground gap-1 text-3xs"><ArrowRightLeft className="w-3 h-3" aria-hidden />Transborda para {overflowQueueName ?? 'outra fila'}</Badge>
            )}
            {queue.paused && (
              <Badge variant="secondary" className="bg-destructive/10 text-destructive gap-1 text-3xs"><Pause className="w-3 h-3" aria-hidden />Não recebe novas conversas</Badge>
            )}
          </div>
          {queue.distribution === 'skill' && (
            <p className="text-3xs text-muted-foreground">Só entra quem tem todas as habilidades exigidas pela fila (cadastro em Configurações · Distribuição por habilidade).</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
