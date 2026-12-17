import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * E53 — consumo do Mapbox Search Box no painel admin.
 *
 * A view `public.searchbox_usage_daily` (E52, `security_invoker`) já agrega
 * `audit_logs` por dia no fuso `America/Sao_Paulo`: `sessoes` = sessões abertas
 * (`searchbox_session`) e `degradacoes` = avisos de teto (`searchbox_cost_guard`).
 * Aqui só somamos o que a tela mostra — nenhuma regra nova, nenhum número
 * derivado de fonte diferente da RPC do contador.
 *
 * O teto grátis da Mapbox é 500 sessões/mês e o guard degrada a partir de 450
 * (`src/lib/mapboxCostGuard.ts`), por isso os dois números aparecem na tela.
 */

/** Teto grátis mensal da Mapbox (docs/mapa/USO_SEARCHBOX.md). */
export const TETO_MENSAL = 500;
/** Ponto em que o guard passa a degradar para `/forward`. */
export const LIMIAR_DEGRADACAO = 450;

export interface SearchboxUsageRow {
  dia: string;
  sessoes: number;
  degradacoes: number;
  ultimoEventoIso: string | null;
}

export interface SearchboxUsageData {
  rows: SearchboxUsageRow[];
  /** Sessões nos últimos 30 dias (inclui o mês corrente). */
  sessoes30d: number;
  /** Sessões no mês corrente — é o número comparado com `TETO_MENSAL`. */
  sessoesMes: number;
  /** Avisos de teto no mês corrente. */
  degradacoesMes: number;
  /** `true` quando a leitura falhou: a tela nunca pode mostrar zero nesse caso. */
  error: { message: string } | null;
}

function diaLocal(iso: string): string {
  return iso.slice(0, 10);
}

/** Primeiro dia do mês corrente no fuso da view (BRT), em `yyyy-mm-dd`. */
export function inicioDoMes(agora = new Date()): string {
  const brt = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  return `${brt.getUTCFullYear()}-${String(brt.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

/** Início da janela de 30 dias, em `yyyy-mm-dd` (BRT). */
export function inicioJanela30d(agora = new Date()): string {
  const desde = new Date(agora.getTime() - 3 * 60 * 60 * 1000 - 30 * 24 * 60 * 60 * 1000);
  return desde.toISOString().slice(0, 10);
}

export function somarUso(rows: SearchboxUsageRow[], inicioMes: string): Omit<SearchboxUsageData, 'error'> {
  let sessoes30d = 0;
  let sessoesMes = 0;
  let degradacoesMes = 0;
  for (const r of rows) {
    sessoes30d += r.sessoes;
    if (r.dia >= inicioMes) {
      sessoesMes += r.sessoes;
      degradacoesMes += r.degradacoes;
    }
  }
  return { rows, sessoes30d, sessoesMes, degradacoesMes };
}

export function useSearchboxUsage() {
  const inicioMes = inicioDoMes();
  const query = useQuery({
    queryKey: ['searchbox-usage', inicioMes],
    queryFn: async (): Promise<Omit<SearchboxUsageData, 'error'>> => {
      const { data, error } = await supabase
        .from('searchbox_usage_daily')
        .select('dia,sessoes,degradacoes,ultimo_evento_em')
        .gte('dia', inicioJanela30d())
        .order('dia', { ascending: false });
      if (error) throw new Error(error.message);
      const rows = (data ?? []).map((r) => ({
        dia: String(r.dia),
        sessoes: Number(r.sessoes ?? 0),
        degradacoes: Number(r.degradacoes ?? 0),
        ultimoEventoIso: r.ultimo_evento_em ? String(r.ultimo_evento_em) : null,
      }));
      return somarUso(rows, inicioMes);
    },
    staleTime: 60_000,
  });

  return {
    data: query.data ?? null,
    error: query.error ? { message: (query.error as Error).message } : null,
    loading: query.isLoading,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
    diaDoMes: inicioMes,
  };
}

export { diaLocal };