/**
 * IA-070 — uma análise está DESATUALIZADA quando chegaram mensagens depois do
 * recorte que ela analisou. A referência é `coverage.lastMessageAt` (impressão
 * digital gravada pela edge); análises antigas, sem ela, caem para
 * `analyzed_at` e depois `created_at`.
 */

export interface AnalysisFreshnessSource {
  coverage?: unknown;
  analyzed_at?: string | null;
  created_at: string;
}

export interface AnalysisFreshness {
  stale: boolean;
  newMessages: number;
}

/**
 * Folga para diferença de relógio de mensagens otimistas (horário do cliente):
 * mensagem até 2 s depois da referência não acende o rótulo.
 */
const CLOCK_SKEW_MS = 2000;

function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function analysisReferenceTime(analysis: AnalysisFreshnessSource): number | null {
  const coverage = analysis.coverage;
  if (coverage && typeof coverage === 'object' && !Array.isArray(coverage)) {
    const fromCoverage = parseTime((coverage as { lastMessageAt?: unknown }).lastMessageAt);
    if (fromCoverage !== null) return fromCoverage;
  }
  return parseTime(analysis.analyzed_at) ?? parseTime(analysis.created_at);
}

export function getAnalysisFreshness(
  analysis: AnalysisFreshnessSource | null | undefined,
  messages: ReadonlyArray<{ created_at: string }>,
): AnalysisFreshness {
  if (!analysis) return { stale: false, newMessages: 0 };
  const reference = analysisReferenceTime(analysis);
  if (reference === null) return { stale: false, newMessages: 0 };
  let newMessages = 0;
  for (const m of messages) {
    const at = parseTime(m.created_at);
    if (at !== null && at > reference + CLOCK_SKEW_MS) newMessages += 1;
  }
  return { stale: newMessages > 0, newMessages };
}

export function staleLabel(newMessages: number): string {
  return `Desatualizada — ${newMessages} ${newMessages === 1 ? 'mensagem nova' : 'mensagens novas'}`;
}
