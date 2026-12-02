interface OwnPeriodBadgeProps {
  /** Texto curto visível no selo (ex.: "Período próprio"). */
  label: string;
  /** O que exatamente fica fora do filtro do topo — vai no tooltip e para leitor de tela. */
  detail: string;
}

/**
 * Selo dos cartões da Visão Geral que NÃO seguem o filtro do topo (período e/ou fila/agente) —
 * etapa 028 do Plano Dashboard 100: o usuário precisa saber quais números o filtro não alcança.
 */
export function OwnPeriodBadge({ label, detail }: OwnPeriodBadgeProps) {
  return (
    <span
      data-testid="own-period-badge"
      title={detail}
      className="inline-flex items-center h-[18px] px-1.5 rounded-md border border-border/60 bg-muted/40 text-2xs font-medium text-muted-foreground whitespace-nowrap shrink-0"
    >
      {label}
      <span className="sr-only">: {detail}</span>
    </span>
  );
}
