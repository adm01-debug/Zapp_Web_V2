import { Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { findKpiDefinition } from '@/lib/dashboard-kpi-dictionary';

interface KpiDefinitionHelpProps {
  /** Rótulo exibido no cartão (o dicionário resolve por label ou alias). */
  label: string;
  /** Desempata rótulos repetidos em telas diferentes. */
  groupId?: string;
}

/**
 * DASH-006 — ícone "i" ao lado do rótulo do KPI, com unidade, numerador e
 * denominador lidos do dicionário de indicadores.
 *
 * Não renderiza nada quando o rótulo não tem definição: melhor nenhum tooltip do
 * que um tooltip inventado.
 */
export function KpiDefinitionHelp({ label, groupId }: KpiDefinitionHelpProps) {
  const def = findKpiDefinition(label, groupId ? { groupId } : undefined);
  if (!def) return null;

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          tabIndex={0}
          className="inline-flex cursor-help text-muted-foreground/70 hover:text-foreground"
          aria-label={`Definição do indicador ${def.label}`}
          data-testid={`kpi-help-${def.key}`}
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-[280px] space-y-1 text-xs">
        <p className="font-medium">{def.label}</p>
        <p><span className="font-medium">Unidade:</span> {def.unitLabel}</p>
        <p><span className="font-medium">Numerador:</span> {def.numerator}</p>
        <p><span className="font-medium">Denominador:</span> {def.denominator}</p>
        {def.note && <p className="text-muted-foreground">{def.note}</p>}
      </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}