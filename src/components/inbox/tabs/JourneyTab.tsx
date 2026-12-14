import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BarChart3, Route } from 'lucide-react';
import { formatRelativeTime } from '@/lib/formatters';
import { useAuth } from '@/hooks/auth/useAuth';
import { useJourneyTimeline } from '@/hooks/chat/journey/useJourneyTimeline';
import { useJourneyActors } from '@/hooks/chat/journey/useJourneyActors';
import { ANY_PERIOD_SERIES_DAYS, computeJourneyStats, type StatsUserProfile } from '@/lib/journey/stats';
import { describePeriod, previousRange, resolveRange, type JourneyPeriod } from '@/lib/journey/periodRange';
import {
  CATEGORY_META, type JourneyCategory, type JourneyTarget, type JourneyTypeFilterValue,
} from '@/lib/journey/model';
import { useChatMessageNavigation } from '@/components/inbox/chat/chatMessageNavigation';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from './SectionCard';
import { JourneyFilters, type JourneyFilterUser } from './journey/JourneyFilters';
import { JourneyTimeline } from './journey/JourneyTimeline';
import { JourneyStatsHero } from './journey/JourneyStatsHero';
import { JourneyHealthChip } from './journey/JourneyHealthChip';

interface JourneyTabProps {
  contactId: string;
}

/** Período com que a aba abre (S045), o mesmo padrão da barra de filtros. */
const PERIODO_PADRAO: JourneyPeriod = { preset: '30d' };
/** Minutos em `45min` ou `2h 12min`; sem base, `—`. */
function formatMinutes(min: number | null): string {
  if (min == null || !Number.isFinite(min)) return '—';
  const total = Math.round(min);
  if (total < 60) return `${total}min`;
  const h = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${h}h` : `${h}h ${rest}min`;
}

/** Duração de ligação (segundos) no mesmo vocabulário dos minutos. */
function formatSeconds(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '—';
  return formatMinutes(seconds / 60);
}

function formatMoney(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

/** Variação % contra o período anterior; sem base de comparação não inventa número. */
function trendOf(current: number, previous: number | null | undefined): number | null {
  if (previous == null || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

const NOMES_DOS_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** Aba Journey — estatísticas do contato + filtros + timeline completa por dia (S084/S096/J12). */
export function JourneyTab({ contactId }: JourneyTabProps) {
  const [period, setPeriod] = useState<JourneyPeriod>(PERIODO_PADRAO);
  const [type, setType] = useState<JourneyTypeFilterValue>('all');
  const [userIds, setUserIds] = useState<string[]>([]);

  const navigation = useChatMessageNavigation();
  const { user, profile } = useAuth();

  const categoria: 'all' | JourneyCategory = type === 'all' ? 'all' : type;
  const timeline = useJourneyTimeline(contactId, { period, category: categoria, users: userIds });

  // Ponta aberta ("Qualquer data") não tem intervalo para medir: a série usa a janela do card.
  // `agora` vem do `useState` (inicializador é função pura para o lint) e não muda a cada render.
  const [agora] = useState(() => new Date());
  const range = useMemo(() => {
    const resolvido = resolveRange(period, agora);
    return {
      from: resolvido.from ?? new Date(agora.getTime() - ANY_PERIOD_SERIES_DAYS * 86_400_000),
      to: resolvido.to ?? agora,
    };
  }, [period, agora]);

  const perfilDoUsuario = useMemo<Record<string, StatsUserProfile> | undefined>(
    () => (user?.id
      ? { [user.id]: { name: profile?.name ?? user.email ?? 'Você', avatarUrl: profile?.avatar_url ?? null } }
      : undefined),
    [user, profile],
  );

  // Média de resposta do período anterior: a base da tendência do card.
  const responseAnterior = useMemo(() => {
    const prev = previousRange(range);
    if (!prev) return null;
    return computeJourneyStats(timeline.previousStatsInput, prev, null, agora).response.avgResponseMin;
  }, [timeline.previousStatsInput, range, agora]);

  const stats = useMemo(
    () => computeJourneyStats(timeline.statsInput, range, null, agora, perfilDoUsuario),
    [timeline.statsInput, range, agora, perfilDoUsuario],
  );

  // Quem agiu: foto, nome e cor vêm do lote de perfis (S063), não mais do resolvedor
  // local que só conhecia o usuário logado e chamava todo o resto de "Atendente".
  const atores = useJourneyActors({
    actorIds: timeline.actorIds,
    currentUserId: user?.id ?? null,
  });

  // Mesma chave do hook da timeline (`contact`, `system` ou id do atendente); o filtro
  // mostra só quem agiu no recorte carregado, do mais ativo para o menos.
  const usuarios = useMemo<JourneyFilterUser[]>(
    () => atores.people
      .map((pessoa) => ({
        id: pessoa.key,
        kind: (pessoa.kind === 'self' ? 'user' : pessoa.kind) as JourneyFilterUser['kind'],
        name: pessoa.name,
        avatarUrl: pessoa.avatarUrl,
        count: timeline.actorCounts[pessoa.key] ?? 0,
      }))
      .filter((pessoa) => pessoa.count > 0)
      .sort((a, b) => b.count - a.count),
    [atores.people, timeline.actorCounts],
  );

  // Mensagem abre na conversa (mesma ponte do "Ver na conversa" da aba Arquivos); os demais
  // tipos de episódio ainda não têm destino, então avisam em vez de fingir que abriram.
  const onOpen = useCallback(
    (target: JourneyTarget) => {
      if (target.type === 'message' && navigation?.openMessage) {
        navigation.openMessage(target.id);
        return;
      }
      toast.info('Este episódio ainda não abre na tela', {
        description: 'Mensagens abrem na conversa; os demais tipos ficam visíveis na timeline.',
      });
    },
    [navigation],
  );

  const carregando = timeline.isLoading;
  const periodLabel = describePeriod(period);

  return (
    <div className="flex flex-col gap-4" data-testid="history-tab">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0"><Route className="w-5 h-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-foreground">Journey</h2>
          <p className="text-sm text-muted-foreground">Estatísticas e toda a jornada de relacionamento com este contato.</p>
        </div>
      </div>

      <SectionCard icon={BarChart3} title="Estatísticas do contato" subtitle="Independe do período abaixo" tone="blue">
        <JourneyHealthChip
          lastInteractionAt={stats.lastInteractionAt}
          recentInteractions={timeline.days.flatMap((day) => day.events.map((event) => event.at))}
        />
        {carregando ? (
          <div className="space-y-2" data-testid="journey-stats-hero-loading">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <JourneyStatsHero
            loading={false}
            contact={{
              messages: stats.totals.messages,
              sent: stats.totals.messagesSent,
              received: stats.totals.messagesReceived,
              calls: stats.calls.total,
              emails: stats.totals.emails,
              since: stats.firstInteractionAt,
              last: stats.lastInteractionAt,
              lastLabel: stats.lastInteractionAt ? formatRelativeTime(stats.lastInteractionAt) : 'Sem contato',
              avgResponseLabel: formatMinutes(stats.response.avgResponseMin),
              episodes: stats.episodes.episodes,
              csat: stats.csat,
            }}
            period={{
              label: periodLabel,
              total: stats.totals.all,
              totalTrendPct: trendOf(stats.totals.all, stats.previous?.totals.all),
              lastContactLabel: stats.lastInteractionAt ? formatRelativeTime(stats.lastInteractionAt) : '—',
              avgResponseLabel: formatMinutes(stats.response.avgResponseMin),
              avgResponseTrendPct: trendOf(stats.response.avgResponseMin ?? 0, responseAnterior),
              resolutions: stats.episodes.resolutions,
              calls: {
                total: stats.calls.total,
                answered: stats.calls.answered,
                missed: stats.calls.missed,
                talkLabel: formatSeconds(stats.calls.avgTalkSeconds),
              },
              emails: {
                sent: stats.emails.sent,
                received: stats.emails.received,
                unanswered: stats.emails.unansweredInbound,
              },
              tasks: stats.tasks,
              notes: stats.totals.notes,
              files: stats.totals.files,
              deals: { count: stats.deals.count, valueLabel: formatMoney(stats.deals.valueTotal) },
            }}
            series={stats.dailySeries}
            distribution={(Object.keys(CATEGORY_META) as JourneyCategory[])
              .filter((cat) => (timeline.counts[cat] ?? 0) > 0)
              .map((cat) => ({
                key: cat,
                label: CATEGORY_META[cat].label,
                count: timeline.counts[cat] ?? 0,
                barClass: CATEGORY_META[cat].railClass,
                dotClass: CATEGORY_META[cat].badgeClass,
              }))}
            ranking={stats.users.ranking.map((pessoa) => ({
              id: pessoa.agentId,
              name: pessoa.name ?? 'Atendente',
              avatarUrl: pessoa.avatarUrl,
              count: pessoa.count,
              pct: pessoa.pct,
            }))}
            peak={stats.peakHour == null && stats.peakWeekday == null ? null : {
              hourLabel: stats.peakHour == null ? '—' : `${String(stats.peakHour).padStart(2, '0')}h`,
              weekdayLabel: stats.peakWeekday == null ? '—' : NOMES_DOS_DIAS[stats.peakWeekday],
            }}
          />
        )}
      </SectionCard>

      <JourneyFilters
        period={period}
        onPeriodChange={setPeriod}
        type={type}
        onTypeChange={setType}
        userIds={userIds}
        onUserIdsChange={setUserIds}
        users={usuarios}
        typeCounts={timeline.counts}
        filteredCount={timeline.days.reduce((soma, dia) => soma + dia.events.length, 0)}
        totalCount={stats.totals.all}
      />

      {timeline.isError ? (
        <p className="text-sm text-destructive py-6 text-center" data-testid="journey-timeline-error">
          Não foi possível carregar a jornada. Tente novamente em instantes.
        </p>
      ) : (
        <JourneyTimeline
          days={timeline.days}
          resolve={(actor) => atores.resolve(actor)}
          onOpen={onOpen}
          loading={carregando}
        />
      )}

      {timeline.hasMore && (
        <button
          type="button"
          onClick={timeline.loadMore}
          className="self-center h-9 px-4 rounded-lg border border-border bg-card text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          Carregar mais
        </button>
      )}
    </div>
  );
}