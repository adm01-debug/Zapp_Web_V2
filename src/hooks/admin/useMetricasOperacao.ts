import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/**
 * Métricas de operação (admin/supervisor) — três RPCs que existiam no banco sem
 * nenhuma tela: `get_send_metrics`, `ops_metrics` e `instance_auth_event_series`.
 * `grep -rn "get_send_metrics\|ops_metrics\|instance_auth_event_series" src/`
 * só achava o arquivo de tipos gerados.
 *
 * Regras que a tela herda do banco:
 *  - as três recusam quem não é admin/supervisor com 42501: recusa vira ERRO na
 *    tela, nunca "zero mensagens";
 *  - `get_send_metrics` recusa (não trunca) `p_since` além de 30 dias;
 *  - `ops_metrics` só aceita 24, 168 e 720 horas;
 *  - `instance_auth_event_series` só tem janela de 24h e 7d (não existe 30d).
 */
export type JanelaMetricas = '24h' | '7d' | '30d';

export const JANELAS: { valor: JanelaMetricas; rotulo: string; horas: 24 | 168 | 720 }[] = [
  { valor: '24h', rotulo: 'Últimas 24 horas', horas: 24 },
  { valor: '7d', rotulo: 'Últimos 7 dias', horas: 168 },
  { valor: '30d', rotulo: 'Últimos 30 dias', horas: 720 },
];

const HORA_MS = 3_600_000;
/** Folga contra relógio adiantado/atrasado: o banco recusa `p_since` além de 30 dias. */
const FOLGA_30D_MS = 5 * 60_000;

export interface EnvioPorStatus {
  enviando: number;
  enviadas: number;
  entregues: number;
  lidas: number;
  falhas: number;
  total: number;
}

export interface EnvioPorConexao {
  conexaoId: string | null;
  nome: string;
  total: number;
  falhas: number;
}

export interface MetricasEnvio {
  desde: string;
  ate: string;
  porStatus: EnvioPorStatus;
  /** 0..1 (o banco devolve 4 casas). */
  taxaFalha: number;
  mediaTentativas: number;
  /** `null` quando nenhuma mensagem do período foi enviada com sucesso. */
  latenciaP95Ms: number | null;
  errosFrequentes: { codigo: string; quantidade: number }[];
  porConexao: EnvioPorConexao[];
}

export interface OperacaoConexao {
  conexaoId: string | null;
  nome: string;
  entradas: number;
  saidas: number;
  falhas: number;
}

export interface OperacaoFila {
  filaId: string;
  nome: string;
  respondidas: number;
  esperaMediaSeg: number | null;
  esperaP95Seg: number | null;
}

export interface MetricasOperacao {
  janelaHoras: number;
  desde: string;
  conexoes: OperacaoConexao[];
  filas: OperacaoFila[];
}

export interface BaldeAutenticacao {
  balde: string;
  instancia: string;
  falhasAutenticacao: number;
  desconectadas: number;
  erros: number;
  total: number;
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function numeroOuNulo(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function texto(valor: unknown, padrao = ''): string {
  return typeof valor === 'string' && valor.length > 0 ? valor : padrao;
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

function lista(valor: unknown): Record<string, unknown>[] {
  return Array.isArray(valor) ? valor.map(objeto).filter((v): v is Record<string, unknown> => v !== null) : [];
}

/** `null` para corpo fora do contrato: a tela mostra erro, não zeros. */
export function mapMetricasEnvio(bruto: unknown): MetricasEnvio | null {
  const raw = objeto(bruto);
  const totais = objeto(raw?.totals);
  if (!raw || !totais) return null;
  return {
    desde: texto(raw.since),
    ate: texto(raw.until),
    porStatus: {
      enviando: numero(totais.sending),
      enviadas: numero(totais.sent),
      entregues: numero(totais.delivered),
      lidas: numero(totais.read),
      falhas: numero(totais.failed),
      total: numero(totais.total),
    },
    taxaFalha: numero(raw.failure_rate),
    mediaTentativas: numero(raw.avg_attempts),
    latenciaP95Ms: numeroOuNulo(raw.latency_p95_ms),
    errosFrequentes: lista(raw.top_errors).map((e) => ({ codigo: texto(e.error_code, 'sem código'), quantidade: numero(e.count) })),
    porConexao: lista(raw.by_connection).map((c) => ({
      conexaoId: typeof c.connection_id === 'string' ? c.connection_id : null,
      nome: texto(c.connection_name, 'Conexão sem nome'),
      total: numero(c.total),
      falhas: numero(c.failed),
    })),
  };
}

export function mapMetricasOperacao(bruto: unknown): MetricasOperacao | null {
  const raw = objeto(bruto);
  if (!raw || !Array.isArray(raw.connections) || !Array.isArray(raw.queues)) return null;
  return {
    janelaHoras: numero(raw.window_hours),
    desde: texto(raw.since),
    conexoes: lista(raw.connections).map((c) => ({
      conexaoId: typeof c.connection_id === 'string' ? c.connection_id : null,
      nome: texto(c.connection_name, 'Conexão sem nome'),
      entradas: numero(c.incoming),
      saidas: numero(c.outgoing),
      falhas: numero(c.failed),
    })),
    filas: lista(raw.queues).map((q) => ({
      filaId: texto(q.queue_id),
      nome: texto(q.queue_name, 'Fila sem nome'),
      respondidas: numero(q.answered),
      esperaMediaSeg: numeroOuNulo(q.avg_wait_seconds),
      esperaP95Seg: numeroOuNulo(q.p95_wait_seconds),
    })),
  };
}

export function mapSerieAutenticacao(bruto: unknown): BaldeAutenticacao[] | null {
  if (!Array.isArray(bruto)) return null;
  return lista(bruto).map((b) => ({
    balde: texto(b.bucket),
    instancia: texto(b.instance, 'instância sem nome'),
    falhasAutenticacao: numero(b.auth_failures),
    desconectadas: numero(b.disconnected),
    erros: numero(b.errors),
    total: numero(b.total),
  }));
}

/** Recusa vira o texto único de acesso negado; o resto, frase própria (sem vazar mensagem crua). */
function falhaDaRpc(erro: unknown, o_que: string): Error {
  if (isAccessDeniedError(erro)) return new Error(describeAccessError(erro));
  const codigo = (erro as { code?: unknown } | null)?.code;
  if (codigo === '22023') return new Error(`${o_que}: o servidor recusou o período pedido.`);
  return new Error(`Não foi possível carregar ${o_que}. Tente de novo em instantes.`);
}

async function buscarEnvio(horas: number): Promise<MetricasEnvio> {
  const folga = horas >= 720 ? FOLGA_30D_MS : 0;
  const desde = new Date(Date.now() - horas * HORA_MS + folga).toISOString();
  const { data, error } = await supabase.rpc('get_send_metrics', { p_since: desde });
  if (error) throw falhaDaRpc(error, 'as métricas de envio');
  const mapeado = mapMetricasEnvio(data);
  if (!mapeado) throw new Error('As métricas de envio vieram fora do formato esperado.');
  return mapeado;
}

async function buscarOperacao(horas: number): Promise<MetricasOperacao> {
  const { data, error } = await supabase.rpc('ops_metrics', { p_window_hours: horas });
  if (error) throw falhaDaRpc(error, 'o volume por conexão e a espera por fila');
  const mapeado = mapMetricasOperacao(data);
  if (!mapeado) throw new Error('O volume por conexão e a espera por fila vieram fora do formato esperado.');
  return mapeado;
}

async function buscarAutenticacao(janela: '24h' | '7d'): Promise<BaldeAutenticacao[]> {
  const { data, error } = await supabase.rpc('instance_auth_event_series', { p_window: janela });
  if (error) throw falhaDaRpc(error, 'as falhas de autenticação das conexões');
  const mapeado = mapSerieAutenticacao(data);
  if (!mapeado) throw new Error('As falhas de autenticação vieram fora do formato esperado.');
  return mapeado;
}

/** A série de autenticação não tem 30 dias: cai para 7 dias e a tela avisa. */
export function janelaDaSerieAuth(janela: JanelaMetricas): '24h' | '7d' {
  return janela === '24h' ? '24h' : '7d';
}

function paraBloco<T>(q: { data: T | undefined; isLoading: boolean; error: unknown }) {
  return {
    dados: q.data ?? null,
    carregando: q.isLoading,
    erro: q.error instanceof Error ? q.error.message : null,
  };
}

/**
 * Três consultas independentes: uma que falha não esconde as outras duas, e cada
 * bloco mostra o próprio erro.
 */
export function useMetricasOperacao(janela: JanelaMetricas) {
  const horas = JANELAS.find((j) => j.valor === janela)?.horas ?? 24;
  const janelaAuth = janelaDaSerieAuth(janela);

  const envio = useQuery({
    queryKey: ['metricas-operacao', 'envio', janela],
    queryFn: () => buscarEnvio(horas),
    staleTime: 30_000,
    retry: false,
  });
  const operacao = useQuery({
    queryKey: ['metricas-operacao', 'operacao', janela],
    queryFn: () => buscarOperacao(horas),
    staleTime: 30_000,
    retry: false,
  });
  const autenticacao = useQuery({
    queryKey: ['metricas-operacao', 'autenticacao', janelaAuth],
    queryFn: () => buscarAutenticacao(janelaAuth),
    staleTime: 30_000,
    retry: false,
  });

  return {
    envio: paraBloco(envio),
    operacao: paraBloco(operacao),
    autenticacao: paraBloco(autenticacao),
    janelaAuth,
    atualizando: envio.isFetching || operacao.isFetching || autenticacao.isFetching,
    atualizar: () => Promise.all([envio.refetch(), operacao.refetch(), autenticacao.refetch()]),
  };
}
