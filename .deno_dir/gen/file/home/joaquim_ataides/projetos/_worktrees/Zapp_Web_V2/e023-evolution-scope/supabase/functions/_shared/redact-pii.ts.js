// IA-059 — documento e cartão não podem sair das edges em log.
// L-40 — e também não podem sair para o provedor de IA.
// Mesmas regras de `mascararParaIA` (src/hooks/copilot/useDataMasking.ts), para
// o servidor e o navegador mascararem igual.
const CPF_RE = /\b\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d{2}\b/g;
const CNPJ_RE = /\b\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-.\s]?\d{2}\b/g;
const CARD_RE = /\b(?:\d{4}[-\s]?){3}\d{4}\b/g;
function maskLastDigits(m, keepLast) {
  const maskCount = Math.max(0, (m.match(/\d/g) ?? []).length - keepLast);
  let replaced = 0;
  return m.replace(/\d/g, (d)=>replaced++ < maskCount ? "*" : d);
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
const SECRET_KEY_VALUE_RE = /\b((?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|senha|secret|token)"?\s*[=:]\s*)("?[^\s"',;&]{6,}"?)/gi;
const AUTH_HEADER_RE = /\bAuthorization\s*:\s*(?!Bearer)([^\s"',;&]{6,})/gi;
/** Mascara credencial (bearer, chave de provedor, JWT e `chave=valor`) numa string. */ export function redactSegredos(text) {
  if (typeof text !== "string" || text.length === 0) return text;
  return text.replace(BEARER_RE, "Bearer ***").replace(PROVIDER_KEY_RE, "***").replace(JWT_RE, "***").replace(AUTH_HEADER_RE, "Authorization: ***").replace(SECRET_KEY_VALUE_RE, (_m, prefixo, valor)=>`${prefixo}${valor.startsWith('"') ? '"***"' : "***"}`);
}
/** Mascara CPF, CNPJ, cartão e credenciais numa string. Texto sem esses dados volta igual. */ export function redactDocumentos(text) {
  if (typeof text !== "string" || text.length === 0) return text;
  return redactSegredos(text.replace(CARD_RE, "**** **** **** ****").replace(CNPJ_RE, (m)=>maskLastDigits(m, 4)).replace(CPF_RE, (m)=>maskLastDigits(m, 2)));
}
/** Aplica `redactDocumentos` em toda string de um valor; números e chaves ficam intactos. */ export function redactDocumentosValue(value, seen) {
  if (typeof value === "string") return redactDocumentos(value);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  const visited = seen ?? new WeakSet();
  if (visited.has(value)) return "[ciclo]";
  visited.add(value);
  if (Array.isArray(value)) return value.map((item)=>redactDocumentosValue(item, visited));
  const out = {};
  for (const [key, val] of Object.entries(value)){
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
 */ export function redactAiMessages(messages) {
  if (!Array.isArray(messages)) return messages;
  const redactContent = (content)=>{
    if (typeof content === "string") return redactDocumentos(content);
    if (!Array.isArray(content)) return content;
    return content.map((part)=>{
      if (!part || typeof part !== "object") return part;
      const { text } = part;
      if (typeof text !== "string") return part;
      return {
        ...part,
        text: redactDocumentos(text)
      };
    });
  };
  return messages.map((message)=>{
    if (!message || typeof message !== "object") return message;
    const rec = message;
    if (!("content" in rec)) return message;
    return {
      ...rec,
      content: redactContent(rec.content)
    };
  });
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9yZWRhY3QtcGlpLnRzIl0sInNvdXJjZXNDb250ZW50IjpbIi8vIElBLTA1OSDigJQgZG9jdW1lbnRvIGUgY2FydMOjbyBuw6NvIHBvZGVtIHNhaXIgZGFzIGVkZ2VzIGVtIGxvZy5cbi8vIEwtNDAg4oCUIGUgdGFtYsOpbSBuw6NvIHBvZGVtIHNhaXIgcGFyYSBvIHByb3ZlZG9yIGRlIElBLlxuLy8gTWVzbWFzIHJlZ3JhcyBkZSBgbWFzY2FyYXJQYXJhSUFgIChzcmMvaG9va3MvY29waWxvdC91c2VEYXRhTWFza2luZy50cyksIHBhcmFcbi8vIG8gc2Vydmlkb3IgZSBvIG5hdmVnYWRvciBtYXNjYXJhcmVtIGlndWFsLlxuXG5jb25zdCBDUEZfUkUgPSAvXFxiXFxkezN9Wy5cXHNdP1xcZHszfVsuXFxzXT9cXGR7M31bLS5cXHNdP1xcZHsyfVxcYi9nO1xuY29uc3QgQ05QSl9SRSA9IC9cXGJcXGR7Mn1bLlxcc10/XFxkezN9Wy5cXHNdP1xcZHszfVsvXFxzXT9cXGR7NH1bLS5cXHNdP1xcZHsyfVxcYi9nO1xuY29uc3QgQ0FSRF9SRSA9IC9cXGIoPzpcXGR7NH1bLVxcc10/KXszfVxcZHs0fVxcYi9nO1xuXG5mdW5jdGlvbiBtYXNrTGFzdERpZ2l0cyhtOiBzdHJpbmcsIGtlZXBMYXN0OiBudW1iZXIpOiBzdHJpbmcge1xuICBjb25zdCBtYXNrQ291bnQgPSBNYXRoLm1heCgwLCAobS5tYXRjaCgvXFxkL2cpID8/IFtdKS5sZW5ndGggLSBrZWVwTGFzdCk7XG4gIGxldCByZXBsYWNlZCA9IDA7XG4gIHJldHVybiBtLnJlcGxhY2UoL1xcZC9nLCAoZCkgPT4gKHJlcGxhY2VkKysgPCBtYXNrQ291bnQgPyBcIipcIiA6IGQpKTtcbn1cblxuLy8gSUEtMDU5IOKAlCBjcmVkZW5jaWFsIGVtIGxvZyDDqSB2YXphbWVudG8gY29tIHByYXpvIGRlIHZhbGlkYWRlOiBxdWVtIGzDqiBvIGxvZ1xuLy8gdXNhIGEgY2hhdmUgYXTDqSBlbGEgcm9kYXIuIEVzdGVzIHBhZHLDtWVzIGNvYnJlbSBvIHF1ZSBkZSBmYXRvIGNpcmN1bGEgbmFzXG4vLyBlZGdlczogYmVhcmVyIGRvIGNsaWVudGUsIGNoYXZlIGRlIHByb3ZlZG9yIGRlIElBLCBKV1QgZG8gU3VwYWJhc2UsIHNlZ3JlZG8gZGVcbi8vIHdlYmhvb2sgZSBgYXBpX2tleT1gIGVtIHF1ZXJ5L2JvZHkuIEEgb3JkZW0gaW1wb3J0YTogYEJlYXJlciA8dG9rZW4+YCBhbnRlc1xuLy8gZG9zIHBhZHLDtWVzIGdlbsOpcmljb3MsIHNlbsOjbyBvIHRva2VuIHZpcmEgXCIqKipcIiBlIG8gcHJlZml4byBzb2JyYS5cbmNvbnN0IEJFQVJFUl9SRSA9IC9cXGJbQmJdZWFyZXJcXHMrW0EtWmEtejAtOS5ffisvPS1dezgsfS9nO1xuY29uc3QgUFJPVklERVJfS0VZX1JFID0gL1xcYig/OnNrfHJrfHBrfHNrLWFudHxzay1wcm9qKS1bQS1aYS16MC05Xy1dezEyLH1cXGIvZztcbmNvbnN0IEpXVF9SRSA9IC9cXGJleUpbQS1aYS16MC05Xy1dezgsfVxcLltBLVphLXowLTlfLV17OCx9XFwuW0EtWmEtejAtOV8tXXs4LH1cXGIvZztcbi8vIEpTT04gKGBcInRva2VuXCI6XCJ4XCJgKSBlIHF1ZXJ5IChgdG9rZW49eGApIGNhZW0gbmEgbWVzbWEgcmVncmEuXG5jb25zdCBTRUNSRVRfS0VZX1ZBTFVFX1JFID1cbiAgL1xcYigoPzphcGlbXy1dP2tleXxhcGlrZXl8YWNjZXNzW18tXT90b2tlbnxyZWZyZXNoW18tXT90b2tlbnxjbGllbnRbXy1dP3NlY3JldHxwYXNzd29yZHxzZW5oYXxzZWNyZXR8dG9rZW4pXCI/XFxzKls9Ol1cXHMqKShcIj9bXlxcc1wiJyw7Jl17Nix9XCI/KS9naTtcbmNvbnN0IEFVVEhfSEVBREVSX1JFID0gL1xcYkF1dGhvcml6YXRpb25cXHMqOlxccyooPyFCZWFyZXIpKFteXFxzXCInLDsmXXs2LH0pL2dpO1xuXG4vKiogTWFzY2FyYSBjcmVkZW5jaWFsIChiZWFyZXIsIGNoYXZlIGRlIHByb3ZlZG9yLCBKV1QgZSBgY2hhdmU9dmFsb3JgKSBudW1hIHN0cmluZy4gKi9cbmV4cG9ydCBmdW5jdGlvbiByZWRhY3RTZWdyZWRvcyh0ZXh0OiBzdHJpbmcpOiBzdHJpbmcge1xuICBpZiAodHlwZW9mIHRleHQgIT09IFwic3RyaW5nXCIgfHwgdGV4dC5sZW5ndGggPT09IDApIHJldHVybiB0ZXh0O1xuICByZXR1cm4gdGV4dFxuICAgIC5yZXBsYWNlKEJFQVJFUl9SRSwgXCJCZWFyZXIgKioqXCIpXG4gICAgLnJlcGxhY2UoUFJPVklERVJfS0VZX1JFLCBcIioqKlwiKVxuICAgIC5yZXBsYWNlKEpXVF9SRSwgXCIqKipcIilcbiAgICAucmVwbGFjZShBVVRIX0hFQURFUl9SRSwgXCJBdXRob3JpemF0aW9uOiAqKipcIilcbiAgICAucmVwbGFjZShTRUNSRVRfS0VZX1ZBTFVFX1JFLCAoX20sIHByZWZpeG86IHN0cmluZywgdmFsb3I6IHN0cmluZykgPT5cbiAgICAgIGAke3ByZWZpeG99JHt2YWxvci5zdGFydHNXaXRoKCdcIicpID8gJ1wiKioqXCInIDogXCIqKipcIn1gKTtcbn1cblxuLyoqIE1hc2NhcmEgQ1BGLCBDTlBKLCBjYXJ0w6NvIGUgY3JlZGVuY2lhaXMgbnVtYSBzdHJpbmcuIFRleHRvIHNlbSBlc3NlcyBkYWRvcyB2b2x0YSBpZ3VhbC4gKi9cbmV4cG9ydCBmdW5jdGlvbiByZWRhY3REb2N1bWVudG9zKHRleHQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIGlmICh0eXBlb2YgdGV4dCAhPT0gXCJzdHJpbmdcIiB8fCB0ZXh0Lmxlbmd0aCA9PT0gMCkgcmV0dXJuIHRleHQ7XG4gIHJldHVybiByZWRhY3RTZWdyZWRvcyhcbiAgICB0ZXh0XG4gICAgICAucmVwbGFjZShDQVJEX1JFLCBcIioqKiogKioqKiAqKioqICoqKipcIilcbiAgICAgIC5yZXBsYWNlKENOUEpfUkUsIChtKSA9PiBtYXNrTGFzdERpZ2l0cyhtLCA0KSlcbiAgICAgIC5yZXBsYWNlKENQRl9SRSwgKG0pID0+IG1hc2tMYXN0RGlnaXRzKG0sIDIpKSxcbiAgKTtcbn1cblxuLyoqIEFwbGljYSBgcmVkYWN0RG9jdW1lbnRvc2AgZW0gdG9kYSBzdHJpbmcgZGUgdW0gdmFsb3I7IG7Dum1lcm9zIGUgY2hhdmVzIGZpY2FtIGludGFjdG9zLiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHJlZGFjdERvY3VtZW50b3NWYWx1ZSh2YWx1ZTogdW5rbm93biwgc2Vlbj86IFdlYWtTZXQ8b2JqZWN0Pik6IHVua25vd24ge1xuICBpZiAodHlwZW9mIHZhbHVlID09PSBcInN0cmluZ1wiKSByZXR1cm4gcmVkYWN0RG9jdW1lbnRvcyh2YWx1ZSk7XG4gIGlmICh2YWx1ZSA9PT0gbnVsbCB8fCB0eXBlb2YgdmFsdWUgIT09IFwib2JqZWN0XCIpIHJldHVybiB2YWx1ZTtcbiAgaWYgKHZhbHVlIGluc3RhbmNlb2YgRGF0ZSkgcmV0dXJuIHZhbHVlO1xuXG4gIGNvbnN0IHZpc2l0ZWQgPSBzZWVuID8/IG5ldyBXZWFrU2V0PG9iamVjdD4oKTtcbiAgaWYgKHZpc2l0ZWQuaGFzKHZhbHVlKSkgcmV0dXJuIFwiW2NpY2xvXVwiO1xuICB2aXNpdGVkLmFkZCh2YWx1ZSk7XG5cbiAgaWYgKEFycmF5LmlzQXJyYXkodmFsdWUpKSByZXR1cm4gdmFsdWUubWFwKChpdGVtKSA9PiByZWRhY3REb2N1bWVudG9zVmFsdWUoaXRlbSwgdmlzaXRlZCkpO1xuICBjb25zdCBvdXQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+ID0ge307XG4gIGZvciAoY29uc3QgW2tleSwgdmFsXSBvZiBPYmplY3QuZW50cmllcyh2YWx1ZSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPikpIHtcbiAgICBvdXRba2V5XSA9IHJlZGFjdERvY3VtZW50b3NWYWx1ZSh2YWwsIHZpc2l0ZWQpO1xuICB9XG4gIHJldHVybiBvdXQ7XG59XG5cbi8qKlxuICogTC00MCDigJQgbyBxdWUgYSBJQSBFTlZJQSB0YW1iw6ltIHByZWNpc2EgZGUgbcOhc2NhcmEuXG4gKlxuICogUmVkaWdlIGNhZGEgYGNvbnRlbnRgIHRleHR1YWwsIHNlamEgc3RyaW5nIG91IHBhcnRlcyAoYHt0eXBlOid0ZXh0JywgdGV4dH1gKS5cbiAqIE5hZGEgw6kgcmVtb3ZpZG8gbmVtIHJlb3JkZW5hZG86IGEgbWVuc2FnZW0gdm9sdGEgY29tIG8gbWVzbW8gcGFwZWwgZSBvIG1lc21vXG4gKiBuw7ptZXJvIGRlIHBhcnRlcywgc8OzIGNvbSBvcyBkw61naXRvcyBkZSBkb2N1bWVudG8vY2FydMOjbyBjb2JlcnRvcy4gRW50cmFkYSBxdWVcbiAqIG7Do28gw6kgbGlzdGEgdm9sdGEgY29tbyB2ZWlvIChvIGNoYW1hZG9yIGrDoSB2YWxpZG91IGEgZm9ybWEpLlxuICovXG5leHBvcnQgZnVuY3Rpb24gcmVkYWN0QWlNZXNzYWdlczxUPihtZXNzYWdlczogVCk6IFQge1xuICBpZiAoIUFycmF5LmlzQXJyYXkobWVzc2FnZXMpKSByZXR1cm4gbWVzc2FnZXM7XG5cbiAgY29uc3QgcmVkYWN0Q29udGVudCA9IChjb250ZW50OiB1bmtub3duKTogdW5rbm93biA9PiB7XG4gICAgaWYgKHR5cGVvZiBjb250ZW50ID09PSBcInN0cmluZ1wiKSByZXR1cm4gcmVkYWN0RG9jdW1lbnRvcyhjb250ZW50KTtcbiAgICBpZiAoIUFycmF5LmlzQXJyYXkoY29udGVudCkpIHJldHVybiBjb250ZW50O1xuICAgIHJldHVybiBjb250ZW50Lm1hcCgocGFydCkgPT4ge1xuICAgICAgaWYgKCFwYXJ0IHx8IHR5cGVvZiBwYXJ0ICE9PSBcIm9iamVjdFwiKSByZXR1cm4gcGFydDtcbiAgICAgIGNvbnN0IHsgdGV4dCB9ID0gcGFydCBhcyB7IHRleHQ/OiB1bmtub3duIH07XG4gICAgICBpZiAodHlwZW9mIHRleHQgIT09IFwic3RyaW5nXCIpIHJldHVybiBwYXJ0O1xuICAgICAgcmV0dXJuIHsgLi4uKHBhcnQgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pLCB0ZXh0OiByZWRhY3REb2N1bWVudG9zKHRleHQpIH07XG4gICAgfSk7XG4gIH07XG5cbiAgcmV0dXJuIG1lc3NhZ2VzLm1hcCgobWVzc2FnZSkgPT4ge1xuICAgIGlmICghbWVzc2FnZSB8fCB0eXBlb2YgbWVzc2FnZSAhPT0gXCJvYmplY3RcIikgcmV0dXJuIG1lc3NhZ2U7XG4gICAgY29uc3QgcmVjID0gbWVzc2FnZSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgICBpZiAoIShcImNvbnRlbnRcIiBpbiByZWMpKSByZXR1cm4gbWVzc2FnZTtcbiAgICByZXR1cm4geyAuLi5yZWMsIGNvbnRlbnQ6IHJlZGFjdENvbnRlbnQocmVjLmNvbnRlbnQpIH07XG4gIH0pIGFzIFQ7XG59XG4iXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUEsK0RBQStEO0FBQy9ELHdEQUF3RDtBQUN4RCxnRkFBZ0Y7QUFDaEYsNkNBQTZDO0FBRTdDLE1BQU0sU0FBUztBQUNmLE1BQU0sVUFBVTtBQUNoQixNQUFNLFVBQVU7QUFFaEIsU0FBUyxlQUFlLENBQVMsRUFBRSxRQUFnQjtFQUNqRCxNQUFNLFlBQVksS0FBSyxHQUFHLENBQUMsR0FBRyxDQUFDLEVBQUUsS0FBSyxDQUFDLFVBQVUsRUFBRSxFQUFFLE1BQU0sR0FBRztFQUM5RCxJQUFJLFdBQVc7RUFDZixPQUFPLEVBQUUsT0FBTyxDQUFDLE9BQU8sQ0FBQyxJQUFPLGFBQWEsWUFBWSxNQUFNO0FBQ2pFO0FBRUEsOEVBQThFO0FBQzlFLDRFQUE0RTtBQUM1RSxpRkFBaUY7QUFDakYsOEVBQThFO0FBQzlFLHFFQUFxRTtBQUNyRSxNQUFNLFlBQVk7QUFDbEIsTUFBTSxrQkFBa0I7QUFDeEIsTUFBTSxTQUFTO0FBQ2YsZ0VBQWdFO0FBQ2hFLE1BQU0sc0JBQ0o7QUFDRixNQUFNLGlCQUFpQjtBQUV2QixxRkFBcUYsR0FDckYsT0FBTyxTQUFTLGVBQWUsSUFBWTtFQUN6QyxJQUFJLE9BQU8sU0FBUyxZQUFZLEtBQUssTUFBTSxLQUFLLEdBQUcsT0FBTztFQUMxRCxPQUFPLEtBQ0osT0FBTyxDQUFDLFdBQVcsY0FDbkIsT0FBTyxDQUFDLGlCQUFpQixPQUN6QixPQUFPLENBQUMsUUFBUSxPQUNoQixPQUFPLENBQUMsZ0JBQWdCLHNCQUN4QixPQUFPLENBQUMscUJBQXFCLENBQUMsSUFBSSxTQUFpQixRQUNsRCxHQUFHLFVBQVUsTUFBTSxVQUFVLENBQUMsT0FBTyxVQUFVLE9BQU87QUFDNUQ7QUFFQSw0RkFBNEYsR0FDNUYsT0FBTyxTQUFTLGlCQUFpQixJQUFZO0VBQzNDLElBQUksT0FBTyxTQUFTLFlBQVksS0FBSyxNQUFNLEtBQUssR0FBRyxPQUFPO0VBQzFELE9BQU8sZUFDTCxLQUNHLE9BQU8sQ0FBQyxTQUFTLHVCQUNqQixPQUFPLENBQUMsU0FBUyxDQUFDLElBQU0sZUFBZSxHQUFHLElBQzFDLE9BQU8sQ0FBQyxRQUFRLENBQUMsSUFBTSxlQUFlLEdBQUc7QUFFaEQ7QUFFQSwyRkFBMkYsR0FDM0YsT0FBTyxTQUFTLHNCQUFzQixLQUFjLEVBQUUsSUFBc0I7RUFDMUUsSUFBSSxPQUFPLFVBQVUsVUFBVSxPQUFPLGlCQUFpQjtFQUN2RCxJQUFJLFVBQVUsUUFBUSxPQUFPLFVBQVUsVUFBVSxPQUFPO0VBQ3hELElBQUksaUJBQWlCLE1BQU0sT0FBTztFQUVsQyxNQUFNLFVBQVUsUUFBUSxJQUFJO0VBQzVCLElBQUksUUFBUSxHQUFHLENBQUMsUUFBUSxPQUFPO0VBQy9CLFFBQVEsR0FBRyxDQUFDO0VBRVosSUFBSSxNQUFNLE9BQU8sQ0FBQyxRQUFRLE9BQU8sTUFBTSxHQUFHLENBQUMsQ0FBQyxPQUFTLHNCQUFzQixNQUFNO0VBQ2pGLE1BQU0sTUFBK0IsQ0FBQztFQUN0QyxLQUFLLE1BQU0sQ0FBQyxLQUFLLElBQUksSUFBSSxPQUFPLE9BQU8sQ0FBQyxPQUFtQztJQUN6RSxHQUFHLENBQUMsSUFBSSxHQUFHLHNCQUFzQixLQUFLO0VBQ3hDO0VBQ0EsT0FBTztBQUNUO0FBRUE7Ozs7Ozs7Q0FPQyxHQUNELE9BQU8sU0FBUyxpQkFBb0IsUUFBVztFQUM3QyxJQUFJLENBQUMsTUFBTSxPQUFPLENBQUMsV0FBVyxPQUFPO0VBRXJDLE1BQU0sZ0JBQWdCLENBQUM7SUFDckIsSUFBSSxPQUFPLFlBQVksVUFBVSxPQUFPLGlCQUFpQjtJQUN6RCxJQUFJLENBQUMsTUFBTSxPQUFPLENBQUMsVUFBVSxPQUFPO0lBQ3BDLE9BQU8sUUFBUSxHQUFHLENBQUMsQ0FBQztNQUNsQixJQUFJLENBQUMsUUFBUSxPQUFPLFNBQVMsVUFBVSxPQUFPO01BQzlDLE1BQU0sRUFBRSxJQUFJLEVBQUUsR0FBRztNQUNqQixJQUFJLE9BQU8sU0FBUyxVQUFVLE9BQU87TUFDckMsT0FBTztRQUFFLEdBQUksSUFBSTtRQUE4QixNQUFNLGlCQUFpQjtNQUFNO0lBQzlFO0VBQ0Y7RUFFQSxPQUFPLFNBQVMsR0FBRyxDQUFDLENBQUM7SUFDbkIsSUFBSSxDQUFDLFdBQVcsT0FBTyxZQUFZLFVBQVUsT0FBTztJQUNwRCxNQUFNLE1BQU07SUFDWixJQUFJLENBQUMsQ0FBQyxhQUFhLEdBQUcsR0FBRyxPQUFPO0lBQ2hDLE9BQU87TUFBRSxHQUFHLEdBQUc7TUFBRSxTQUFTLGNBQWMsSUFBSSxPQUFPO0lBQUU7RUFDdkQ7QUFDRiJ9
// denoCacheMetadata=10824290567159783393,11811033481618259323