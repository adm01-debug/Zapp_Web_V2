/**
 * DASH-040 — orçamento de desempenho por widget.
 *
 * Cada card do Dashboard tem um teto de tempo entre o mount e a primeira exibição
 * de dado real (a troca de skeleton por conteúdo). O medidor fica no card, então a
 * medição vale para qualquer indicador que use o card, sem instrumentar cada hook.
 *
 * O resultado é publicado em `window.__zappWidgetLatency` (somente em dev/teste ou
 * quando `localStorage['zapp:widget-latency'] = '1'`) — nada é mostrado ao usuário
 * final nem enviado para fora do navegador.
 */
export const WIDGET_BUDGET_MS = 2500;

export interface LatencySample {
  widget: string;
  ms: number;
  budgetMs: number;
  /** `true` quando o card passou do teto. */
  overBudget: boolean;
  at: string;
}

type Registo = LatencySample[];

const registo: Registo = [];
const inicio = new Map<string, number>();

export function widgetBudgetMs(widget: string, orcamento?: number): number {
  return orcamento ?? WIDGET_BUDGET_MS;
}

/** Marca o começo da espera do card. Chamar uma vez, no primeiro render. */
export function startWidgetClock(widget: string): void {
  if (inicio.has(widget)) return;
  inicio.set(widget, agora());
}

function agora(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function deveExpor(): boolean {
  if (typeof window === 'undefined') return false;
  if (process.env.NODE_ENV !== 'production') return true;
  try {
    return window.localStorage.getItem('zapp:widget-latency') === '1';
  } catch {
    return false;
  }
}

/**
 * Fecha a medição do card na primeira exibição de dado. Idempotente: chamadas
 * seguintes não reescrevem a amostra (o que interessa é a primeira pintura).
 */
export function finishWidgetClock(widget: string, orcamento?: number): LatencySample | null {
  const t0 = inicio.get(widget);
  if (t0 === undefined) return null;
  inicio.delete(widget);
  const budgetMs = widgetBudgetMs(widget, orcamento);
  const ms = Math.round(agora() - t0);
  const amostra: LatencySample = {
    widget,
    ms,
    budgetMs,
    overBudget: ms > budgetMs,
    at: new Date().toISOString(),
  };
  registo.push(amostra);
  if (deveExpor()) {
    const alvo = window as unknown as { __zappWidgetLatency?: LatencySample[] };
    alvo.__zappWidgetLatency = registo.slice();
  }
  return amostra;
}

/** Amostras coletadas nesta página (para teste e para o modo de inspeção). */
export function latencySamples(): LatencySample[] {
  return registo.slice();
}

/** Usado pelos testes para isolar cenários. */
export function resetLatencyForTests(): void {
  registo.length = 0;
  inicio.clear();
}
