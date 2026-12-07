// X103/X108 — dia a dia do tamanho do público do segmento no painel de detalhes.
//
// A contagem era só "quantos são agora": o operador decidia reusar um segmento em
// campanha sem saber que o público tinha caído à metade desde a última medição. A
// rotina diária (`talkx_snapshot_segment_counts`) grava o ponto do dia; aqui a série
// aparece como mini-barras, com a variação da janela escrita por extenso.
import { TrendingDown, TrendingUp, RefreshCw } from 'lucide-react';
import { useSegmentCountTrend } from '@/hooks/integrations/useTalkXSegmentCountHistory';
import { fmtInt } from '../talkxShared';

export { useSegmentCountTrend };

interface Props {
  segmentId: string;
}

const BAR_HEIGHT_PX = 28;

/**
 * Sem número inventado: série curta (menos de 2 pontos) mostra o último medido e
 * explica que a tendência nasce com o segundo dia — nada de traço "0 → 0" que
 * pareceria público zerado.
 */
export function SegmentCountTrendBlock({ segmentId }: Props) {
  const { data, isLoading, isError, refetch } = useSegmentCountTrend(segmentId);
  const points = data?.points ?? [];

  return (
    <div>
      <p className="text-xs font-semibold text-foreground mb-1 inline-flex items-center gap-1">
        {(data?.delta ?? 0) < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
        Público dia a dia
      </p>
      {isLoading ? (
        <div className="h-8 w-full rounded bg-muted/40 animate-pulse" aria-busy="true" aria-label="Carregando histórico de público" />
      ) : isError ? (
        <div className="flex items-center gap-2">
          <p className="text-2xs text-muted-foreground">Não foi possível carregar o histórico de público.</p>
          <button type="button" onClick={() => refetch()} className="text-2xs text-primary inline-flex items-center gap-1 hover:underline">
            <RefreshCw className="w-3 h-3" /> Tentar de novo
          </button>
        </div>
      ) : points.length === 0 ? (
        <p className="text-2xs text-muted-foreground">
          A rotina diária ainda não mediu este segmento. A primeira medição entra na próxima execução (todo dia de madrugada).
        </p>
      ) : (
        <>
          <div className="flex items-end gap-[2px] h-8" role="img" aria-label={`Público dos últimos ${points.length} dias`}>
            {points.map((p) => {
              const max = Math.max(...points.map((x) => x.contact_count), 1);
              const h = Math.max(1, Math.round((p.contact_count / max) * BAR_HEIGHT_PX));
              return (
                <div
                  key={p.counted_on}
                  title={`${p.counted_on}: ${fmtInt(p.contact_count)} contatos`}
                  style={{ height: `${h}px` }}
                  className="flex-1 min-w-[3px] rounded-sm bg-primary/60"
                />
              );
            })}
          </div>
          <p className="text-2xs text-foreground-secondary mt-1">
            {fmtInt(data?.last ?? 0)} contatos hoje
            {data?.delta != null && data.delta !== 0 && (
              <span className={data.delta > 0 ? 'text-[hsl(var(--success-text,var(--primary-text)))]' : 'text-destructive'}>
                {' · '}
                {data.delta > 0 ? '+' : '−'}{fmtInt(Math.abs(data.delta))} em {data.windowDays} dias
              </span>
            )}
            {points.length < 2 && ' · a variação aparece a partir da segunda medição'}
          </p>
        </>
      )}
    </div>
  );
}
