import { useState, useCallback } from 'react';
import { MOCK_FUNNEL_STAGES, mockDelay, radarMockEnabled } from './radarMockData';

export interface FunnelStage {
  stage: string;
  label: string;
  totalConversations: number;
  convertedToNext: number;
  conversionRate: number;
  avgTimeInStageMs: number;
  topDropOffReason: string | null;
}

export interface ConversionFunnel {
  vendorId: string;
  periodDays: number;
  stages: FunnelStage[];
  overallConversionRate: number;
  weakestStage: string;
  generatedAt: string;
}

export interface UseConversionFunnelAnalysisOptions {
  vendorId: string;
  periodDays?: number;
}

export interface ConversionFunnelAnalysisState {
  funnel: ConversionFunnel | null;
  isFetching: boolean;
  error: string | null;
  fetchFunnel: () => Promise<void>;
}

/**
 * CV-137 — Analise de funil de conversao por estagio BRINDE.
 * GET /api/radar-conversion-funnel?vendor_id=...&period_days=...
 *
 * Enquanto a rota nao existe no projeto, devolve os estagios de
 * `radarMockData`. Ver `VITE_RADAR_MOCK`.
 */
export function useConversionFunnelAnalysis({
  vendorId,
  periodDays = 30,
}: UseConversionFunnelAnalysisOptions): ConversionFunnelAnalysisState {
  const [funnel, setFunnel] = useState<ConversionFunnel | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchFunnel = useCallback(async () => {
    setIsFetching(true);
    setError(null);
    try {
      if (radarMockEnabled()) {
        const stages = await mockDelay(MOCK_FUNNEL_STAGES);
        const primeira = stages[0]?.totalConversations ?? 0;
        const fechadas = stages[stages.length - 1]?.totalConversations ?? 0;
        setFunnel({
          vendorId,
          periodDays,
          stages,
          overallConversionRate: primeira > 0 ? Number(((fechadas / primeira) * 100).toFixed(1)) : 0,
          weakestStage:
            stages
              .slice(0, -1)
              .reduce((pior, s) => (s.conversionRate < pior.conversionRate ? s : pior), stages[0])
              .stage,
          generatedAt: new Date().toISOString(),
        });
        return;
      }
      const res = await fetch(
        `/api/radar-conversion-funnel?vendor_id=${vendorId}&period_days=${periodDays}`,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFunnel(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao buscar funil');
    } finally {
      setIsFetching(false);
    }
  }, [vendorId, periodDays]);

  return { funnel, isFetching, error, fetchFunnel };
}
