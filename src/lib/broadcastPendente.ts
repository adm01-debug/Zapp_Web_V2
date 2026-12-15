/**
 * Broadcast de grupos que chega junto do link externo (`?view=groups&grupos=`).
 *
 * A tela de grupos é carregada sob demanda: o pedido do link fica guardado aqui
 * até ela montar e consumir uma vez. Guardar módulo (e não state global) mantém
 * a seleção de destinatários independente de qualquer provider.
 */

let pendente: { grupos: string[]; texto: string | null } | null = null;

/** Guarda os grupos (ids de `whatsapp_groups`) e o texto do broadcast. */
export function guardarBroadcastPendente(grupos: string[], texto: string | null | undefined): void {
  if (grupos.length === 0) return;
  pendente = { grupos: [...grupos], texto: String(texto ?? '').trim() || null };
}

/** Pedido pendente (consumido: devolve uma vez só), ou `null`. */
export function consumirBroadcastPendente(): { grupos: string[]; texto: string | null } | null {
  const atual = pendente;
  pendente = null;
  return atual;
}

/**
 * Pedido pendente sem consumir.
 *
 * Quem lê no estado inicial do componente precisa disto: o React invoca o
 * inicializador mais de uma vez em desenvolvimento, e um consumo destrutivo
 * entregaria o pedido na primeira invocação e `null` na segunda.
 */
export function lerBroadcastPendente(): { grupos: string[]; texto: string | null } | null {
  return pendente ? { grupos: [...pendente.grupos], texto: pendente.texto } : null;
}

/** Só para teste: zera o módulo entre casos. */
export function limparBroadcastPendente(): void {
  pendente = null;
}
