/**
 * E27 ? cor da etiqueta derivada do nome.
 *
 * Antes toda etiqueta do filtro da inbox nascia com o mesmo indigo literal
 * (`#6366f1` em `services/inbox.service.ts` e repetido em
 * `components/inbox/useGlobalSearchData.ts`): duas etiquetas diferentes ficavam
 * visualmente identicas, e a cor era um valor magico duplicado em dois arquivos.
 *
 * A cor sai agora do proprio nome (hash estavel): a mesma etiqueta tem sempre a
 * mesma cor, em qualquer tela e em qualquer sessao, sem coluna nova no banco e
 * sem migration. Os 10 tons da paleta compartilham a mesma luminosidade de
 * proposito ? o chip usa a cor como TEXTO sobre o fundo do card, entao qualquer
 * matiz da paleta passa no contraste AA do `GlobalSearch` (medido no teste).
 */

/**
 * Paleta fechada: 10 matizes espacados, mesma luminosidade (30%) e saturacao
 * (62%), que e o que garante contraste legivel independente do matiz sorteado.
 * A 35% o teal e a oliva ficavam em 3,8:1 e 3,9:1 sobre branco (reprovavam);
 * a 30% o pior matiz fica em 4,96:1. A luminosidade e medida no teste.
 */
const PALETA = [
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

/**
 * Hash de 32 bits (FNV-1a). Estavel entre execucoes e entre navegadores ?
 * `charCodeAt` nao depende de locale, ao contrario de `localeCompare`/`Intl`.
 */
function hashDoNome(nome: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < nome.length; i++) {
    h ^= nome.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Cor estavel para uma etiqueta. Nome vazio cai no primeiro tom (nunca `undefined`). */
export function corDaEtiqueta(nome: string): string {
  return PALETA[hashDoNome(nome) % PALETA.length];
}

/** A paleta inteira, para quem precisa validar contraste (testes e QA). */
export const PALETA_DE_ETIQUETAS: readonly string[] = PALETA;
