/**
 * IA-094 — chave idempotente da tarefa criada a partir de uma promessa salva na
 * memória da conversa.
 *
 * A chave é DETERMINÍSTICA: o mesmo contato + o mesmo texto de promessa geram
 * sempre o mesmo `client_task_id` (UUID v5 sobre SHA-1). Assim o índice único
 * parcial `(created_by, client_task_id)` de `conversation_tasks` (IA-047) barra
 * a segunda tarefa da mesma promessa em outra sessão, outra aba ou outro clique.
 *
 * O texto é normalizado (espaços nas pontas, espaços repetidos e caixa) para
 * " Enviar  Proposta " e "enviar proposta" serem a mesma promessa.
 *
 * Sem `crypto.subtle` (contexto inseguro, http fora de localhost) devolve
 * `null`: quem cria cai no uuid aleatório de `generateClientTaskId` — a tarefa
 * é criada, só perde a deduplicação entre sessões.
 */
export function normalizarPromessa(texto: string): string {
  return texto.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function promiseTaskKey(contactId: string, texto: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof TextEncoder === 'undefined') return null;
  try {
    const dados = new TextEncoder().encode(`${contactId}\u0000${normalizarPromessa(texto)}`);
    const b = new Uint8Array(await subtle.digest('SHA-1', dados)).slice(0, 16);
    b[6] = (b[6] & 0x0f) | 0x50; // versão 5
    b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
    const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch {
    return null;
  }
}
