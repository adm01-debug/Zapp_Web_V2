import { fmtInt } from '../talkxShared';
import {
  CIRCUNFERENCIA,
  RAIO,
  talkxArcosDoAnel,
  talkxFaturasDoAnel,
  talkxPercentualDaAudiencia,
  type TalkXProgressRingProps,
} from './talkxProgressRing';

export type { TalkXProgressRingProps };

export function TalkXProgressRing({ audience, processed, failed }: TalkXProgressRingProps) {
  const total = audience ?? 0;
  if (total <= 0) {
    return (
      <p data-testid="talkx-progress-ring-vazio" className="text-xs text-foreground-secondary">
        Audiência da campanha não informada — sem anel de progresso.
      </p>
    );
  }

  const percentual = talkxPercentualDaAudiencia(processed, total);
  const faturas = talkxFaturasDoAnel(processed, failed, total);

  const arcos = talkxArcosDoAnel(faturas, total);

  return (
    <div data-testid="talkx-progress-ring" className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-6">
      <svg
        viewBox="0 0 120 120"
        className="h-[132px] w-[132px] shrink-0 -rotate-90"
        role="img"
        aria-label={`${percentual}% da audiência processada: ${fmtInt(processed)} de ${fmtInt(total)}`}
      >
        <circle cx="60" cy="60" r={RAIO} fill="none" stroke="hsl(var(--muted))" strokeWidth="10" />
        {arcos.map((arco) => (
          arco.comprimento > 0 && (
            <circle
              key={arco.chave}
              data-testid={`talkx-progress-ring-${arco.chave}`}
              cx="60"
              cy="60"
              r={RAIO}
              fill="none"
              stroke={arco.cor}
              strokeWidth="10"
              strokeLinecap="butt"
              strokeDasharray={`${arco.comprimento} ${CIRCUNFERENCIA}`}
              strokeDashoffset={arco.dashOffset}
              className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-500"
            />
          )
        ))}
      </svg>
      <div className="min-w-0 text-center sm:text-left">
        <p className="text-3xl font-bold tabular-nums text-foreground leading-none">{percentual}%</p>
        <p className="mt-1 text-2xs text-foreground-secondary">
          {`${fmtInt(processed)} de ${fmtInt(total)} processados`}
        </p>
        <ul className="mt-3 space-y-1">
          {arcos.map((arco) => (
            <li key={arco.chave} className="flex items-center gap-2 text-2xs text-foreground-secondary">
              <span aria-hidden="true" className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: arco.cor }} />
              <span className="font-semibold text-foreground">{arco.rotulo}</span>
              <span className="tabular-nums">{`${fmtInt(arco.valor)} · ${arco.percentual}%`}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
