import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/**
 * Fila de trabalhos de IA do copiloto (`public.ai_jobs`), pela RPC
 * `ai_jobs_health` criada em supabase/migrations/20261204210000_ai_jobs_health_rpc.sql.
 *
 * Por que existe: medido no banco oficial em 07/12/2026, `ai_jobs` tinha 25.630
 * linhas e 18.541 com status 'failed'. Na janela de 7 dias, 6.310 de 8.288
 * execuções falharam (76%) — BUDGET_EXCEEDED, CIRCUIT_OPEN e contrato do tier 1.
 * A tabela tem RLS habilitada e NENHUMA policy, com SELECT só para service_role:
 * não havia tela e nem o admin conseguia ler. O copiloto falhava quase sempre e
 * ninguém via.
 *
 * A RPC não devolve `payload` nem `result` (eles carregam texto de conversa).
 */
export type JanelaFilaIa = '24h' | '7d' | '30d';

export const JANELAS_FILA_IA: { valor: JanelaFilaIa; rotulo: string; horas: 24 | 168 | 720 }[] = [
  { valor: '24h', rotulo: 'Últimas 24 horas', horas: 24 },
  { valor: '7d', rotulo: 'Últimos 7 dias', horas: 168 },
  { valor: '30d', rotulo: 'Últimos 30 dias', horas: 720 },
];

/** Status de `ai_jobs` (CHECK `ai_jobs_status_check`). */
export interface TotaisFilaIa {
  naFila: number;
  rodando: number;
  parcial: number;
  concluidas: number;
  falhas: number;
  canceladas: number;
  semDesfecho: number;
  total: number;
}

export interface FalhaAgrupada {
  codigo: string;
  funcao: string;
  tipo: string;
  quantidade: number;
  ultima: string | null;
}

export interface EstadoDaFila {
  naFila: number;
  prontasAgora: number;
  rodando: number;
  travadas: number;
  vencidas: number;
  maisAntigaEm: string | null;
}

export interface FalhaRecente {
  id: string;
  tipo: string;
  funcao: string;
  status: string;
  codigo: string;
  tentativas: number;
  tentativasMax: number;
  criadaEm: string | null;
  terminadaEm: string | null;
}

export interface SaudeFilaIa {
  janelaHoras: number;
  desde: string | null;
  totais: TotaisFilaIa;
  falhasPorCodigo: FalhaAgrupada[];
  fila: EstadoDaFila;
  falhasRecentes: FalhaRecente[];
  /** Falhas ÷ total da janela (0..1); `null` quando a janela não teve execução. */
  taxaFalha: number | null;
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function texto(valor: unknown, padrao = ''): string {
  return typeof valor === 'string' && valor.length > 0 ? valor : padrao;
}

function dataOuNulo(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

function lista(valor: unknown): Record<string, unknown>[] {
  return Array.isArray(valor)
    ? valor.map(objeto).filter((v): v is Record<string, unknown> => v !== null)
    : [];
}

/** `null` para corpo fora do contrato: a tela mostra erro, não uma fila saudável. */
export function mapSaudeFilaIa(bruto: unknown): SaudeFilaIa | null {
  const raw = objeto(bruto);
  const totais = objeto(raw?.totals);
  const fila = objeto(raw?.queue);
  if (!raw || !totais || !fila) return null;

  const total = numero(totais.total);
  const falhas = numero(totais.failed) + numero(totais.outcome_unknown);

  return {
    janelaHoras: numero(raw.window_hours),
    desde: dataOuNulo(raw.since),
    totais: {
      naFila: numero(totais.queued),
      rodando: numero(totais.running),
      parcial: numero(totais.partial),
      concluidas: numero(totais.succeeded),
      falhas: numero(totais.failed),
      canceladas: numero(totais.cancelled),
      semDesfecho: numero(totais.outcome_unknown),
      total,
    },
    falhasPorCodigo: lista(raw.failures).map((f) => ({
      codigo: texto(f.error_code, 'SEM_CODIGO'),
      funcao: texto(f.function_name, '(sem função)'),
      tipo: texto(f.kind, '(sem tipo)'),
      quantidade: numero(f.count),
      ultima: dataOuNulo(f.last_at),
    })),
    fila: {
      naFila: numero(fila.queued),
      prontasAgora: numero(fila.available_now),
      rodando: numero(fila.running),
      travadas: numero(fila.lease_expired),
      vencidas: numero(fila.expired),
      maisAntigaEm: dataOuNulo(fila.oldest_queued_at),
    },
    falhasRecentes: lista(raw.recent_failures).map((r) => ({
      id: texto(r.id),
      tipo: texto(r.kind, '(sem tipo)'),
      funcao: texto(r.function_name, '(sem função)'),
      status: texto(r.status, '—'),
      codigo: texto(r.error_code, 'SEM_CODIGO'),
      tentativas: numero(r.attempt_count),
      tentativasMax: numero(r.max_attempts),
      criadaEm: dataOuNulo(r.created_at),
      terminadaEm: dataOuNulo(r.finished_at),
    })),
    taxaFalha: total > 0 ? falhas / total : null,
  };
}

/**
 * Traduz a falha da RPC. A tela precisa distinguir três coisas que não são a
 * mesma: recusa de permissão, função ainda não aplicada no banco (a migration
 * desta entrega sobe antes do apply) e erro genérico.
 */
export function mensagemDeFalha(erro: unknown): string {
  if (isAccessDeniedError(erro)) return describeAccessError(erro);
  const shape = (erro ?? {}) as { code?: unknown; message?: unknown };
  if (shape.code === 'PGRST202') {
    return 'A consulta da fila de IA ainda não está publicada no banco. Ela sobe no próximo apply de migration.';
  }
  if (shape.code === '22023') return 'O servidor recusou o período pedido.';
  return 'Não foi possível carregar a fila de IA. Tente de novo em instantes.';
}

async function buscar(horas: number): Promise<SaudeFilaIa> {
  const { data, error } = await supabase.rpc('ai_jobs_health', { p_window_hours: horas });
  if (error) throw new Error(mensagemDeFalha(error));
  const mapeado = mapSaudeFilaIa(data);
  if (!mapeado) throw new Error('A fila de IA respondeu fora do formato esperado.');
  return mapeado;
}

export function useFilaIa(janela: JanelaFilaIa) {
  const horas = JANELAS_FILA_IA.find((j) => j.valor === janela)?.horas ?? 24;
  const query = useQuery({
    queryKey: ['fila-ia', janela],
    queryFn: () => buscar(horas),
    staleTime: 30_000,
    retry: false,
  });

  return {
    dados: query.data ?? null,
    carregando: query.isLoading,
    erro: query.error instanceof Error ? query.error.message : null,
    atualizando: query.isFetching,
    atualizar: query.refetch,
  };
}
