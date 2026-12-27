import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { daFicha, listaInteira } from '@/lib/fichaDaConversa';
import type { WorkItemStatus } from '@/integrations/promo-tarefas';
import { memoryItemText } from '@/hooks/crm/useConversationMemory';
import {
  Zap,
  MessageSquare,
  Calendar,
  TrendingUp,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react';

export interface NextAction {
  type: string;
  label: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  icon: typeof Zap;
  action?: () => void;
}

/**
 * Estados ABERTOS de `conversation_tasks`, no mesmo domínio do quadro de tarefas.
 *
 * A coluna usa o enum de 6 valores desde a migração
 * `20260928140000_tasks_unify_reminders_kanban.sql` (backfill `pending`→`todo`,
 * `completed`→`done` + CHECK com 6 valores). O valor literal `'pending'` deixou de
 * existir: filtrá-lo faz a leitura nunca casar nada (falso "nenhuma tarefa pendente").
 */
export const OPEN_TASK_STATUSES: WorkItemStatus[] = ['backlog', 'todo', 'doing', 'waiting'];

export const nextBestActionKey = (contactId: string | null | undefined) =>
  ['next-best-action', contactId] as const;

/** Leituras cruas do contato — a chave do cache não depende do nome exibido. */
export interface NextBestActionSources {
  lastMsg: { created_at: string; sender: string } | null;
  openTasks: number | null;
  firstResponseBreached: boolean;
  memory: { pending_items: unknown; promises_made: unknown } | null;
  /** Leituras que falharam: ausência de dado não pode ser lida como ausência de urgência. */
  readFailures: string[];
}

/**
 * P1-8: as 4 leituras saem em paralelo (antes, em série) e uma vez só por
 * contato — a aba IA, a aba CRM 360° e o cartão do chat compartilham o mesmo
 * cache (`nextBestActionKey`). A invalidação do painel (`useConversationPanelInvalidation`)
 * já invalida essa chave a cada mensagem nova; antes nenhuma query a usava e o
 * cartão seguia dizendo "Responder agora" depois da resposta.
 */
export async function fetchNextBestActionSources(contactId: string): Promise<NextBestActionSources> {
  const readFailures: string[] = [];
  const ficha = await daFicha(contactId, ['conversation_sla', 'conversation_memory', 'conversation_tasks'], nextBestActionKey(contactId), (f) => {
    const tarefas = listaInteira(f.conversation_tasks);
    const ciclos = listaInteira(f.conversation_sla);
    if (!tarefas || !ciclos || f.conversation_memory === undefined || !f.ultima_mensagem) return undefined;
    // O ciclo que importa é o mais recente por `created_at` (ver a consulta própria abaixo).
    const ultimo = [...ciclos].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0] ?? null;
    return { tarefas: tarefas.length, ultimo, memoria: f.conversation_memory, mensagem: f.ultima_mensagem[0] ?? null };
  });

  const [lastMsgResult, tasksResult, slaResult, memoryResult] = await Promise.all([
    ficha ? { data: ficha.valor.mensagem, error: null } : supabase
      .from('messages')
      .select('created_at, sender')
      .eq('contact_id', contactId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    ficha ? { count: ficha.valor.tarefas, error: null } : supabase
      .from('conversation_tasks')
      .select('id', { count: 'exact', head: true })
      .eq('contact_id', contactId)
      .in('status', OPEN_TASK_STATUSES),
    // `conversation_sla` guarda UMA linha por ciclo do contato: o índice único
    // `ux_conversation_sla_open_per_contact` é PARCIAL (só as linhas ainda sem 1ª
    // resposta), então um contato atendido várias vezes tem várias linhas. Sem
    // ordem/limite, o `.maybeSingle()` devolve erro de "múltiplas linhas" e o alerta
    // de SLA desaparece; a linha que importa é a mais recente (`created_at desc`).
    ficha ? { data: ficha.valor.ultimo, error: null } : supabase
      .from('conversation_sla')
      .select('first_response_breached')
      .eq('contact_id', contactId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    ficha ? { data: ficha.valor.memoria, error: null } : supabase
      .from('conversation_memory')
      .select('pending_items, promises_made')
      .eq('contact_id', contactId)
      .maybeSingle(),
  ]);

  if (lastMsgResult.error) readFailures.push('mensagens');
  if (tasksResult.error) readFailures.push('tarefas');
  if (slaResult.error) readFailures.push('SLA');
  if (memoryResult.error) readFailures.push('memória da conversa');

  return {
    lastMsg: (lastMsgResult.data as NextBestActionSources['lastMsg']) ?? null,
    openTasks: tasksResult.error ? null : (tasksResult.count ?? 0),
    firstResponseBreached: (slaResult.data as { first_response_breached?: boolean | null } | null)?.first_response_breached === true,
    memory: (memoryResult.data as NextBestActionSources['memory']) ?? null,
    readFailures,
  };
}

/** Monta as sugestões a partir das leituras (puro: sem I/O). */
export function buildNextBestActions(sources: NextBestActionSources, contactName: string, now = Date.now()): NextAction[] {
  const suggestedActions: NextAction[] = [];
  const { lastMsg, openTasks, firstResponseBreached, memory, readFailures } = sources;

  if (lastMsg) {
    const hoursSinceLastMsg = (now - new Date(lastMsg.created_at).getTime()) / (1000 * 60 * 60);

    if (lastMsg.sender === 'contact' && hoursSinceLastMsg > 1) {
      suggestedActions.push({
        type: 'respond',
        label: 'Responder agora',
        description: `${contactName} aguarda resposta há ${Math.round(hoursSinceLastMsg)}h`,
        priority: hoursSinceLastMsg > 4 ? 'high' : 'medium',
        icon: MessageSquare,
      });
    }

    if (lastMsg.sender === 'agent' && hoursSinceLastMsg > 24) {
      suggestedActions.push({
        type: 'follow_up',
        label: 'Enviar follow-up',
        description: 'Sem resposta do cliente há mais de 24h',
        priority: 'medium',
        icon: Calendar,
      });
    }
  }

  if (openTasks && openTasks > 0) {
    suggestedActions.push({
      type: 'complete_tasks',
      label: `Completar ${openTasks} tarefa(s)`,
      description: 'Tarefas pendentes neste contato',
      priority: 'medium',
      icon: CheckCircle2,
    });
  }

  // Escala só pelo prazo de 1ª resposta (SLA de Resolução está fora do escopo).
  if (firstResponseBreached) {
    suggestedActions.push({
      type: 'escalate',
      label: 'Escalar para supervisor',
      description: 'Primeira resposta atrasada',
      priority: 'high',
      icon: AlertTriangle,
    });
  }

  if (memory) {
    const pending = Array.isArray(memory.pending_items) ? memory.pending_items : [];
    const promises = Array.isArray(memory.promises_made) ? memory.promises_made : [];
    if (pending.length > 0) {
      suggestedActions.push({
        type: 'resolve_pending',
        label: `Resolver ${pending.length} pendência(s)`,
        description: memoryItemText(pending[0]) || 'Itens pendentes registrados',
        priority: 'medium',
        icon: Clock,
      });
    }
    if (promises.length > 0) {
      suggestedActions.push({
        type: 'fulfill_promise',
        label: 'Cumprir promessa feita',
        description: memoryItemText(promises[0]) || 'Promessa registrada ao cliente',
        priority: 'high',
        icon: UserCheck,
      });
    }
  }

  // Falha de leitura entra como ação explícita: sem isso o cartão de "sem urgências"
  // (upsell) era exibido mesmo quando nenhuma das fontes respondeu.
  if (readFailures.length > 0) {
    suggestedActions.push({
      type: 'data_unavailable',
      label: 'Pendências não verificadas',
      description: `Não foi possível ler ${readFailures.join(', ')} deste contato. Confirme manualmente antes de concluir que não há urgências.`,
      priority: 'high',
      icon: AlertTriangle,
    });
  }

  if (suggestedActions.length === 0) {
    suggestedActions.push({
      type: 'upsell',
      label: 'Explorar oportunidade',
      description: 'Sem ações urgentes. Considere oferecer novos produtos/serviços.',
      priority: 'low',
      icon: TrendingUp,
    });
  }

  const priorityOrder = { high: 0, medium: 1, low: 2 };
  suggestedActions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
  return suggestedActions;
}

/** Motor de sugestão da "Próxima melhor ação" — extraído de NextBestActionEngine
 * para ser reutilizável na aba IA (§2.7) e na aba CRM 360° (§2.5) sem duplicar a lógica. */
export function useNextBestAction(contactId: string, contactName: string) {
  const query = useQuery({
    queryKey: nextBestActionKey(contactId),
    queryFn: () => fetchNextBestActionSources(contactId),
    enabled: Boolean(contactId),
    // As três montagens (chat, aba IA, aba CRM 360°) dividem a mesma leitura;
    // mensagem nova invalida a chave pelo painel, então 30 s basta.
    staleTime: 30_000,
    // O QueryClient global usa refetchOnMount:false; aqui a remontagem (voltar
    // ao inbox depois de concluir tarefas em outra tela) precisa revalidar o que
    // já venceu, como fazia o efeito por montagem antes.
    refetchOnMount: true,
  });

  const { data, isError } = query;
  const actions = useMemo(() => {
    if (data) return buildNextBestActions(data, contactName);
    // Falha inesperada (rede): mesmo aviso explícito das leituras com erro.
    if (isError) {
      return buildNextBestActions({
        lastMsg: null, openTasks: null, firstResponseBreached: false, memory: null,
        readFailures: ['mensagens', 'tarefas', 'SLA', 'memória da conversa'],
      }, contactName);
    }
    return [];
  }, [data, isError, contactName]);

  return { actions, loading: query.isLoading };
}
