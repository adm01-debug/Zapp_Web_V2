import path from 'node:path';

/**
 * Caminho de um CSS de tokens do HOSPEDEIRO (o módulo usa as classes e variáveis
 * do design system de quem o hospeda: `--layout-gutter`, `chip-btn`, ...).
 *
 * No repositório-fonte vem de `PROMO_TAREFAS_CSS_DIR` (`host-teste/styles`, cópia
 * do CSS do Zapp). Num sistema com a cópia vendor, o padrão é `<raiz>/src/styles`,
 * onde o Zapp guarda os dele — o teste lê o CSS REAL do sistema, como antes.
 */
export function cssDoHospedeiro(nome: string): string {
  const pasta = process.env.PROMO_TAREFAS_CSS_DIR ?? path.resolve(process.cwd(), 'src/styles');
  return path.resolve(pasta, nome);
}
