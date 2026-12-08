import { Activity } from 'lucide-react';
import { useRealSentimentData } from '@/hooks/dashboard/useSentimentTrend';
import { SentimentStatsCards } from '../SentimentHelpers';
import { buildSentimentStats } from '../sentimentStats';
import { DashboardCard, SectionHeader } from './DashboardCard';

const PERIODO_DIAS = 14;

/**
 * KPIs numericos de sentimento do periodo. Os cards (SentimentStatsCards) e o
 * calculo (buildSentimentStats) ja existiam sem tela; o grafico ao lado mostra
 * a serie, este cartao mostra os numeros fechados.
 * A consulta e a MESMA de SentimentTrendCard para o periodo padrao: o cache do
 * TanStack Query entrega o resultado sem uma segunda ida ao banco.
 */
export function SentimentStatsCard() {
  const data = useRealSentimentData(PERIODO_DIAS);
  const stats = buildSentimentStats(data ?? []);

  return (
    <DashboardCard testid="sentiment-stats-card">
      <SectionHeader
        icon={Activity}
        title="Sentimento em números"
        tileSize={34}
      />
      {!data || data.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground min-h-[100px]">
          Sem análises de sentimento no período
        </div>
      ) : (
        <div className="text-2xs">
          <SentimentStatsCards stats={stats} />
        </div>
      )}
    </DashboardCard>
  );
}
