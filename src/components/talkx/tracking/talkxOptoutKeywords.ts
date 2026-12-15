import type { TalkXOptoutKeyword } from '@/hooks/integrations/useTalkXOptoutKeywords';

/**
 * Diagnóstico da lista de palavras de saída, para o card nunca ter de decidir isso no JSX.
 *
 * As duas situações que o dono precisa ver, e que a contagem do checklist esconde:
 *  - `nenhumaAtiva`: existe lista, mas nada está ativo (ou a lista está vazia) — ninguém
 *    consegue sair por mensagem. Lista vazia NÃO é "nada a mostrar", é esse diagnóstico.
 *  - `todasExatas`: toda palavra ativa exige a mensagem EXATA. É o estado atual de produção
 *    (10 palavras, todas `exact`): quem escreve "quero parar" ou "não quero mais" não sai,
 *    porque a RPC só casa a mensagem inteira. `contains` é o modo que casa a palavra
 *    isolada dentro da frase.
 */
export interface ResumoPalavrasSaida {
  total: number;
  ativas: number;
  exatasAtivas: number;
  contemAtivas: number;
  nenhumaAtiva: boolean;
  todasExatas: boolean;
}

export function resumirPalavrasSaida(palavras: TalkXOptoutKeyword[]): ResumoPalavrasSaida {
  const ativas = palavras.filter((p) => p.active);
  const exatasAtivas = ativas.filter((p) => p.matchMode === 'exact').length;
  return {
    total: palavras.length,
    ativas: ativas.length,
    exatasAtivas,
    contemAtivas: ativas.length - exatasAtivas,
    nenhumaAtiva: ativas.length === 0,
    todasExatas: ativas.length > 0 && exatasAtivas === ativas.length,
  };
}

/** Rótulo do modo de comparação, do jeito que o banco realmente compara. */
export const ROTULO_MODO: Record<TalkXOptoutKeyword['matchMode'], string> = {
  exact: 'Mensagem exata',
  contains: 'Palavra na frase',
};
