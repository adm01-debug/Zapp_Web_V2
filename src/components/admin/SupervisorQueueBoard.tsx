/**
 * SupervisorQueueBoard
 *
 * Fila de conversas abertas do supervisor, ordenada por prioridade (P1–P4) e
 * com as duas ações que a tela precisa: trocar o atendente e mover a conversa
 * de fila. Porte da V3 (`features/admin/components/SupervisorQueueBoard.tsx`)
 * que ficou pela metade na V2 — as regras (`supervisorPriority`), o hook da fila
 * (`useSupervisorQueue`) e os textos de prioridade já estavam aqui, sem tela.
 *
 * Leitura: o hook já traz o recorte de RLS (supervisor/admin veem todas, agente
 * vê as suas atribuídas) e avisa quando o teto de linhas cortou a lista. A tela
 * não inventa total: `truncated` aparece como aviso, `namesUnavailable` como
 * aviso de nomes, e uma rodada que falhou mantém a fila anterior visível.
 */
import { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, Info, RefreshCw, User, Users } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAgents } from '@/hooks/crm/useAgents';
import { useQueues } from '@/hooks/business/useQueues';
import { useSupervisorQueue, type SupervisorQueueRow } from '@/hooks/admin/useSupervisorQueue';
import { useSupervisorQueueActions } from '@/hooks/admin/useSupervisorQueueActions';
import { PRIORITY_META, PRIORITY_RULES_TEXT, type PriorityLevel } from '@/lib/supervisorPriority';

const FILTROS: Array<{ id: 'all' | PriorityLevel; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'critical', label: 'P1' },
  { id: 'high', label: 'P2' },
  { id: 'medium', label: 'P3' },
  { id: 'normal', label: 'P4' },
];

const SEM_VALOR = '__none__';

export function SupervisorQueueBoard() {
  const { rows, summary, loading, error, truncated, namesUnavailable, refreshedAt, reload } = useSupervisorQueue();
  const { agents } = useAgents();
  const { queues } = useQueues();
  const { assignAgent, moveQueue, isPending } = useSupervisorQueueActions();
  const [filtro, setFiltro] = useState<'all' | PriorityLevel>('all');

  const filtradas = useMemo(
    () => (filtro === 'all' ? rows : rows.filter((r) => r.priority.level === filtro)),
    [rows, filtro],
  );

  const contar = (id: 'all' | PriorityLevel) => (id === 'all' ? rows.length : summary[id]);

  const trocarAtendente = useCallback(
    async (contactId: string, agentId: string | null) => {
      await assignAgent(contactId, agentId);
      await reload();
    },
    [assignAgent, reload],
  );

  const moverFila = useCallback(
    async (contactId: string, queueId: string | null) => {
      await moveQueue(contactId, queueId);
      await reload();
    },
    [moveQueue, reload],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {FILTROS.map((f) => (
          <Button
            key={f.id}
            size="sm"
            variant={filtro === f.id ? 'default' : 'outline'}
            className="h-7 text-[11px]"
            aria-pressed={filtro === f.id}
            onClick={() => setFiltro(f.id)}
          >
            {f.label}
            <Badge variant="secondary" className="ml-1.5 h-4 min-w-4 px-1 text-[10px]">
              {contar(f.id)}
            </Badge>
          </Button>
        ))}
        <div className="ml-auto flex items-center gap-2 text-[11px] text-muted-foreground">
          {refreshedAt && <span>Atualizado {refreshedAt.toLocaleTimeString('pt-BR')}</span>}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 gap-1 text-[11px]" aria-label="Ver regras de prioridade">
                <Info className="h-3.5 w-3.5" /> Regras
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 text-xs">
              <p className="mb-2 font-semibold">Regras de prioridade</p>
              <ul className="space-y-1 text-muted-foreground">
                {PRIORITY_RULES_TEXT.map((regra) => (
                  <li key={regra} className="leading-snug">• {regra}</li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => void reload()}
            disabled={loading}
            aria-label="Recarregar fila de prioridades"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            A última atualização da fila falhou — a lista abaixo é a anterior. Tente recarregar.
          </AlertDescription>
        </Alert>
      )}

      {truncated && (
        <Alert role="status">
          <Info className="h-4 w-4" />
          <AlertDescription>
            Mostrando as conversas abertas há mais tempo. Há mais conversas na fila do que as listadas aqui.
          </AlertDescription>
        </Alert>
      )}

      {namesUnavailable && (
        <Alert role="status">
          <Info className="h-4 w-4" />
          <AlertDescription>
            Nomes de atendentes e filas indisponíveis nesta atualização — a prioridade continua válida.
          </AlertDescription>
        </Alert>
      )}

      <div className="max-h-[420px] overflow-y-auto rounded-xl border border-border/40">
        {loading && rows.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">Carregando conversas…</div>
        ) : filtradas.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">Nenhuma conversa nesse filtro.</div>
        ) : (
          <ul className="divide-y divide-border/40">
            {filtradas.map((row) => (
              <ConversaRow
                key={row.id}
                row={row}
                agents={agents}
                queues={queues}
                disabled={isPending}
                onReassignAgent={trocarAtendente}
                onMoveQueue={moverFila}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

interface ConversaRowProps {
  row: SupervisorQueueRow;
  agents: { id: string; name: string }[];
  queues: { id: string; name: string }[];
  disabled: boolean;
  onReassignAgent: (contactId: string, agentId: string | null) => Promise<void>;
  onMoveQueue: (contactId: string, queueId: string | null) => Promise<void>;
}

function ConversaRow({ row, agents, queues, disabled, onReassignAgent, onMoveQueue }: ConversaRowProps) {
  const meta = PRIORITY_META[row.priority.level];
  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Badge className={cn('h-5 px-1.5 text-[10px]', meta.badgeClass)}>{meta.label}</Badge>
          <p className="truncate text-sm font-medium">{row.name || row.phone}</p>
          {row.priority.level === 'critical' && (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden />
          )}
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
          <span>{row.priority.reason}</span>
          <span aria-hidden>•</span>
          <span className="inline-flex items-center gap-1">
            <User className="h-3 w-3" aria-hidden />
            {row.agentName ?? 'Sem atendente'}
          </span>
          <span aria-hidden>•</span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3 w-3" aria-hidden />
            {row.queueName ?? 'Sem fila'}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Select
          value={row.assigned_to ?? SEM_VALOR}
          onValueChange={(v) => void onReassignAgent(row.id, v === SEM_VALOR ? null : v)}
          disabled={disabled}
        >
          <SelectTrigger className="h-8 w-40 text-xs" aria-label={`Redirecionar ${row.name || row.phone} para agente`}>
            <SelectValue placeholder="Redirecionar…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SEM_VALOR}>Sem atendente</SelectItem>
            {agents.map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={row.queue_id ?? SEM_VALOR}
          onValueChange={(v) => void onMoveQueue(row.id, v === SEM_VALOR ? null : v)}
          disabled={disabled}
        >
          <SelectTrigger className="h-8 w-40 text-xs" aria-label={`Mover ${row.name || row.phone} para fila`}>
            <SelectValue placeholder="Mover fila…" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SEM_VALOR}>Sem fila</SelectItem>
            {queues.map((q) => (
              <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </li>
  );
}
