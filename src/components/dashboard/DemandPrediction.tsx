import { useState } from 'react';
import { motion } from 'framer-motion';
import { 
  TrendingUp, TrendingDown, Clock, AlertTriangle, 
  Minus, Brain, Sparkles, Info
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer,
  ReferenceLine, Tooltip as RechartsTooltip,
} from 'recharts';
import { CHART_LABEL_FONT_SIZE } from '@/lib/chart-theme';
import { useDemandPrediction, PredictionPoint } from '@/hooks/business/useDemandPrediction';
import { useOnlineCapacity } from '@/hooks/business/useOnlineCapacity';

interface DemandPredictionProps {
  data?: PredictionPoint[];
  currentCapacity?: number;
  className?: string;
}

export function DemandPrediction({ data: externalData, currentCapacity, className }: DemandPredictionProps) {
  const onlineCapacity = useOnlineCapacity();
  // `null` = sem referência (lista de operacionais ou canal de presença ainda
  // sem resposta). Sem referência o card não acusa risco nenhum.
  const capacidade = currentCapacity ?? onlineCapacity;
  const { data, insights, backtest, methodology, isLoading, isError } = useDemandPrediction(externalData, capacidade ?? undefined);
  const [hoveredPoint, setHoveredPoint] = useState<PredictionPoint | null>(null);
  // Carregando ou erro: a série está vazia; não mostrar tendência/capacidade/gráfico inventados a partir de zeros.
  const semDados = isLoading || isError;

  interface TooltipPayload { payload: PredictionPoint; }

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: TooltipPayload[] }) => {
    if (!active || !payload?.length) return null;
    const point = payload[0].payload;
    return (
      <div className="bg-popover/95 backdrop-blur-sm border rounded-lg p-3 shadow-lg">
        <div className="font-medium mb-1">{point.time}</div>
        {point.actual !== undefined && (
          <div className="text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span>Observado: {point.actual}</span>
          </div>
        )}
        <div className="text-sm flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-secondary" />
          <span>Estimado: {point.predicted}</span>
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          Faixa 7 dias: {point.lower} - {point.upper}
        </div>
      </div>
    );
  };

  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            Previsão de Demanda
            <Badge variant="outline" className="ml-2 gap-1">
              <Sparkles className="w-3 h-3" />
              Heurística
            </Badge>
          </CardTitle>
          <Tooltip>
            <TooltipTrigger>
              <Info className="w-4 h-4 text-muted-foreground" />
            </TooltipTrigger>
            <TooltipContent className="max-w-xs" data-testid="demand-methodology">
              {methodology} Não é modelo estatístico: serve como referência, não como garantia.
            </TooltipContent>
          </Tooltip>
        </div>
      </CardHeader>
      
      <CardContent>
        {!semDados && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <InsightCard label="Tendência" value={insights.trend === 'up' ? 'Subindo' : 'Descendo'}
            icon={insights.trend === 'up' ? TrendingUp : TrendingDown}
            color={insights.trend === 'up' ? 'text-warning' : 'text-success'} />
          <InsightCard label="Pico Previsto" value={`${insights.maxPredicted} msgs`}
            subValue={`às ${insights.peakTime}`} icon={Clock} />
          <InsightCard label="Média Prevista" value={`${Math.round(insights.avgPredicted)} msgs`} icon={Minus} />
          <InsightCard label="Capacidade"
            value={insights.capacityRisk === null ? 'Sem referência' : insights.capacityRisk ? 'Em Risco' : 'OK'}
            subValue={capacidade === null
              ? 'aguardando a presença dos atendentes'
              : `${capacidade} atendente${capacidade === 1 ? '' : 's'} online`}
            icon={insights.capacityRisk === null ? Info : insights.capacityRisk ? AlertTriangle : TrendingUp}
            color={insights.capacityRisk === null
              ? 'text-muted-foreground'
              : insights.capacityRisk ? 'text-destructive' : 'text-success'}
            alert={insights.capacityRisk === true} />
        </div>
        )}

        <p className="text-xs text-muted-foreground mb-3" data-testid="demand-backtest">
          {isLoading
            ? 'Carregando histórico de mensagens…'
            : isError
              ? 'Não foi possível carregar o histórico de mensagens agora.'
              : backtest && backtest.n > 0
                ? `Erro médio nas últimas ${backtest.n} horas completas: ${backtest.mae} msgs${backtest.mape !== null ? ` (${backtest.mape}%)` : ' (sem mensagens observadas para calcular %)'}`
                : 'Sem horas completas de hoje para medir o erro da estimativa.'}
        </p>

        {semDados ? (
          <div
            className={cn('h-64 rounded-lg bg-muted/30', isLoading && 'animate-pulse')}
            data-testid="demand-sem-dados"
            aria-hidden="true"
          />
        ) : (
        <>
        <div
          className="h-64"
          role="img"
          aria-label={`Previsão de demanda: ${data.length} pontos, com o observado de hoje, a estimativa pela média de 7 dias e a faixa mín–máx`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="actualGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="predictionGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--secondary))" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="hsl(var(--secondary))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="confidenceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--secondary))" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="hsl(var(--secondary))" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
              <XAxis dataKey="time" className="text-xs" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis className="text-xs" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
              <RechartsTooltip content={<CustomTooltip />} />
              <ReferenceLine y={currentCapacity} stroke="hsl(var(--destructive))" strokeDasharray="5 5"
                label={{ value: 'Capacidade', position: 'right', fill: 'hsl(var(--destructive))', fontSize: CHART_LABEL_FONT_SIZE }} />
              <Area type="monotone" dataKey="upper" stroke="transparent" fill="url(#confidenceGradient)" fillOpacity={1} />
              <Area type="monotone" dataKey="lower" stroke="transparent" fill="hsl(var(--background))" fillOpacity={1} />
              <Area type="monotone" dataKey="actual" stroke="hsl(var(--primary))" strokeWidth={2}
                fill="url(#actualGradient)" fillOpacity={1} dot={{ fill: 'hsl(var(--primary))', strokeWidth: 0, r: 3 }} />
              <Area type="monotone" dataKey="predicted" stroke="hsl(var(--secondary))" strokeWidth={2}
                strokeDasharray="5 5" fill="url(#predictionGradient)" fillOpacity={1}
                dot={{ fill: 'hsl(var(--secondary))', strokeWidth: 0, r: 3 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center justify-center gap-6 mt-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2"><div className="w-3 h-0.5 bg-primary" /><span>Observado (hoje)</span></div>
          <div className="flex items-center gap-2"><div className="w-3 h-0.5 bg-secondary border-dashed border-t-2 border-secondary" /><span>Estimado (média 7 dias, mesma hora)</span></div>
          <div className="flex items-center gap-2"><div className="w-3 h-3 bg-secondary/20 rounded" /><span>Faixa (mín–máx 7 dias)</span></div>
          <div className="flex items-center gap-2"><div className="w-3 h-0.5 bg-destructive border-dashed border-t-2 border-destructive" /><span>Capacidade Máxima</span></div>
        </div>
        </>
        )}
      </CardContent>
    </Card>
  );
}

interface InsightCardProps {
  label: string; value: string; subValue?: string;
  icon: typeof TrendingUp; color?: string; alert?: boolean;
}

function InsightCard({ label, value, subValue, icon: Icon, color = 'text-primary', alert }: InsightCardProps) {
  return (
    <motion.div whileHover={{ scale: 1.02 }}
      className={cn("p-3 rounded-lg border bg-card/50", alert && "border-destructive/50 bg-destructive/5")}>
      <div className="flex items-center gap-2 mb-1">
        <Icon className={cn("w-4 h-4", color)} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <div className={cn("font-semibold", color)}>{value}</div>
      {subValue && <div className="text-xs text-muted-foreground">{subValue}</div>}
    </motion.div>
  );
}
