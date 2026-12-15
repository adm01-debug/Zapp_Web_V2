/**
 * Broadcast de grupos que chega junto do link externo (`?view=groups&grupos=`).
 *
 * A tela de grupos é carregada sob demanda: o pedido do link fica guardado aqui
 * até ela montar e consumir uma vez. Guardar módulo (e não state global) mantém
 * a sele??o de destinatários independente de qualquer provider.
 */

/** De onde o link veio: sem isto a origem se perdia e o atendente nao sabia quem pediu o envio. */
export interface MetaLinkExterno {
  origem: string | null;
  ref: string | null;
}

export interface BroadcastPendente {
  grupos: string[];
  texto: string | null;
  meta: MetaLinkExterno | null;
}

let pendente: BroadcastPendente | null = null;

/** Guarda os grupos (ids de `whatsapp_groups`), o texto e a origem do link. */
export function guardarBroadcastPendente(
  grupos: string[],
  texto: string | null | undefined,
  meta?: MetaLinkExterno | null,
): void {
  if (grupos.length === 0) return;
  pendente = { grupos: [...grupos], texto: String(texto ?? '').trim() || null, meta: meta ?? null };
}

/** Pedido pendente (consumido: devolve uma vez só), ou `null`. */
export function consumirBroadcastPendente(): BroadcastPendente | null {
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
export function lerBroadcastPendente(): BroadcastPendente | null {
  return pendente ? { grupos: [...pendente.grupos], texto: pendente.texto, meta: pendente.meta } : null;
}

/** Só para teste: zera o módulo entre casos. */
export function limparBroadcastPendente(): void {
  pendente = null;
}
