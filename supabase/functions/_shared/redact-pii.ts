// IA-059 — documento e cartão não podem sair das edges em log.
// L-40 — e também não podem sair para o provedor de IA.
// Mesmas regras de `mascararParaIA` (src/hooks/copilot/useDataMasking.ts), para
// o servidor e o navegador mascararem igual.

const CPF_RE = /\b\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d{2}\b/g;
const CNPJ_RE = /\b\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-.\s]?\d{2}\b/g;
const CARD_RE = /\b(?:\d{4}[-\s]?){3}\d{4}\b/g;

// IA-059 — log de webhook não é lugar para telefone nem e-mail do contato.
// A ordem importa: telefone/e-mail são mascarados ANTES de CPF/CNPJ/cartão,
// senão um número de 11 dígitos viraria documento e sobraria pedaço de telefone.
const PHONE_RE = /(?<![\d])(?:\d{1,3}(?:[\s-]?\d{2}){1,5})(?![\d])/g;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

/** Telefone: preserva só o DDD e o começo (`5511***`), o suficiente para rastrear. */
function maskPhone(m: string): string {
  const digitos = m.replace(/\D/g, '');
  if (digitos.length < 8) return m;
  // A máscara para no último dígito: o que vier depois é pontuação (`.`/`,`), não telefone.
  let vistos = 0;
  return m.replace(/\d/g, (d) => (++vistos > 10 ? d : '*'));
}

/** E-mail: preserva a primeira letra e o domínio (`f***@empresa.com`). */
function maskEmail(m: string): string {
  const at = m.lastIndexOf('@');
  if (at <= 0) return m;
  const local = m.slice(0, at);
  const dominio = m.slice(at);
  return `${local[0]}***${dominio}`;
}

function maskLastDigits(m: string, keepLast: number): string {
  const maskCount = Math.max(0, (m.match(/\d/g) ?? []).length - keepLast);
  let replaced = 0;
  return m.replace(/\d/g, (d) => (replaced++ < maskCount ? "*" : d));
}

// IA-059 — credencial em log é vazamento com prazo de validade: quem lê o log
// usa a chave até ela rodar. Estes padrões cobrem o que de fato circula nas
// edges: bearer do cliente, chave de provedor de IA, JWT do Supabase, segredo de
// webhook e `api_key=` em query/body. A ordem importa: `Bearer <token>` antes
// dos padrões genéricos, senão o token vira "***" e o prefixo sobra.
const BEARER_RE = /\b[Bb]earer\s+[A-Za-z0-9._~+/=-]{8,}/g;
const PROVIDER_KEY_RE = /\b(?:sk|rk|pk|sk-ant|sk-proj)-[A-Za-z0-9_-]{12,}\b/g;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
// JSON (`"token":"x"`) e query (`token=x`) caem na mesma regra.
const SECRET_KEY_VALUE_RE =
  /\b((?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|senha|secret|token)"?\s*[=:]\s*)("?[^\s"',;&]{6,}"?)/gi;
const AUTH_HEADER_RE = /\bAuthorization\s*:\s*(?!Bearer)([^\s"',;&]{6,})/gi;

/** Mascara credencial (bearer, chave de provedor, JWT e `chave=valor`) numa string. */
export function redactSegredos(text: string): string {
  if (typeof text !== "string" || text.length === 0) return text;
  return text
    .replace(BEARER_RE, "Bearer ***")
    .replace(PROVIDER_KEY_RE, "***")
    .replace(JWT_RE, "***")
    .replace(AUTH_HEADER_RE, "Authorization: ***")
    .replace(SECRET_KEY_VALUE_RE, (_m, prefixo: string, valor: string) =>
      `${prefixo}${valor.startsWith('"') ? '"***"' : "***"}`);
}

/** Mascara CPF, CNPJ, cartão e credenciais numa string. Texto sem esses dados volta igual. */
export function redactDocumentos(text: string): string {
  if (typeof text !== "string" || text.length === 0) return text;
  return redactSegredos(
    text
      .replace(CARD_RE, "**** **** **** ****")
      .replace(CNPJ_RE, (m) => maskLastDigits(m, 4))
      .replace(CPF_RE, (m) => maskLastDigits(m, 2)),
  );
}

/**
 * IA-059 — redige o texto ANTES de qualquer `console.*` das edges: telefone,
 * e-mail, documento, cartão e credencial. É este nome que o `validation.ts`
 * exporta, para que log de edge nasca mascarado em vez de depender de cada
 * chamador lembrar do redator.
 */
export function redactLogText(text: string): string {
  if (typeof text !== "string" || text.length === 0) return text;
  return redactDocumentos(redactSegredos(text.replace(EMAIL_RE, maskEmail).replace(PHONE_RE, maskPhone)));
}

/** `Logger` usa o mesmo redator: nenhum ponto de log da edge escapa da máscara. */
export function redactLogValue(value: unknown, seen?: WeakSet<object>): unknown {
  if (typeof value === "string") return redactLogText(value);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  if (value instanceof Error) {
    return { name: value.name, message: redactLogText(value.message) };
  }

  const visited = seen ?? new WeakSet<object>();
  if (visited.has(value)) return "[ciclo]";
  visited.add(value);

  if (Array.isArray(value)) return value.map((item) => redactLogValue(item, visited));
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = redactLogValue(val, visited);
  }
  return out;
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

/**
 * L-40 — o que a IA ENVIA também precisa de máscara.
 *
 * Redige cada `content` textual, seja string ou partes (`{type:'text', text}`).
 * Nada é removido nem reordenado: a mensagem volta com o mesmo papel e o mesmo
 * número de partes, só com os dígitos de documento/cartão cobertos. Entrada que
 * não é lista volta como veio (o chamador já validou a forma).
 */
export function redactAiMessages<T>(messages: T): T {
  if (!Array.isArray(messages)) return messages;

  const redactContent = (content: unknown): unknown => {
    if (typeof content === "string") return redactDocumentos(content);
    if (!Array.isArray(content)) return content;
    return content.map((part) => {
      if (!part || typeof part !== "object") return part;
      const { text } = part as { text?: unknown };
      if (typeof text !== "string") return part;
      return { ...(part as Record<string, unknown>), text: redactDocumentos(text) };
    });
  };

  return messages.map((message) => {
    if (!message || typeof message !== "object") return message;
    const rec = message as Record<string, unknown>;
    if (!("content" in rec)) return message;
    return { ...rec, content: redactContent(rec.content) };
  }) as T;
}
