import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { subDays, subMonths } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { goalPeriodRange, appDayKey } from '@/lib/localDay';
import { contarAtendidosNoPeriodo, contarEncerramentosNoPeriodo, taxaDeResolucao } from './goalCounts';
import { MessageSquare, Users, CheckCircle2 } from 'lucide-react';

export interface Goal {
  id: string;
  label: string;
  description: string;
  target: number;
  current: number;
  unit: string;
  icon: React.ElementType;
  color: string;
  priority: 'high' | 'medium' | 'low';
  hasData?: boolean;
}

export const PERIOD_OPTIONS = [
  { value: 'today', label: 'Hoje' },
  { value: 'week', label: 'Esta Semana (seg a dom)' },
  { value: 'month', label: 'Este Mês' },
];

const DEFAULT_GOALS = {
  messages_sent: { daily: 50, weekly: 250, monthly: 1000 },
  contacts_handled: { daily: 10, weekly: 50, monthly: 200 },
  resolution_rate: { daily: 80, weekly: 80, monthly: 85 },
};

/** Linha de `goals_configurations` como o hook lê (alvo VIGENTE + referência ao histórico). */
export interface GoalConfigurationRow {
  id: string;
  goal_type: string;
  daily_target: number;
  weekly_target: number;
  monthly_target: number;
  is_active: boolean | null;
}

/** DASH-056: alvo que VALIA no início do período (histórico), para o progresso passado
 *  não ser recalculado com o alvo de hoje. `at` = começo do recorte escolhido. */
export interface GoalTargetAtPeriod {
  goal_configuration_id: string;
  daily_target: number;
  weekly_target: number;
  monthly_target: number;
  is_active: boolean;
}

export function getGoalTarget(
  goalType: string, period: string,
  customGoals?: GoalConfigurationRow[],
  historical?: GoalTargetAtPeriod[],
): number {
  // Vigência do período primeiro; sem ela (histórico ainda não lido), o alvo de hoje.
  const atPeriod = historical?.find(h => {
    const config = customGoals?.find(c => c.id === h.goal_configuration_id);
    return config?.goal_type === goalType && h.is_active;
  });
  if (atPeriod) {
    switch (period) {
      case 'today': return atPeriod.daily_target;
      case 'week': return atPeriod.weekly_target;
      case 'month': return atPeriod.monthly_target;
      default: return atPeriod.daily_target;
    }
  }
  const customGoal = customGoals?.find(g => g.goal_type === goalType && (g.is_active ?? false));
  if (customGoal) {
    switch (period) {
      case 'today': return customGoal.daily_target;
      case 'week': return customGoal.weekly_target;
      case 'month': return customGoal.monthly_target;
      default: return customGoal.daily_target;
    }
  }
  const defaultGoal = DEFAULT_GOALS[goalType as keyof typeof DEFAULT_GOALS];
  if (!defaultGoal) return 0;
  switch (period) {
    case 'today': return defaultGoal.daily;
    case 'week': return defaultGoal.weekly;
    case 'month': return defaultGoal.monthly;
    default: return defaultGoal.daily;
  }
}

/** FASE1: como o periodo anterior se chama no delta ("vs. ontem"). */
export function rotuloPeriodoAnterior(period: string): string {
  switch (period) {
    case 'week': return 'semana anterior';
    case 'month': return 'm\u00eas anterior';
    default: return 'ontem';
  }
}

/**
 * FASE1: progresso geral calculado sobre OUTRO recorte, com os alvos do recorte atual.
 *
 * Usa os mesmos `goals` (ids e alvos) so para saber quais metas existem e qual meta
 * cada contagem alimenta -- o progresso anterior tem de ser comparavel ao de agora,
 * entao o ALVO nao muda entre os dois lados da comparacao.
 *
 * Devolve `null` quando nao ha dado anterior nenhum: sem isso a primeira semana de
 * uso mostraria "+100%" (progresso de agora contra um recorte vazio), que e variacao
 * inventada -- o mesmo defeito que DASH-059 e este card querem eliminar.
 */
export function progressoDoRecorte(
  goals: Goal[],
  counts: { messages: number; handled: number; closures: number },
): number | null {
  const temDado = counts.messages > 0 || counts.handled > 0 || counts.closures > 0;
  if (!temDado) return null;

  let soma = 0;
  let n = 0;
  for (const g of goals) {
    let current: number | null = null;
    if (g.id === 'messages-sent') current = counts.messages;
    else if (g.id === 'contacts-handled') current = counts.handled;
    else if (g.id === 'resolution-rate') current = taxaDeResolucao(counts.closures, counts.handled);

    if (current === null) continue;
    if (g.hasData === false) continue;
    if (!Number.isFinite(g.target) || g.target <= 0) continue;
    soma += Math.min((Math.max(0, current) / g.target) * 100, 100);
    n += 1;
  }
  if (n === 0) return null;
  return Math.round(soma / n);
}

export function getProgressColor(percentage: number): string {
  if (percentage >= 100) return 'text-success';
  if (percentage >= 75) return 'text-primary';
  if (percentage >= 50) return 'text-warning';
  return 'text-destructive';
}

export function getProgressBgColor(percentage: number): string {
  if (percentage >= 100) return 'bg-success';
  if (percentage >= 75) return 'bg-primary';
  if (percentage >= 50) return 'bg-warning';
  return 'bg-destructive';
}

/** AA — janela imediatamente anterior, do mesmo tamanho (ontem / semana passada / mês passado). */
export function previousPeriodRange(period: string, from: Date): { from: Date; to: Date } {
  const to = new Date(from.getTime() - 1);
  const inicio = period === 'month'
    ? subMonths(from, 1)
    : period === 'week'
      ? subDays(from, 7)
      : subDays(from, 1);
  return { from: inicio, to };
}

export function useGoalsDashboard() {
  const [period, setPeriod] = useState('today');
  const [configDialogOpen, setConfigDialogOpen] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationData, setCelebrationData] = useState({ title: '', subtitle: '', emoji: '🎉' });
  const previousCompletedGoals = useRef<Set<string>>(new Set());
  const previousOverallComplete = useRef(false);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // A MESMA janela de período do aviso de conquista (useGoalNotifications), inclusive a
  // semana de segunda a domingo — as duas telas não podem contar recortes diferentes.
  // DASH-057: `dateRange` acompanha a virada do dia local; sem isso a tela aberta
  // antes da meia-noite seguia mostrando (e mandando ao servidor) o recorte de ontem.
  // O `dayTick` não entra no cálculo: ele existe só para forçar o recálculo.
  const [dayTick, setDayTick] = useState(() => appDayKey(new Date()));
  useEffect(() => {
    const id = setInterval(() => {
      const hoje = appDayKey(new Date());
      setDayTick(prev => (prev === hoje ? prev : hoje));
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dateRange = useMemo(() => goalPeriodRange(period), [period, dayTick]);

  // FASE1: recorte imediatamente anterior (ontem / semana passada / mes passado).
  // `goalPeriodRange` aceita o instante de referencia, entao 1 ms antes do inicio do
  // recorte atual cai exatamente no recorte anterior -- sem tabela de calendario e
  // sem migration.
  const periodoAnterior = useMemo(
    () => goalPeriodRange(period, new Date(dateRange.from.getTime() - 1)),
    [period, dateRange],
  );

  const { data: profile, isLoading: loadingProfile } = useQuery({
    queryKey: ['my-profile', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase.from('profiles').select('id, name').eq('user_id', user.id).single();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  // Contagem vinda do SERVIDOR (`count: exact, head: true`), sem baixar linha: o PostgREST
  // corta a resposta em 1.000 linhas, então contar no cliente travava a meta em 1.000 e uma
  // meta mensal de 1.500 nunca fechava.
  const { data: messagesCount, isLoading: loadingMessages } = useQuery({
    queryKey: ['goals-messages', period, profile?.id],
    queryFn: async () => {
      if (!profile?.id) return 0;
      const { count, error } = await supabase.from('messages').select('id', { count: 'exact', head: true })
        .eq('agent_id', profile.id).eq('sender', 'agent')
        .gte('created_at', dateRange.from.toISOString()).lte('created_at', dateRange.to.toISOString());
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!profile?.id,
  });

  // DASH-054: atendimento no período (conversa respondida), não contato criado no período.
  const { data: contactsCount, isLoading: loadingContacts } = useQuery({
    queryKey: ['goals-handled', period, profile?.id],
    queryFn: async () => {
      if (!profile?.id) return 0;
      return contarAtendidosNoPeriodo(profile.id, dateRange.from, dateRange.to);
    },
    enabled: !!profile?.id,
  });

  // DASH-053: encerramentos feitos pelo perfil no período (fato operacional).
  const { data: closuresCount, isLoading: loadingClosures } = useQuery({
    queryKey: ['goals-closures', period, profile?.id],
    queryFn: async () => {
      if (!profile?.id) return 0;
      return contarEncerramentosNoPeriodo(profile.id, dateRange.from, dateRange.to);
    },
    enabled: !!profile?.id,
  });

  // FASE1: as tres contagens do recorte anterior numa query so (roda em paralelo).
  const { data: countsAnterior } = useQuery({
    queryKey: ['goals-periodo-anterior', period, profile?.id],
    queryFn: async () => {
      if (!profile?.id) return null;
      const [{ count: mensagens }, atendidos, encerramentos] = await Promise.all([
        supabase.from('messages').select('id', { count: 'exact', head: true })
          .eq('agent_id', profile.id).eq('sender', 'agent')
          .gte('created_at', periodoAnterior.from.toISOString())
          .lte('created_at', periodoAnterior.to.toISOString()),
        contarAtendidosNoPeriodo(profile.id, periodoAnterior.from, periodoAnterior.to),
        contarEncerramentosNoPeriodo(profile.id, periodoAnterior.from, periodoAnterior.to),
      ]);
      return { messages: mensagens ?? 0, handled: atendidos, closures: encerramentos };
  // AA — mesmas três contagens na janela ANTERIOR, para o delta do Progresso Geral.
  // Comparação é com os alvos ATUAIS: se a meta mudou no meio, o número mostra evolução
  // real do trabalho, não uma diferença de régua.
  const prevRange = useMemo(() => previousPeriodRange(period, dateRange.from), [period, dateRange]);
  const { data: previousCounts } = useQuery({
    queryKey: ['goals-previous', period, profile?.id],
    queryFn: async () => {
      if (!profile?.id) return null;
      const [messages, handled, closures] = await Promise.all([
        supabase.from('messages').select('id', { count: 'exact', head: true })
          .eq('agent_id', profile.id).eq('sender', 'agent')
          .gte('created_at', prevRange.from.toISOString()).lte('created_at', prevRange.to.toISOString())
          .then(({ count, error }) => { if (error) throw error; return count ?? 0; }),
        contarAtendidosNoPeriodo(profile.id, prevRange.from, prevRange.to),
        contarEncerramentosNoPeriodo(profile.id, prevRange.from, prevRange.to),
      ]);
      return { messages, handled, closures };
    },
    enabled: !!profile?.id,
  });

  const { data: customGoals, isFetched: configLoaded } = useQuery({
    queryKey: ['goals-config', profile?.id],
    queryFn: async () => {
      if (!profile?.id) return [];
      const { data, error } = await supabase.from('goals_configurations').select('*').eq('profile_id', profile.id);
      if (error) throw error;
      return (data || []) as GoalConfigurationRow[];
    },
    enabled: !!profile?.id,
  });

  // DASH-056: alvo VIGENTE no instante de referência do período. Antes, mudar a meta reescrevia
  // o passado: o progresso de ontem era medido com o alvo de hoje. A RPC devolve NULL quando a
  // configuração não tinha versão naquele instante — aí o alvo atual continua valendo.
  const referencia = dateRange.to;
  const { data: historical } = useQuery({
    queryKey: ['goals-config-vigente', profile?.id, referencia.toISOString(), customGoals?.map(c => c.id).join(',')],
    queryFn: async () => {
      const ids = (customGoals || []).map(c => c.id);
      if (ids.length === 0) return [];
      const { data, error } = await supabase.rpc('goal_target_at_period', {
        p_goal_configuration_ids: ids,
        p_at: referencia.toISOString(),
      });
      if (error) throw error;
      return (data || []) as GoalTargetAtPeriod[];
    },
    // Só depois de a config carregar (antes disso a lista de ids é vazia) e quando existe
    // meta configurada; sem config, o padrão do tipo responde e a vigência é irrelevante.
    enabled: !!profile?.id && configLoaded && (customGoals?.length ?? 0) > 0,
  });

  const goals = useMemo((): Goal[] => {
    const messagesSent = messagesCount ?? 0;
    const contactsHandled = contactsCount ?? 0;
    // Encerramentos sem leitura (erro) não viram 0%: a taxa fica sem dado e sai da média.
    const taxa = closuresCount === undefined ? null : taxaDeResolucao(closuresCount, contactsHandled);
    const hasResolutionData = taxa !== null;
    const resolutionRate = taxa ?? 0;

    // E42: bug de precedência — `!x === false` avalia (!x) === false, então
    // "sem config" (x undefined) virava SEMPRE inativo em vez de "usar
    // default". Com a tabela vazia isso zerava `goals` para todo mundo e
    // DailyGoalsCard.tsx caía sempre no fallback hardcoded.
    const isMessageGoalActive = customGoals?.find(g => g.goal_type === 'messages_sent')?.is_active !== false;
    const isContactGoalActive = customGoals?.find(g => g.goal_type === 'contacts_handled')?.is_active !== false;
    const isResolutionGoalActive = customGoals?.find(g => g.goal_type === 'resolution_rate')?.is_active !== false;

    const allGoals: Goal[] = [];
    if (isMessageGoalActive) {
      allGoals.push({ id: 'messages-sent', label: 'Mensagens Enviadas', description: 'Total de mensagens enviadas no período',
        target: getGoalTarget('messages_sent', period, customGoals, historical), current: messagesSent, unit: 'mensagens',
        icon: MessageSquare, color: 'hsl(var(--primary))', priority: 'high' });
    }
    if (isContactGoalActive) {
      allGoals.push({ id: 'contacts-handled', label: 'Contatos Atendidos', description: 'Conversas com cliente que você respondeu no período',
        target: getGoalTarget('contacts_handled', period, customGoals, historical), current: contactsHandled, unit: 'contatos',
        icon: Users, color: 'hsl(var(--chart-2))', priority: 'high' });
    }
    if (isResolutionGoalActive) {
      allGoals.push({ id: 'resolution-rate', label: 'Taxa de Resolução', description: 'Encerramentos feitos por você sobre as conversas atendidas no período',
        target: getGoalTarget('resolution_rate', period, customGoals, historical), current: resolutionRate, unit: '%',
        icon: CheckCircle2, color: 'hsl(var(--chart-3))', priority: 'medium', hasData: hasResolutionData });
    }
    return allGoals;
  }, [messagesCount, contactsCount, closuresCount, period, customGoals, historical]);

  // DASH-055: alvo 0 (config inválida ou sem default) não divide por zero. A meta
  // continua ativa, mas sai do denominador — antes `current / 0` virava NaN e o
  // progresso geral da tela virava "NaN%".
  const overallProgress = useMemo(() => {
    const active = goals.filter(g => g.hasData !== false && Number.isFinite(g.target) && g.target > 0);
    if (active.length === 0) return 0;
    const soma = active.reduce((acc, g) => acc + Math.min((Math.max(0, g.current) / g.target) * 100, 100), 0);
    return Math.round(soma / active.length);
  }, [goals]);

  const progressoAnterior = useMemo(
    () => (countsAnterior ? progressoDoRecorte(goals, countsAnterior) : null),
    [goals, countsAnterior],
  );

  // FASE1: acao "Atualizar progresso" do kebab. Invalida tudo que alimenta a aba
  // Metas (contagens do periodo, do periodo anterior e config) num refetch so.
  const atualizar = useCallback(() => {
    void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0] ?? '').startsWith('goals-') });
  }, [queryClient]);

  const completedGoals = useMemo(
    // DASH-055: alvo 0 nunca está "cumprido" (0 >= 0 não prova nada).
    () => goals.filter(g => Number.isFinite(g.target) && g.target > 0 && g.current >= g.target).length,
    [goals],
  );

  // AA — variação do Progresso Geral contra a janela anterior. `null` enquanto não há
  // base de comparação (período anterior zerado): melhor "sem dado" do que "+∞%" inventado.
  const overallDelta = useMemo(() => {
    if (!previousCounts) return null;
    const prevResolution = taxaDeResolucao(previousCounts.closures, previousCounts.handled);
    const prevCurrent: Record<string, number | null> = {
      'messages-sent': previousCounts.messages,
      'contacts-handled': previousCounts.handled,
      'resolution-rate': prevResolution,
    };
    const active = goals.filter(g => g.hasData !== false && Number.isFinite(g.target) && g.target > 0);
    const prevActive = active.filter(g => prevCurrent[g.id] != null);
    if (prevActive.length === 0) return null;
    const prevProgress = Math.round(
      prevActive.reduce((acc, g) => acc + Math.min((Math.max(0, prevCurrent[g.id] as number) / g.target) * 100, 100), 0) / prevActive.length,
    );
    if (prevProgress <= 0) return null;
    return { pct: Math.round(((overallProgress - prevProgress) / prevProgress) * 100), previous: prevProgress };
  }, [goals, previousCounts, overallProgress]);
  // Inclui o perfil: as contagens só habilitam depois dele, então sem isto a tela mostraria 0% antes dos dados.
  const isLoading = loadingProfile || loadingMessages || loadingContacts || loadingClosures;

  useEffect(() => {
    if (isLoading || goals.length === 0) return;
    const allGoalsCompleted = overallProgress >= 100;
    if (allGoalsCompleted && !previousOverallComplete.current) {
      setCelebrationData({ title: 'Todas as Metas Alcançadas! 🏆', subtitle: 'Parabéns! Você completou todas as metas do período!', emoji: '🎉' });
      setShowCelebration(true);
      previousOverallComplete.current = true;
    } else if (!allGoalsCompleted) { previousOverallComplete.current = false; }

    const currentCompletedIds = new Set(
      goals.filter(g => Number.isFinite(g.target) && g.target > 0 && g.current >= g.target).map(g => g.id),
    );
    currentCompletedIds.forEach(id => {
      if (!previousCompletedGoals.current.has(id)) {
        const goal = goals.find(g => g.id === id);
        if (goal && !allGoalsCompleted) {
          setCelebrationData({ title: 'Meta Alcançada!', subtitle: `${goal.label}: ${goal.current}/${goal.target} ${goal.unit}`,
            emoji: goal.id === 'messages-sent' ? '💬' : goal.id === 'contacts-handled' ? '👥' : '✅' });
          setShowCelebration(true);
        }
      }
    });
    previousCompletedGoals.current = currentCompletedIds;
  }, [goals, overallProgress, isLoading]);

  return {
    period, setPeriod, configDialogOpen, setConfigDialogOpen,
    showCelebration, setShowCelebration, celebrationData,
    goals, overallProgress, completedGoals, isLoading, dateRange,
    progressoAnterior, rotuloAnterior: rotuloPeriodoAnterior(period), atualizar,
    goals, overallProgress, overallDelta, completedGoals, isLoading, dateRange,
  };
}
