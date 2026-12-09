import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Progress } from '@/components/ui/progress';
import { Star, TrendingUp, MessageSquareHeart, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCSAT } from '@/hooks/business/useCSAT';
import { useCSATDispatchStats } from '@/hooks/business/useCSATDispatchStats';
import { useUserRole } from '@/hooks/system/useUserRole';
import { motion } from 'framer-motion';

const ratingColors: Record<number, string> = {
  1: 'bg-destructive',
  2: 'bg-warning',
  3: 'bg-warning',
  4: 'bg-success/70',
  5: 'bg-success',
};

export function CSATDashboard() {
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('month');
  const { stats, surveys, isLoading } = useCSAT(period);
  const { funnel, isLoading: funnelLoading, isError: funnelError } = useCSATDispatchStats(period);
  const { isAdmin, isSupervisor } = useUserRole();
  const isStaff = isAdmin || isSupervisor;

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-muted rounded w-1/3" />
            <div className="h-20 bg-muted rounded" />
          </div>
        </CardContent>
      </Card>
    );
  }

  const avgScore = stats?.average || 0;
  const total = stats?.total || 0;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <MessageSquareHeart className="w-5 h-5 text-primary" />
          Satisfação do Cliente (CSAT)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <ToggleGroup type="single" value={period} onValueChange={(v) => { if (v) setPeriod(v as typeof period); }} className="grid grid-cols-3 w-full">
          <ToggleGroupItem value="today">Hoje</ToggleGroupItem>
          <ToggleGroupItem value="week">Semana</ToggleGroupItem>
          <ToggleGroupItem value="month">Mês</ToggleGroupItem>
        </ToggleGroup>

        {/* Funil da pesquisa: agendadas -> enviadas -> respondidas */}
        <section aria-label="Funil da pesquisa" className="space-y-2">
          <h4 className="text-sm font-medium text-muted-foreground">Funil da pesquisa</h4>
          {funnelLoading ? (
            <div className="animate-pulse h-14 bg-muted rounded" data-testid="csat-funnel-loading" />
          ) : funnelError || !funnel ? (
            <p role="alert" className="text-sm text-destructive">
              Não foi possível carregar o funil da pesquisa.
            </p>
          ) : funnel.scheduled + funnel.sent + funnel.failed === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma pesquisa enviada no período</p>
          ) : (
            <>
              <dl className="grid grid-cols-5 gap-2 text-center">
                {[
                  { label: 'Agendadas', value: String(funnel.scheduled) },
                  { label: 'Enviadas', value: String(funnel.sent) },
                  { label: 'Respondidas', value: String(funnel.responded) },
                  { label: 'Taxa de resposta', value: funnel.responseRate === null ? '—' : `${funnel.responseRate.toFixed(0)}%` },
                  { label: 'Falhas', value: String(funnel.failed) },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg bg-muted/30 p-2">
                    <dt className="text-xs text-muted-foreground">{item.label}</dt>
                    <dd className="text-lg font-semibold text-foreground">{item.value}</dd>
                  </div>
                ))}
              </dl>
              {isStaff && funnel.failed > 0 && (
                <p className="text-xs text-muted-foreground">
                  Falhas: consentimento revogado, conexão indisponível, erro do provedor ou convite expirado (72 h).
                </p>
              )}
            </>
          )}
        </section>

        {/* Score Overview */}
        <div className="flex items-center gap-6">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="flex flex-col items-center"
          >
            <span className="text-4xl font-bold text-foreground">{avgScore.toFixed(1)}</span>
            <div className="flex gap-0.5 mt-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={cn(
                    'w-4 h-4',
                    star <= Math.round(avgScore) ? 'fill-warning text-warning' : 'text-muted-foreground/20'
                  )}
                />
              ))}
            </div>
            <span className="text-xs text-muted-foreground mt-1">{total} avaliações</span>
          </motion.div>

          {/* Distribution */}
          <div className="flex-1 space-y-2">
            {[5, 4, 3, 2, 1].map((rating) => {
              const count = stats?.distribution[rating] || 0;
              const percentage = total > 0 ? (count / total) * 100 : 0;
              return (
                <div key={rating} className="flex items-center gap-2 text-sm">
                  <span className="w-4 text-muted-foreground">{rating}</span>
                  <Star className="w-3 h-3 fill-warning text-warning" />
                  <div className="flex-1">
                    <Progress value={percentage} className={cn('h-2', `[&>div]:${ratingColors[rating]}`)} aria-label={`${rating} estrelas - ${percentage.toFixed(0)}%`} />
                  </div>
                  <span className="w-8 text-right text-xs text-muted-foreground">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Feedback */}
        {surveys.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground flex items-center gap-1">
              <BarChart3 className="w-3.5 h-3.5" />
              Feedbacks Recentes
            </h4>
            <div className="space-y-2 max-h-40 overflow-auto">
              {surveys.filter(s => s.feedback).slice(0, 5).map((survey) => (
                <div key={survey.id} className="flex items-start gap-2 p-2 rounded-lg bg-muted/30 text-sm">
                  <div className="flex gap-0.5 mt-0.5 shrink-0">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={cn('w-3 h-3', star <= survey.rating ? 'fill-warning text-warning' : 'text-muted-foreground/20')}
                      />
                    ))}
                  </div>
                  <p className="text-muted-foreground line-clamp-2">{survey.feedback}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
