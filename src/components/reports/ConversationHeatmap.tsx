/**
 * ConversationHeatmap — reports/ version
 *
 * PURPOSE: Self-contained, zero-prop widget for embedding inside the
 * Reports page. Fetches its own data and exposes a period selector
 * that the dashboard version does not have.
 *
 * KEY DIFFERENCES from dashboard/ConversationHeatmap:
 *  - Named export (imported directly by AdvancedReportsView)
 *  - Zero props — fully self-contained, no external data injection
 *  - Period selector dropdown: 7 / 30 / 90 days  ← UNIQUE TO THIS FILE
 *  - Single metric: volume only (no response_time / satisfaction tabs)
 *  - TanStack Query (staleTime 5 min) chamando a RPC `messages_heatmap_day_hour`
 *    (DASH-035): a contagem dia x hora é feita no banco (máx. 168 linhas, fuso
 *    America/Sao_Paulo) — não lê `messages` cru nem trunca no teto do PostgREST
 *  - Simple Tailwind opacity classes for color (bg-primary/25 …/60, bg-warning/80, bg-destructive/80)
 *  - No animations (no framer-motion dependency)
 *  - No onCellClick callback
 *  - No hotspot detection, no stats summary row
 *
 * DO NOT merge with dashboard/ConversationHeatmap — that file is a
 * configurable, prop-driven widget with multi-metric tabs, Framer Motion
 * and TanStack Query caching. Both serve distinct UI contexts.
 */
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Flame } from 'lucide-react';

interface HeatmapCell {
  day: number;
  hour: number;
  count: number;
}

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

// DASH-035: mesma RPC e mesmo parseamento do dashboard/ConversationHeatmap
// (`dia_semana` 0=Dom, `hora` 0-23 em America/Sao_Paulo), agora com o intervalo
// do filtro de período dos relatórios (`p_from`/`p_to`).
function useHeatmapDiaHora(period: string) {
  return useQuery({
    queryKey: ['reports-conversation-heatmap', period],
    queryFn: async (): Promise<HeatmapCell[]> => {
      const p_to = new Date();
      const p_from = new Date(p_to.getTime() - Number.parseInt(period, 10) * 24 * 60 * 60 * 1000);
      const { data, error } = await supabase.rpc('messages_heatmap_day_hour', {
        p_from: p_from.toISOString(),
        p_to: p_to.toISOString(),
      });
      if (error) throw error;

      const counts = new Map<string, number>();
      ((data || []) as Array<{ dia_semana: number; hora: number; total: number }>).forEach((r) => {
        const key = `${r.dia_semana}-${r.hora}`;
        counts.set(key, (counts.get(key) || 0) + Number(r.total ?? 0));
      });

      const cells: HeatmapCell[] = [];
      for (let d = 0; d < 7; d++) {
        for (let h = 0; h < 24; h++) {
          cells.push({ day: d, hour: h, count: counts.get(`${d}-${h}`) || 0 });
        }
      }
      return cells;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function ConversationHeatmap() {
  const [period, setPeriod] = useState('30');
  const { data: cells, isPending: loading, isError, refetch } = useHeatmapDiaHora(period);
  const data = useMemo(() => cells ?? [], [cells]);
  const isEmpty = data.length > 0 && data.every(c => c.count === 0);

  const maxCount = useMemo(() => Math.max(1, ...data.map(c => c.count)), [data]);

  const getIntensity = (count: number): string => {
    if (count === 0) return 'bg-muted/20';
    const ratio = count / maxCount;
    if (ratio > 0.75) return 'bg-destructive/80';
    if (ratio > 0.5) return 'bg-warning/80';
    if (ratio > 0.25) return 'bg-primary/60';
    return 'bg-primary/25';
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <Flame className="w-4 h-4 text-primary" />
            Heatmap de Volume
          </CardTitle>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger aria-label="Período" className="w-28 h-7 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 dias</SelectItem>
              <SelectItem value="30">30 dias</SelectItem>
              <SelectItem value="90">90 dias</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-40 bg-muted/20 rounded-xl animate-pulse" />
        ) : isError ? (
          <div role="alert" className="flex flex-col items-center gap-2 py-8 text-center">
            <p className="text-sm text-muted-foreground">Não foi possível carregar o mapa de calor.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : isEmpty ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Sem mensagens no período selecionado.
          </p>
        ) : (
          <div className="space-y-1">
            {/* Header: hours */}
            <div className="flex gap-0.5 ml-10">
              {HOURS.filter(h => h % 3 === 0).map(h => (
                <div key={h} className="text-[9px] text-muted-foreground w-[calc((100%-40px)/8)] text-center">
                  {String(h).padStart(2, '0')}h
                </div>
              ))}
            </div>
            {/* Grid */}
            {DAYS.map((dayName, dayIdx) => (
              <div key={dayIdx} className="flex items-center gap-0.5">
                <span className="text-3xs text-muted-foreground w-10 text-right pr-1">{dayName}</span>
                <div className="flex gap-0.5 flex-1">
                  {HOURS.map(h => {
                    const cell = data.find(c => c.day === dayIdx && c.hour === h);
                    return (
                      <div
                        key={h}
                        className={`aspect-square flex-1 rounded-sm transition-colors ${getIntensity(cell?.count || 0)}`}
                        title={`${dayName} ${h}h: ${cell?.count || 0} mensagens`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
            {/* Legend */}
            <div className="flex items-center gap-2 justify-end pt-2">
              <span className="text-[9px] text-muted-foreground">Menos</span>
              <div className="flex gap-0.5">
                {['bg-muted/20', 'bg-primary/25', 'bg-primary/60', 'bg-warning/80', 'bg-destructive/80'].map((c, i) => (
                  <div key={i} className={`w-3 h-3 rounded-sm ${c}`} />
                ))}
              </div>
              <span className="text-[9px] text-muted-foreground">Mais</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
