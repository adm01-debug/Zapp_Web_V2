/**
 * EVO-2 — "Pressão de contato unificada" (especificação §12).
 *
 * Antes de um disparo o operador precisa saber se aquelas empresas JÁ foram
 * acionadas — por um Multiplix anterior ou por uma campanha. A regra separa
 * finalidade: marketing (campanha) repetido numa semana é pressão; aviso
 * operacional no mesmo dia é rotina. Quem decide é o servidor (RPC
 * `multiplix_pressao_de_contato`), que agrega as duas origens numa regra só.
 *
 * Conversa em atendimento NÃO conta como acionamento: o cliente que escreveu
 * para a empresa não foi acionado por ela. Ela entra como contexto.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const MULTIPLIX_PRESSAO_KEY = ['multiplix-pressao'] as const;

/** Janela padrão do alerta (a mesma do documento do Multiplix). */
export const PRESSAO_DIAS = 30;

/** Acima disso o operador é avisado de que a empresa já foi acionada várias vezes. */
export const PRESSAO_LIMITE_REPETICAO = 3;

export interface MultiplixPressaoRow {
  company_id: string;
  empresa: string | null;
  acionamentos: number;
  ultimo_acionamento: string | null;
  origens: string[];
  canal_marketing: number;
  canal_operacional: number;
  em_conversa: boolean;
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() ? valor : null;
}

function normalizar(raw: unknown): MultiplixPressaoRow {
  const row = (raw ?? {}) as Record<string, unknown>;
  return {
    company_id: String(row.company_id),
    empresa: texto(row.empresa),
    acionamentos: numero(row.acionamentos),
    ultimo_acionamento: texto(row.ultimo_acionamento),
    origens: Array.isArray(row.origens) ? row.origens.filter((o): o is string => typeof o === 'string') : [],
    canal_marketing: numero(row.canal_marketing),
    canal_operacional: numero(row.canal_operacional),
    em_conversa: row.em_conversa === true,
  };
}

/**
 * Pressão de contato das empresas selecionadas.
 *
 * Só consulta quando há empresas — uma seleção vazia não gera request. A RPC
 * devolve TODAS as empresas pedidas (mesmo sem acionamento), por isso o
 * consumidor filtra por `acionamentos > 0` em vez de confundir "ausente" com
 * "zero".
 */
export function useMultiplixPressao(companyIds: readonly string[], dias = PRESSAO_DIAS) {
  const ids = Array.from(new Set(companyIds)).sort();
  return useQuery({
    queryKey: [...MULTIPLIX_PRESSAO_KEY, dias, ids],
    queryFn: async (): Promise<MultiplixPressaoRow[]> => {
      const { data, error } = await supabase.rpc('multiplix_pressao_de_contato', {
        p_company_ids: ids,
        p_dias: dias,
      });
      if (error) throw error;
      return ((data ?? []) as unknown[]).map(normalizar);
    },
    enabled: ids.length > 0,
    staleTime: 60_000,
  });
}

/** Empresas já acionadas (as que importam para o alerta). */
export function acionadasNaJanela(rows: readonly MultiplixPressaoRow[]): MultiplixPressaoRow[] {
  return rows.filter((r) => r.acionamentos > 0);
}

/**
 * Texto do alerta para uma empresa. Diz o que aconteceu, com quem e quando —
 * sem transformar um aviso operacional em acusação de spam.
 */
export function descreverPressao(row: MultiplixPressaoRow): string {
  const vezes = row.acionamentos === 1 ? '1 vez' : `${row.acionamentos} vezes`;
  const canais = row.origens.map((o) => (o === 'multiplix' ? 'Multiplix' : 'campanha')).join(' e ');
  const partes = [`acionada ${vezes} nos últimos ${PRESSAO_DIAS} dias`];
  if (canais) partes.push(`via ${canais}`);
  if (row.canal_marketing > 0 && row.canal_operacional > 0) {
    partes.push(`(${row.canal_marketing} de marketing, ${row.canal_operacional} operacional(is))`);
  }
  if (row.em_conversa) partes.push('— há conversa em andamento');
  return partes.join(' ');
}
