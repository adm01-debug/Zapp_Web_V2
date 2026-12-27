import { useState, useMemo } from 'react';
import { MessageCircle, Users, Crown, TrendingUp, BarChart3, Star, Layers, X, Lightbulb, Calendar, User, Minus } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useSatisfactionBreakdown } from '@/hooks/business/useCSAT';
import { useNPSMetrics, useNPSSurveys, NPS_SURVEY_LIMIT } from '@/hooks/business/useNPSSurveys';
import { DashboardCard, SectionHeader, CardSelect, PrimaryButton, InitialsAvatar } from './overview/DashboardCard';
import { DashboardKpiCard } from './overview/DashboardKpiCard';
import { SatisfactionAgentRanking } from './SatisfactionAgentRanking';
import { CHART_TICK_FONT_SIZE_SM, CHART_TOOLTIP_FONT_SIZE } from '@/lib/chart-theme';

const PERIOD_OPTIONS = [
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
] as const;

function EmptyBlock({ icon: Icon, title, sub, action }: { icon: React.ElementType; title: string; sub: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center py-8 text-muted-foreground gap-2">
      <Icon className="w-9 h-9 text-[hsl(var(--primary-text)/0.7)]" strokeWidth={1.6} />
      <p className="text-sm font-semibold text-foreground text-center">{title}</p>
      <p className="text-xs text-center max-w-[360px] leading-snug">{sub}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Lado direito do KPI hero quando não há dado: ícone + rótulo (mockup Satisfação). */
function KpiEmptyAside({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1 w-[100px] text-muted-foreground">
      <Icon className="w-6 h-6" strokeWidth={1.6} />
      <span className="text-2xs text-center leading-tight">{label}</span>
    </div>
  );
}

function getCSATColor(v: number | null) { if (v === null) return 'text-muted-foreground'; return v >= 85 ? 'text-success' : v >= 70 ? 'text-warning' : 'text-destructive'; }
function getNPSColor(v: number | null) { if (v === null) return 'text-muted-foreground'; return v >= 50 ? 'text-success' : v >= 0 ? 'text-warning' : 'text-destructive'; }

export function SatisfactionMetrics() {
  const [periodDays, setPeriodDays] = useState(30);
  const [tipDismissed, setTipDismissed] = useState(false);
  const [chartMode, setChartMode] = useState('both');
  const [queueMode, setQueueMode] = useState('csat');
  const [topN, setTopN] = useState('5');
  // C16: a lista do card mostra só o Top N; o ranking completo (com o resto da
  // equipe e a posição de cada um) abre no diálogo.
  const [rankingAberto, setRankingAberto] = useState(false);
  const { data: breakdown, isLoading, isError, refetch } = useSatisfactionBreakdown(periodDays as 7 | 30 | 90);
  const { surveys: npsSurveys, isTruncated: npsTruncado } = useNPSSurveys();
  // NPS do período agregado no banco (DASH-034): a leitura local de até 500 linhas
  // não dava conta de períodos com mais respostas que isso.
  const { metrics: npsPeriodo } = useNPSMetrics(periodDays);

  const npsScore = npsPeriodo ? Math.round(npsPeriodo.npsScore) : null;

  const hasCsat = (breakdown?.totalResponses ?? 0) > 0;
  const hasQueue = (breakdown?.byQueue?.length ?? 0) > 0;
  // A V2 não envia pesquisa NPS (CSAT automático é o PD-34): sem nenhuma linha na
  // tabela, o KPI de NPS fica sem número — o rótulo tem de dizer isso, não "sem
  // respostas no período".
  const hasNpsSurveys = (npsSurveys?.length ?? 0) > 0;

  // `t.date` já vem formatado ('dd/MM') de useSatisfactionBreakdown — não é ISO,
  // reformatar com date-fns aqui lança RangeError (Invalid time value).
  // DASH-063: NPS diário (−100 a 100) a partir das respostas já lidas, na mesma janela de
  // dias locais da timeline de CSAT (início do dia de hoje − (período − 1)), chave 'dd/MM'.
  // A lista vem do mais novo ao mais antigo com teto de NPS_SURVEY_LIMIT: se truncou, o dia
  // da resposta mais antiga carregada (e os anteriores) pode estar incompleto e fica null.
  // `cortouDias` só é verdadeiro quando o corte tira algum dia da janela: se as respostas lidas
  // já começam antes do início do período, o teto não deixou nenhum dia da série sem ponto.
  const { porDia: npsPorDia, cortouDias: npsCortouDias } = useMemo(() => {
    const porDia = new Map<string, number>();
    const lista = npsSurveys ?? [];
    if (lista.length === 0) return { porDia, cortouDias: false };
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    inicio.setDate(inicio.getDate() - (periodDays - 1));
    let corte = inicio.getTime();
    let cortouDias = false;
    if (npsTruncado) {
      const diaParcial = new Date(lista[lista.length - 1].created_at);
      diaParcial.setHours(0, 0, 0, 0);
      diaParcial.setDate(diaParcial.getDate() + 1);
      cortouDias = diaParcial.getTime() > inicio.getTime();
      corte = Math.max(corte, diaParcial.getTime());
    }
    const baldes = new Map<string, { promotores: number; detratores: number; total: number }>();
    for (const s of lista) {
      const quando = new Date(s.created_at);
      if (quando.getTime() < corte) continue;
      const chave = format(quando, 'dd/MM');
      const b = baldes.get(chave) ?? { promotores: 0, detratores: 0, total: 0 };
      b.total += 1;
      if (s.score >= 9) b.promotores += 1;
      else if (s.score <= 6) b.detratores += 1;
      baldes.set(chave, b);
    }
    for (const [chave, b] of baldes) porDia.set(chave, Math.round(((b.promotores - b.detratores) / b.total) * 100));
    return { porDia, cortouDias };
  }, [npsSurveys, npsTruncado, periodDays]);

  const timelineData = (breakdown?.timeline ?? []).map(t => ({
    date: t.date,
    CSAT: t.csatPercent != null ? Math.round(t.csatPercent) : null,
    NPS: npsPorDia.get(t.date) ?? null,
  }));
  const mostrarNps = chartMode === 'both';
  // Em 'Somente CSAT' só o CSAT conta: NPS sozinho não pode trocar o vazio por gráfico vazio.
  const hasTimeline = timelineData.some(t => t.CSAT !== null || (mostrarNps && t.NPS !== null));

  const distributionData = (breakdown?.distribution ?? []).map(d => ({
    nota: `Nota ${d.rating}`, count: d.count,
  }));

  const topAgent = breakdown?.byAgent?.[0];

  if (isError) {
    return (
      <DashboardCard>
        <div className="flex flex-col items-center py-12 text-muted-foreground gap-3">
          <MessageCircle className="w-10 h-10 opacity-30" />
          <p className="text-sm font-medium">Erro ao carregar dados de satisfação</p>
          <button onClick={() => refetch()} className="text-[13px] text-primary hover:underline">Tentar novamente</button>
        </div>
      </DashboardCard>
    );
  }

  const cyclePeriod = () => setPeriodDays(periodDays === 7 ? 30 : periodDays === 30 ? 90 : 7);

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <DashboardKpiCard index={0} size="hero" label="CSAT" value={hasCsat ? `${Math.round(breakdown!.csatPercent!)}%` : '—'}
          valueClassName={hasCsat ? getCSATColor(breakdown!.csatPercent!) : 'text-muted-foreground'}
          delta={hasCsat ? null : { text: 'sem período anterior', tone: 'muted' }}
          tile="green" icon={MessageCircle} bars={null} barsColor="green" chart="line"
          aside={!hasCsat ? <KpiEmptyAside icon={TrendingUp} label="Sem avaliações no período" /> : undefined}
        />
        <DashboardKpiCard index={1} size="hero" label="NPS" value={npsScore != null ? String(npsScore) : '—'}
          valueClassName={npsScore != null ? getNPSColor(npsScore) : 'text-muted-foreground'}
          delta={npsScore != null
            ? { text: `${npsPeriodo!.totalResponses} respostas no período`, tone: 'muted' }
            : { text: hasNpsSurveys ? 'sem respostas no período' : 'nenhuma pesquisa enviada ainda', tone: 'muted' }}
          tile="blue" icon={Users} bars={null} barsColor="blue" chart="bars"
          aside={npsScore == null ? <KpiEmptyAside icon={BarChart3} label={hasNpsSurveys ? 'Sem respostas no período' : 'Sem pesquisas enviadas'} /> : undefined}
        />
        <DashboardKpiCard index={2} size="hero" label="Respostas CSAT" value={isLoading ? '—' : String(breakdown?.totalResponses ?? 0)}
          delta={{ text: `nos últimos ${periodDays} dias`, tone: 'muted' }}
          tile="violet" icon={MessageCircle} bars={null} barsColor="violet" chart="none"
          aside={<KpiEmptyAside icon={Minus} label="Sem variação" />}
        />
        <DashboardKpiCard index={3} size="hero" label="Top Agente" value={topAgent?.agentName?.split(' ')[0] ?? 'Sem dados'}
          valueClassName={topAgent ? undefined : 'text-2xl text-muted-foreground'}
          delta={topAgent ? { text: `${Math.round(topAgent.csatPercent)}% CSAT`, tone: 'success' } : { text: 'no período selecionado', tone: 'muted' }}
          tile="amber" icon={Crown} bars={null} barsColor="amber" chart="none"
          aside={topAgent ? <InitialsAvatar name={topAgent.agentName} size={44} /> : <KpiEmptyAside icon={User} label="Sem avaliações no período" />}
        />
      </div>

      {/* Body */}
      <div className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-4">
        {/* Principal */}
        <div className="space-y-4">
          <DashboardCard testid="sat-evolution-card" variant="comfortable">
            <SectionHeader icon={TrendingUp} title="Evolução da Satisfação" subtitle="CSAT e NPS ao longo do tempo" tileSize={44} size="lg"
              right={(
                <div className="flex items-center gap-2">
                  <CardSelect name="Modo gráfico" value={chartMode} onValueChange={setChartMode} options={[{ value: 'both', label: 'CSAT e NPS' }, { value: 'csat', label: 'Somente CSAT' }]} testid="sat-chart-mode" />
                  <CardSelect name="Período da evolução da satisfação" value={String(periodDays)} onValueChange={(v) => setPeriodDays(Number.parseInt(v))} options={PERIOD_OPTIONS.map(o => ({ value: o.value, label: o.label }))} testid="sat-period" />
                </div>
              )}
            />
            <div className="relative h-[280px]">
              {!hasTimeline ? (
                <>
                  {/* Eixos desenhados mesmo sem dado (mockup) */}
                  <div className="absolute inset-0 flex">
                    <div className="w-10 flex flex-col justify-between py-2 text-2xs text-muted-foreground/70 text-right pr-2 relative">
                      <span className="absolute -left-4 top-1/2 -rotate-90 origin-center text-2xs text-muted-foreground whitespace-nowrap">Pontuação</span>
                      {[100, 75, 50, 25, 0].map((v) => <span key={v}>{v}</span>)}
                    </div>
                    <div className="flex-1 border-l border-b border-border/50 relative">
                      {[0, 1, 2, 3].map((i) => <div key={i} className="absolute left-0 right-0 border-t border-dashed border-border/30" style={{ top: `${(i + 1) * 20}%` }} />)}
                      <div className="absolute left-0 right-0 -bottom-6 flex justify-between text-2xs text-muted-foreground/70 px-2">
                        {['08h', '10h', '12h', '14h', '16h', '18h', '20h'].map((h) => <span key={h}>{h}</span>)}
                      </div>
                    </div>
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <EmptyBlock icon={BarChart3} title="Ainda não há avaliações de satisfação neste período"
                      sub="Quando seus clientes avaliarem os atendimentos, você verá aqui a evolução do CSAT e NPS ao longo do tempo."
                      action={<PrimaryButton icon={Calendar} onClick={cyclePeriod}>Selecionar outro período</PrimaryButton>}
                    />
                  </div>
                </>
              ) : (
                <div
                  className="h-full w-full"
                  role="img"
                  aria-label={`Evolução da satisfação: ${timelineData.length} pontos de ${mostrarNps ? 'CSAT e NPS' : 'CSAT'}`}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={timelineData} margin={{ top: 8, right: mostrarNps ? 24 : 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/0.4)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: CHART_TICK_FONT_SIZE_SM, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="csat" tick={{ fontSize: CHART_TICK_FONT_SIZE_SM, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
                    {mostrarNps && (
                      <YAxis yAxisId="nps" orientation="right" tick={{ fontSize: CHART_TICK_FONT_SIZE_SM, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} domain={[-100, 100]} ticks={[-100, -50, 0, 50, 100]} />
                    )}
                    <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: CHART_TOOLTIP_FONT_SIZE }} />
                    <Line yAxisId="csat" type="monotone" dataKey="CSAT" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: 'hsl(var(--primary))' }} connectNulls />
                    {mostrarNps && (
                      <Line yAxisId="nps" type="monotone" dataKey="NPS" stroke="hsl(var(--dash-green))" strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: 'hsl(var(--dash-green))' }} connectNulls />
                    )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="flex items-center justify-center gap-6 mt-8 text-[13px]">
              <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-primary" />CSAT</span>
              {chartMode === 'both' && <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-dash-green" />NPS</span>}
            </div>
            {mostrarNps && npsCortouDias && (
              <p className="mt-2 text-center text-2xs text-muted-foreground" data-testid="sat-nps-truncado">
                NPS diário baseado nas últimas {NPS_SURVEY_LIMIT} respostas; dias mais antigos ficam sem ponto.
              </p>
            )}
          </DashboardCard>

          <DashboardCard testid="sat-distribution-card" variant="comfortable">
            <SectionHeader icon={BarChart3} title="Distribuição das avaliações (CSAT)" subtitle="Percentual de respostas por nota" tileSize={44} size="lg" />
            <div className="h-[200px] rounded-xl border border-border/50 bg-muted/10 flex items-center justify-center">
              {!hasCsat ? (
                <EmptyBlock icon={Star} title="Sem avaliações no período" sub="As respostas dos clientes aparecerão aqui, distribuídas por nota de 1 a 5." />
              ) : (
                <div
                  className="h-full w-full"
                  role="img"
                  aria-label={`Distribuição das avaliações por nota: ${distributionData.length} notas de 1 a 5`}
                >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distributionData} margin={{ top: 12, right: 12, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/0.4)" vertical={false} />
                    <XAxis dataKey="nota" tick={{ fontSize: CHART_TICK_FONT_SIZE_SM, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: CHART_TICK_FONT_SIZE_SM, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: CHART_TOOLTIP_FONT_SIZE }} />
                    <Bar dataKey="count" name="Respostas" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                </div>
              )}
            </div>
          </DashboardCard>
        </div>

        {/* Rail */}
        <div className="space-y-4">
          <DashboardCard testid="sat-queue-card" variant="comfortable">
            <SectionHeader icon={Layers} title="Satisfação por fila" subtitle="CSAT médio e volume de respostas por fila" tileSize={44} size="lg"
              right={<CardSelect name="Modo fila" value={queueMode} onValueChange={setQueueMode} options={[{ value: 'csat', label: 'CSAT' }, { value: 'volume', label: 'Volume' }]} testid="sat-queue-mode" />}
            />
            <div className="rounded-xl border border-border/50 bg-muted/10 min-h-[150px] flex items-center justify-center">
              {!hasQueue ? (
                <EmptyBlock icon={Layers} title="Sem dados para exibir" sub="Não há avaliações registradas nas filas durante o período selecionado." />
              ) : (
                <div className="w-full p-3 space-y-2.5">
                  {[...breakdown!.byQueue].sort((a, b) => queueMode === 'volume' ? b.responses - a.responses : b.csatPercent - a.csatPercent).slice(0, 5).map(q => (
                    <div key={q.queueId} className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="truncate text-foreground">{q.queueName}</span>
                      <span className={cn('font-semibold tabular-nums', getCSATColor(q.csatPercent))}>{queueMode === 'volume' ? q.responses : `${Math.round(q.csatPercent)}%`}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DashboardCard>

          <DashboardCard testid="sat-agents-card" variant="comfortable">
            <SectionHeader icon={Users} title="Top agentes por satisfação" subtitle="Agentes com maior CSAT no período" tileSize={44} size="lg"
              right={(
                <div className="flex items-center gap-2">
                  <CardSelect name="Modo agentes" value="csat" onValueChange={() => undefined} options={[{ value: 'csat', label: 'CSAT' }]} testid="sat-agents-mode" />
                  <CardSelect name="Top N agentes por satisfação" value={topN} onValueChange={setTopN} options={[{ value: '3', label: 'Top 3' }, { value: '5', label: 'Top 5' }, { value: '10', label: 'Top 10' }]} testid="sat-agents-top" />
                </div>
              )}
            />
            <div className="rounded-xl border border-border/50 bg-muted/10 min-h-[150px] flex items-center justify-center">
              {!hasCsat || !breakdown?.byAgent?.length ? (
                <EmptyBlock icon={User} title="Sem dados para exibir" sub="Ainda não há avaliações de satisfação para os agentes neste período." />
              ) : (
                <div className="w-full p-3 space-y-2.5">
                  {breakdown.byAgent.slice(0, Number.parseInt(topN)).map((a, i) => (
                    <div key={a.agentId} className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-2xs font-bold text-muted-foreground w-3">{i + 1}.</span>
                        <InitialsAvatar name={a.agentName} size={24} />
                        <span className="truncate text-foreground">{a.agentName}</span>
                      </div>
                      <span className={cn('font-semibold tabular-nums', getCSATColor(a.csatPercent))}>{Math.round(a.csatPercent)}%</span>
                    </div>
                  ))}
                  {breakdown.byAgent.length > Number.parseInt(topN) && (
                    <button
                      type="button"
                      data-testid="sat-agents-ver-todos"
                      onClick={() => setRankingAberto(true)}
                      className="w-full pt-1 text-2xs font-semibold text-[hsl(var(--primary-text))] hover:underline"
                    >
                      Ver ranking completo ({breakdown.byAgent.length} agentes)
                    </button>
                  )}
                </div>
              )}
            </div>
          </DashboardCard>

          {!tipDismissed && (
            <DashboardCard testid="sat-tip-card" variant="comfortable" className="bg-primary/5 border-primary/25">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-dash-tile-blue flex items-center justify-center shrink-0"><Lightbulb className="w-5 h-5 text-white" /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[hsl(var(--primary-text))]">Dica</p>
                  <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">Incentive seus clientes a avaliarem os atendimentos. A satisfação do cliente ajuda a identificar pontos de melhoria e reconhecer sua equipe.</p>
                </div>
                <button aria-label="Fechar dica" onClick={() => setTipDismissed(true)} className="shrink-0 w-7 h-7 rounded-md flex items-center justify-center hover:bg-muted/60"><X className="w-4 h-4 text-muted-foreground" /></button>
              </div>
            </DashboardCard>
          )}
        </div>
      </div>

      <SatisfactionAgentRanking
        open={rankingAberto}
        onOpenChange={setRankingAberto}
        agents={(breakdown?.byAgent ?? []).map((a) => ({
          agentId: a.agentId,
          agentName: a.agentName,
          csat: Math.round(a.csatPercent),
          responses: a.responses,
        }))}
      />
    </div>
  );
}
