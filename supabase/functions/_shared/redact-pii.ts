// IA-059 — documento e cartão não podem sair das edges em log.
// Mesmas regras de `mascararParaIA` (src/hooks/copilot/useDataMasking.ts), para
// o servidor e o navegador mascararem igual.

const CPF_RE = /\b\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d{2}\b/g;
const CNPJ_RE = /\b\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-.\s]?\d{2}\b/g;
const CARD_RE = /\b(?:\d{4}[-\s]?){3}\d{4}\b/g;

function maskLastDigits(m: string, keepLast: number): string {
  const maskCount = Math.max(0, (m.match(/\d/g) ?? []).length - keepLast);
  let replaced = 0;
  return m.replace(/\d/g, (d) => (replaced++ < maskCount ? "*" : d));
}

/** Mascara CPF, CNPJ e cartão numa string. Texto sem esses dados volta igual. */
export function redactDocumentos(text: string): string {
  if (typeof text !== "string" || text.length === 0) return text;
  return text
    .replace(CARD_RE, "**** **** **** ****")
    .replace(CNPJ_RE, (m) => maskLastDigits(m, 4))
    .replace(CPF_RE, (m) => maskLastDigits(m, 2));
}

/** Aplica `redactDocumentos` em toda string de um valor; números e chaves ficam intactos. */
export function redactDocumentosValue(value: unknown, seen?: WeakSet<object>): unknown {
  if (typeof value === "string") return redactDocumentos(value);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value;

  const visited = seen ?? new WeakSet<object>();
  if (visited.has(value)) return "[ciclo]";
  visited.add(value);

  if (Array.isArray(value)) return value.map((item) => redactDocumentosValue(item, visited));
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = redactDocumentosValue(val, visited);
  }
  return out;
}
