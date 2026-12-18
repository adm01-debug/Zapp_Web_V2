/**
 * IA-057 — agregação da saúde de IA por provedor, fora do arquivo de componente.
 *
 * A função e o tipo nasceram dentro de `AIProviderHealthPanel.tsx`, mas exportar
 * algo que não é componente de um arquivo de componente quebra o fast refresh
 * (`react-refresh/only-export-components`) — e a divida nova reprovava o lint
 * ratchet. Aqui é lógica pura: sem React, testável direto.
 */

/** Linha da amostra de uso de IA que a agregação consome. */
export interface UsageLogAgregavel {
  status: string;
  duration_ms: number | null;
  metadata: Record<string, unknown> | null;
}

/** IA-057 — linha da visão por provedor. */
export interface DesempenhoPorProvedor {
  provedor: string;
  chamadas: number;
  sucessos: number;
  falhas: number;
  fallbacks: number;
  /** Sucessos / (sucessos + falhas). Fallback conta como atendimento, não como desfecho próprio. */
  disponibilidade: number;
  p50: number | null;
  semMedicao: number;
}

/**
 * Percentil por interpolacao linear sobre os valores ORDENADOS e MEDIDOS.
 * Nao existe percentil de lista vazia — devolve null, nao zero: zero afirmaria
 * "mediu e deu zero", que e outra coisa.
 */
export function percentil(valores: number[], p: number): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  if (ordenados.length === 1) return ordenados[0];
  const posicao = (ordenados.length - 1) * p;
  const base = Math.floor(posicao);
  const resto = posicao - base;
  const proximo = ordenados[base + 1];
  return proximo === undefined
    ? ordenados[base]
    : Math.round(ordenados[base] + resto * (proximo - ordenados[base]));
}

/**
 * IA-057 — a saúde global escondia qual provedor puxa o número para baixo.
 * Agrupa por `metadata.provider_type` (mesma chave da lista de chamadas).
 */
export function agregarPorProvedor<T extends UsageLogAgregavel>(logs: T[]): DesempenhoPorProvedor[] {
  const grupos = new Map<string, T[]>();
  for (const log of logs) {
    const chave = (log.metadata?.provider_type as string) || 'lovable_ai';
    const atual = grupos.get(chave);
    if (atual) atual.push(log);
    else grupos.set(chave, [log]);
  }

  return Array.from(grupos.entries())
    .map(([provedor, itens]) => {
      const sucessos = itens.filter(l => l.status === 'success').length;
      const falhas = itens.filter(l => l.status === 'error').length;
      const fallbacks = itens.filter(l => l.status === 'fallback').length;
      const duracoes = itens
        .map(l => l.duration_ms)
        .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));
      const comDesfecho = sucessos + falhas;
      return {
        provedor,
        chamadas: itens.length,
        sucessos,
        falhas,
        fallbacks,
        disponibilidade: comDesfecho > 0 ? Math.round((sucessos / comDesfecho) * 100) : 0,
        p50: percentil(duracoes, 0.5),
        semMedicao: itens.length - duracoes.length,
      };
    })
    .sort((a, b) => b.chamadas - a.chamadas);
}
