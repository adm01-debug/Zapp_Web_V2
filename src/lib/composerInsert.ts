/**
 * Ponte `composerInsert` — leva um trecho (artigo da base de conhecimento) ao
 * rascunho do compositor da conversa aberta, sem enviar nada.
 *
 * A Base de Conhecimento vive no painel do contato (fora da aba do chat); o
 * `ChatPanel` escuta esta ponte enquanto está montado e substitui o rascunho
 * pelo texto guardado para AQUELE contato (mesmo padrão de `rascunhoExterno`).
 * Quando não há compositor montado para o contato, o pedido fica esperando e
 * `consumirInsercaoComposer` o devolve ao ChatPanel que montar em seguida —
 * o retorno `true` só ocorre quando há para quem entregar agora ou na montagem.
 */
const VALIDADE_MS = 5 * 60 * 1000;

let pendente: { contactId: string; texto: string; criadoEm: number } | null = null;
const ouvintes = new Set<() => void>();

/** Pede para o compositor do contato receber o texto (não envia). */
export function pedirInsercaoNoComposer(contactId: string | null | undefined, texto: string | null | undefined): boolean {
  const limpo = String(texto ?? '').trim();
  if (!contactId || !limpo) return false;
  pendente = { contactId, texto: limpo, criadoEm: Date.now() };
  ouvintes.forEach((ouvinte) => ouvinte());
  return true;
}

/** O ChatPanel avisa que o texto pendente foi (ou será) aplicado. */
export function consumirInsercaoComposer(contactId: string | null | undefined): string | null {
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

/** Escuta pedidos de inserção; devolve a função que cancela a escuta. */
export function assinarInsercaoComposer(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

/** Só para teste: zera o módulo entre casos. */
export function limparInsercaoComposer(): void {
  pendente = null;
  ouvintes.clear();
}
