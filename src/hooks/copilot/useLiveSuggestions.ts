/**
 * #2002 — Sugestões ao vivo para o Copiloto RADAR.
 *
 * Subscreve `copilot_insights` (insight_type='suggestion') em realtime para a
 * sessão ativa, e sobrepõe as plays estáticas do estágio atual como fallback.
 */
import { useEffect, useState, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  WINNING_PLAYS,
  getPlaysByStage,
  type WinningPlay,
  type SaleStage,
  type ReplyTone,
} from '@/data/copilot/winning-plays';

export interface LiveInsight {
  id: string;
  insightType: string;
  content: string;
  source: 'ai' | 'static';
  createdAt: string;
  shownAt: string | null;
  usedAt: string | null;
  dismissedAt: string | null;
}

export interface LiveSuggestionsResult {
  plays: WinningPlay[];
  insights: LiveInsight[];
  isConnected: boolean;
  activeTone: ReplyTone;
  setActiveTone: (tone: ReplyTone) => void;
  markUsed: (insightId: string) => Promise<void>;
  markDismissed: (insightId: string) => Promise<void>;
}

export function useLiveSuggestions({
  sessionId,
  stage,
}: {
  sessionId: string | null;
  stage?: SaleStage;
}): LiveSuggestionsResult {
  const [insights, setInsights] = useState<LiveInsight[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [activeTone, setActiveTone] = useState<ReplyTone>('direto');

  const plays = useMemo<WinningPlay[]>(() => {
    if (stage) return getPlaysByStage(stage);
    return WINNING_PLAYS.slice(0, 3);
  }, [stage]);

  useEffect(() => {
    if (!sessionId) return;

    supabase
      .from('copilot_insights')
      .select('id, insight_type, content, source, created_at, shown_at, used_at, dismissed_at')
      .eq('session_id', sessionId)
      .eq('insight_type', 'suggestion')
      .is('dismissed_at', null)
      .order('created_at', { ascending: false })
      .limit(10)
      .then(({ data }) => {
        if (data) setInsights(data.map(mapRow));
      });

    const channel = supabase
      .channel(`copilot_insights:${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'copilot_insights',
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          if (row.insight_type === 'suggestion') {
            setInsights((prev) => [mapRow(row), ...prev].slice(0, 10));
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'copilot_insights',
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          const updated = mapRow(payload.new as Record<string, unknown>);
          setInsights((prev) =>
            updated.dismissedAt
              ? prev.filter((i) => i.id !== updated.id)
              : prev.map((i) => (i.id === updated.id ? updated : i)),
          );
        },
      )
      .subscribe((status) => {
        setIsConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
      setIsConnected(false);
    };
  }, [sessionId]);

  const markUsed = useCallback(async (insightId: string) => {
    await supabase
      .from('copilot_insights')
      .update({ used_at: new Date().toISOString() })
      .eq('id', insightId);
  }, []);

  const markDismissed = useCallback(async (insightId: string) => {
    await supabase
      .from('copilot_insights')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('id', insightId);
  }, []);

  return { plays, insights, isConnected, activeTone, setActiveTone, markUsed, markDismissed };
}

function mapRow(row: Record<string, unknown>): LiveInsight {
  return {
    id: String(row.id),
    insightType: String(row.insight_type ?? ''),
    content: String(row.content ?? ''),
    source: (row.source as 'ai' | 'static') ?? 'ai',
    createdAt: String(row.created_at ?? ''),
    shownAt: row.shown_at ? String(row.shown_at) : null,
    usedAt: row.used_at ? String(row.used_at) : null,
    dismissedAt: row.dismissed_at ? String(row.dismissed_at) : null,
  };
}
