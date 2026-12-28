/**
 * Paleta consolidada a partir do E27 (branch de resgate): 10 matizes com a
 * mesma luminosidade (30%) e saturacao (62%), o que garante contraste AA de
 * texto em qualquer matiz. A paleta hex anterior reprovava (pior caso 3.09:1).
 *
 * Cor determinística de etiqueta a partir do nome.
 *
 * Etiqueta de contato é texto livre (`contacts.tags`): não existe cor
 * cadastrada no banco. Derivar do nome faz a mesma etiqueta aparecer sempre com
 * a mesma cor em qualquer tela, sem coluna nova e sem consulta extra.
 */

export const TAG_PALETA = [
  'hsl(244 62% 30%)', // indigo
  'hsl(199 62% 30%)', // azul
  'hsl(174 62% 30%)', // teal
  'hsl(142 62% 30%)', // verde
  'hsl(88 62% 30%)', // oliva
  'hsl(28 62% 30%)', // laranja queimado
  'hsl(354 62% 30%)', // vermelho
  'hsl(322 62% 30%)', // magenta
  'hsl(272 62% 30%)', // violeta
  'hsl(210 62% 30%)', // azul-aco
] as const;

function hashTag(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getTagColor(name: string): string {
  if (!name) return TAG_PALETA[0];
  return TAG_PALETA[hashTag(name) % TAG_PALETA.length];
}
