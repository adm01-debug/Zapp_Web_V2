// contactsBaseSeries.ts — rótulos e leituras das séries de `contacts_stats_series`.
//
// Fica fora do .tsx porque o lint (react-refresh/only-export-components) só admite
// componente exportado em arquivo de componente.

/**
 * Rótulo de um dos 7 blocos de `series_novos_daily_30`. A RPC monta cada bloco por
 * IDADE do contato: i < 6 cobre `[26 - 4i, 30 - 4i)` dias e o último (i = 6) cobre
 * `[0, 6)` dias — ou seja, o índice 0 é o bloco mais ANTIGO.
 */
export function rotuloBloco30d(i: number): string {
  if (i === 6) return 'últimos 6 dias';
  const fim = 30 - i * 4;
  const inicio = 26 - i * 4;
  return `${fim}–${inicio} dias atrás`;
}

/** Rótulo de uma das 12 semanas acumuladas: o índice 11 é a semana atual. */
export function rotuloSemana12(i: number): string {
  const semanasAtras = 11 - i;
  if (semanasAtras === 0) return 'esta semana';
  if (semanasAtras === 1) return '1 semana atrás';
  return `${semanasAtras} semanas atrás`;
}

/**
 * Total de contatos na base hoje: o ÚLTIMO valor do acumulado de 12 semanas. Série vazia
 * devolve `null` — sem série não existe total, e inventar 0 seria dizer que a base está
 * vazia.
 */
export function totalNaBase(totalAcumulado12s: number[]): number | null {
  return totalAcumulado12s.length > 0 ? totalAcumulado12s[totalAcumulado12s.length - 1] : null;
}

/**
 * Quanto a base cresceu nas 12 semanas lidas (último menos primeiro do acumulado).
 * `null` quando a série não tem os dois extremos.
 */
export function crescimento12s(totalAcumulado12s: number[]): number | null {
  if (totalAcumulado12s.length < 2) return null;
  return totalAcumulado12s[totalAcumulado12s.length - 1] - totalAcumulado12s[0];
}

/** Soma dos novos nos últimos 30 dias (os 7 blocos). */
export function novos30d(novosPorBloco30d: number[]): number {
  return novosPorBloco30d.reduce((soma, n) => soma + n, 0);
}
