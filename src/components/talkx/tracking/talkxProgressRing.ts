// X158 — matemática do anel "Progresso da Campanha" (tela 13).
//
// Separado do componente para o ESLint de fast refresh (arquivo de componente
// só exporta componente) e para testar a geometria sem render.
export interface TalkXProgressRingProps {
  /** Audiência total da campanha (talkx_campaigns.total_recipients). */
  audience: number | null;
  /** Processados = enviadas + falhas + a confirmar (mesma conta da tela 12). */
  processed: number;
  /** Falhas dentro dos processados. */
  failed: number;
}

/** Raio e espessura do traço, em unidades do viewBox (120x120). */
export const RAIO = 46;
export const CIRCUNFERENCIA = 2 * Math.PI * RAIO;

export interface Fatura {
  chave: 'concluidos' | 'falhas' | 'restantes';
  rotulo: string;
  cor: string;
  valor: number;
}

export interface Arco extends Fatura {
  comprimento: number;
  dashOffset: number;
  percentual: number;
}

/**
 * Fatias do anel: Concluídos = processados que não falharam; Restantes = o que a
 * campanha ainda não tocou. Com audiência ausente ou zero não há anel (A9).
 */
export function talkxFaturasDoAnel(processed: number, failed: number, audience: number | null): Fatura[] {
  const total = audience ?? 0;
  const falhas = Math.max(0, Math.min(failed, processed));
  const concluidos = Math.max(0, processed - falhas);
  const restantes = Math.max(0, total - processed);
  return [
    { chave: 'concluidos', rotulo: 'Concluídos', cor: 'hsl(var(--success))', valor: concluidos },
    { chave: 'falhas', rotulo: 'Falhas', cor: 'hsl(var(--destructive))', valor: falhas },
    { chave: 'restantes', rotulo: 'Restantes', cor: 'hsl(var(--muted-foreground))', valor: restantes },
  ];
}

/** Percentual inteiro da audiência já processada (0–100). */
export function talkxPercentualDaAudiencia(processed: number, audience: number | null): number {
  if (!audience || audience <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((processed / audience) * 100)));
}

/** Comprimento do arco e deslocamento acumulado de cada fatia. */
export function talkxArcosDoAnel(faturas: Fatura[], audience: number | null): Arco[] {
  const total = audience ?? 0;
  if (total <= 0) return [];
  const comprimentoDe = (fatia: Fatura) => Math.min(1, fatia.valor / total) * CIRCUNFERENCIA;
  return faturas.map((fatia, indice) => {
    const anterior = faturas.slice(0, indice).reduce((soma, f) => soma + comprimentoDe(f), 0);
    const comprimento = comprimentoDe(fatia);
    return {
      ...fatia,
      comprimento,
      dashOffset: -anterior,
      percentual: Math.round((Math.min(1, fatia.valor / total)) * 100),
    };
  });
}
