/**
 * IA-102 — política única para a fila sugerida pela IA (ai-auto-tag).
 *
 * A sugestão do modelo é texto (e prompt-injetável pelas mensagens do cliente);
 * antes de gravar `contacts.queue_id` com service_role ela precisa passar por
 * TODAS as regras abaixo, na ordem, inclusive para admin/supervisor:
 *
 * 1. existir e ser UUID;
 * 2. estar na lista de filas ATIVAS e NÃO PAUSADAS oferecida ao prompt
 *    (pega a fila inativa, a pausada e a inventada);
 * 3. o chamador poder rotear para ela (admin/supervisor ou membro ativo);
 * 4. a consulta de vínculo da conexão não ter falhado (fail-closed);
 * 5. se a conexão do contato tem filas vinculadas, a fila estar entre elas
 *    (conexão sem vínculo = sem restrição, mesma regra de
 *    20260930200000_enforce_enqueue_connection_scope.sql).
 *
 * Função pura: quem chama busca os dados e só grava quando `apply` é true.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type QueueDecisionReason =
  | "ok"
  | "no_suggestion"
  | "invalid_uuid"
  | "not_in_allowed_list"
  | "no_permission"
  | "connection_lookup_failed"
  | "connection_not_linked";

export interface QueueDecision {
  apply: boolean;
  reason: QueueDecisionReason;
}

export interface QueueSuggestionInput {
  /** Valor cru devolvido pelo modelo (`suggested_queue_id`). */
  suggestedQueueId: unknown;
  /** Filas ativas e não pausadas enviadas ao prompt. */
  allowedQueueIds: ReadonlySet<string>;
  /** Filas vinculadas à conexão do contato; `null` = conexão sem vínculo/sem conexão. */
  linkedQueueIdsForConnection: readonly string[] | null;
  /** Admin/supervisor ou membro ativo da fila sugerida. */
  canRoute: boolean;
  /** A leitura do vínculo da conexão falhou. */
  linkLookupFailed?: boolean;
}

export function isQueueUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function evaluateQueueSuggestion(input: QueueSuggestionInput): QueueDecision {
  const { suggestedQueueId } = input;
  if (typeof suggestedQueueId !== "string" || suggestedQueueId.trim() === "") {
    return { apply: false, reason: "no_suggestion" };
  }
  if (!isQueueUuid(suggestedQueueId)) return { apply: false, reason: "invalid_uuid" };
  if (!input.allowedQueueIds.has(suggestedQueueId)) {
    return { apply: false, reason: "not_in_allowed_list" };
  }
  if (!input.canRoute) return { apply: false, reason: "no_permission" };
  if (input.linkLookupFailed) return { apply: false, reason: "connection_lookup_failed" };
  const linked = input.linkedQueueIdsForConnection;
  if (linked && linked.length > 0 && !linked.includes(suggestedQueueId)) {
    return { apply: false, reason: "connection_not_linked" };
  }
  return { apply: true, reason: "ok" };
}
