/**
 * IA-080 — trilha gerar → usar → enviar de uma sugestão de IA.
 *
 * Quando uma sugestão de IA é inserida no compositor, a origem fica guardada por
 * contato. No envio, o compositor consome (`takeAiDraftOrigin`) a origem ANTES de
 * liberar o campo para a próxima digitação e, só depois do aceite do pipeline de
 * envio, registra quanto o texto enviado difere da sugestão (copilot_feedback,
 * feedback_type='edit_distance'). Falha no envio devolve a origem
 * (`restoreAiDraftOrigin`) para o retry ainda contar.
 *
 * Só fontes de IA marcam: ditado por voz, templates, respostas rápidas e base de
 * conhecimento não marcam. Quando um desses SUBSTITUI o rascunho inteiro, o
 * compositor chama `discardAiDraftOriginUnlessText` para a marca antiga não ser
 * comparada com um texto que não veio da IA.
 */

export type AiDraftSource = 'sugestao_ia' | 'ferramenta_ia' | 'radar' | 'aba_ia';

export interface AiDraftOrigin {
  text: string;
  source: AiDraftSource;
  insertedAt: number;
}

const origens = new Map<string, AiDraftOrigin>();

/** Registra que o rascunho do contato acabou de receber um texto gerado por IA. */
export function markAiDraftOrigin(contactId: string | null | undefined, text: string, source: AiDraftSource): void {
  if (!contactId || !text.trim()) return;
  origens.set(contactId, { text, source, insertedAt: Date.now() });
}

/** Lê e remove a origem do contato (consumida por um envio). */
export function takeAiDraftOrigin(contactId: string | null | undefined): AiDraftOrigin | null {
  if (!contactId) return null;
  const origem = origens.get(contactId) ?? null;
  origens.delete(contactId);
  return origem;
}

/** Devolve a origem após falha no envio — sem sobrescrever uma origem mais nova. */
export function restoreAiDraftOrigin(contactId: string | null | undefined, origin: AiDraftOrigin): void {
  if (!contactId || origens.has(contactId)) return;
  origens.set(contactId, origin);
}

/** Descarta a origem (campo esvaziado, sussurro, edição ou troca de conversa). */
export function clearAiDraftOrigin(contactId: string | null | undefined): void {
  if (!contactId) return;
  origens.delete(contactId);
}

/**
 * Rascunho substituído por inteiro (template, resposta rápida, base de
 * conhecimento): descarta a marca, salvo se o texto novo É a própria sugestão
 * marcada (a aba IA marca antes de entregar o texto pelo mesmo caminho).
 */
export function discardAiDraftOriginUnlessText(contactId: string | null | undefined, text: string): void {
  if (!contactId) return;
  const origem = origens.get(contactId);
  if (origem && origem.text !== text) origens.delete(contactId);
}

/** Só para testes: zera o estado do módulo entre casos. */
export function __resetAiDraftOriginsForTests(): void {
  origens.clear();
}
