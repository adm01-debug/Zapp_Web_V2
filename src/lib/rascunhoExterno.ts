/**
 * Rascunho que chega junto do link externo (`?telefone=&texto=`).
 *
 * O link abre a conversa por evento, não por rota: o texto precisa esperar a
 * inbox selecionar o contato. Guardar por contato evita que um link para o
 * contato A apareça no compositor do contato B quando o atendente clica rápido
 * em duas conversas.
 */

/** Rascunho antigo não vale mais: o atendente já seguiu para outro assunto. */
const VALIDADE_MS = 10 * 60 * 1000;

let pendente: { contactId: string; texto: string; criadoEm: number } | null = null;

/** Guarda o texto para o próximo `abrir conversa` daquele contato. */
export function guardarRascunhoExterno(contactId: string | null | undefined, texto: string | null | undefined): void {
  const limpo = String(texto ?? '').trim();
  if (!contactId || !limpo) return;
  pendente = { contactId, texto: limpo, criadoEm: Date.now() };
}

/**
 * Texto pendente do contato (consumido: devolve uma vez só), ou `null` quando
 * não há nada para ele ou o rascunho já expirou.
 */
export function consumirRascunhoExterno(contactId: string | null | undefined): string | null {
  if (!pendente) return null;
  if (Date.now() - pendente.criadoEm > VALIDADE_MS) {
    pendente = null;
    return null;
  }
  if (!contactId || pendente.contactId !== contactId) return null;
  const texto = pendente.texto;
  pendente = null;
  return texto;
}

/** Só para teste: zera o módulo entre casos. */
export function limparRascunhoExterno(): void {
  pendente = null;
}
