/**
 * Cor determinística de etiqueta a partir do nome.
 *
 * Etiqueta de contato é texto livre (`contacts.tags`): não existe cor
 * cadastrada no banco. Derivar do nome faz a mesma etiqueta aparecer sempre com
 * a mesma cor em qualquer tela, sem coluna nova e sem consulta extra.
 */

const TAG_PALETTE = [
  '#6366f1', // indigo — cor histórica do filtro da inbox
  '#0891b2', // cyan
  '#059669', // emerald
  '#d97706', // amber
  '#dc2626', // red
  '#7c3aed', // violet
  '#db2777', // pink
  '#0d9488', // teal
  '#2563eb', // blue
  '#65a30d', // lime
] as const;

function hashTag(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getTagColor(name: string): string {
  if (!name) return TAG_PALETTE[0];
  return TAG_PALETTE[hashTag(name) % TAG_PALETTE.length];
}
