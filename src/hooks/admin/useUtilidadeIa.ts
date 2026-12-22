import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/**
 * IA-060 — utilidade das sugestões de resposta da IA, pela RPC
 * `ai_utility_health` criada em supabase/migrations/20261222030000_ia060_utilidade_da_ia.sql.
 *
 * Por que existe: até 22/12/2026 o sistema não respondia se a sugestão foi usada
 * ou jogada fora. `copilot_feedback` só enxerga o que já foi aceito e enviado;
 * "gerado e descartado" não ficava registrado em lugar nenhum, então não havia
 * taxa de aceitação nem motivo de descarte. A RPC agrega os eventos de
 * `ai_suggestion_outcomes` e os contadores de `copilot_feedback` sem devolver
 * nenhum texto de sugestão ou de conversa.
 */
export type JanelaUtilidadeIa = '24h' | '7d' | '30d';

export const JANELAS_UTILIDADE_IA: { valor: JanelaUtilidadeIa; rotulo: string; horas: 24 | 168 | 720 }[] = [
  { valor: '24h', rotulo: 'Últimas 24 horas', horas: 24 },
  { valor: '7d', rotulo: 'Últimos 7 dias', horas: 168 },
  { valor: '30d', rotulo: 'Últimos 30 dias', horas: 720 },
];

export interface MotivoDeDescarte {
  motivo: string;
  quantidade: number;
}

export interface SaudeDaUtilidadeIa {
  janelaHoras: number;
  desde: string | null;
  sugeridas: {
    /** Requisições distintas que devolveram sugestão. */
    geradas: number;
    /** Sugestões oferecidas (soma de todas as opções). */
    oferecidas: number;
    aceitas: number;
    descartadas: number;
    /** Geradas sem decisão registrada (painel fechado por navegação, aba trocada). */
    semDecisao: number;
    /** Aceitas ÷ geradas (0..1); `null` quando nada foi gerado. */
    taxaAceitacao: number | null;
    /** Tempo médio entre gerar e usar, em ms; `null` sem aceite medido. */
    tempoMedioAceiteMs: number | null;
  };
  motivosDeDescarte: MotivoDeDescarte[];
  enviadas: {
    total: number;
    semEdicao: number;
    edicaoLeve: number;
    edicaoPesada: number;
    /** Sem edição ÷ total enviado (0..1); `null` sem envio medido. */
    taxaSemEdicao: number | null;
  };
  joinhas: { positivo: number; negativo: number };
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function taxa(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function dataOuNulo(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

/**
 * `null` para corpo fora do contrato: a tela mostra erro, não uma IA "saudável".
 */
export function mapUtilidadeIa(bruto: unknown): SaudeDaUtilidadeIa | null {
  const raw = objeto(bruto);
  const sugeridas = objeto(raw?.suggestions);
  const enviadas = objeto(raw?.sent);
  if (!raw || !sugeridas || !enviadas) return null;

  const motivos = Array.isArray(raw.discard_reasons) ? raw.discard_reasons : [];
  const joinhas = objeto(raw.thumbs);

  return {
    janelaHoras: numero(raw.window_hours),
    desde: dataOuNulo(raw.since),
    sugeridas: {
      geradas: numero(sugeridas.generated),
      oferecidas: numero(sugeridas.offered),
      aceitas: numero(sugeridas.accepted),
      descartadas: numero(sugeridas.discarded),
      semDecisao: numero(sugeridas.pending),
      taxaAceitacao: taxa(sugeridas.acceptance_rate),
      tempoMedioAceiteMs: taxa(sugeridas.avg_accept_ms),
    },
    motivosDeDescarte: motivos
      .map(objeto)
      .filter((m): m is Record<string, unknown> => m !== null)
      .map((m) => ({
        motivo: typeof m.reason === 'string' && m.reason.length > 0 ? m.reason : 'outro',
        quantidade: numero(m.count),
      })),
    enviadas: {
      total: numero(enviadas.total),
      semEdicao: numero(enviadas.unchanged),
      edicaoLeve: numero(enviadas.lightly_edited),
      edicaoPesada: numero(enviadas.heavily_edited),
      taxaSemEdicao: taxa(enviadas.unchanged_rate),
    },
    joinhas: {
      positivo: numero(joinhas?.positive),
      negativo: numero(joinhas?.negative),
    },
  };
}

/**
 * Traduz a falha da RPC: recusa de permissão, função ainda não publicada no
 * banco (a migration desta entrega sobe antes do apply) e erro genérico são
 * coisas diferentes e a tela diz qual é.
 */
export function mensagemDeFalhaDaUtilidade(erro: unknown): string {
  if (isAccessDeniedError(erro)) return describeAccessError(erro);
  const shape = (erro ?? {}) as { code?: unknown };
  if (shape.code === 'PGRST202') {
    return 'A consulta de utilidade da IA ainda não está publicada no banco. Ela sobe no próximo apply de migration.';
  }
  if (shape.code === '22023') return 'O servidor recusou o período pedido.';
  return 'Não foi possível carregar a utilidade da IA. Tente de novo em instantes.';
}

async function buscar(horas: number): Promise<SaudeDaUtilidadeIa> {
  // A RPC nasce nesta entrega; 	ypes.ts é artefato derivado do banco e só recebe
  // a assinatura depois do apply (bot de types-sync). O cast fica restrito a esta
  // chamada e o corpo é validado por mapUtilidadeIa.
  const { data, error } = await supabase.rpc('ai_utility_health' as never, { p_window_hours: horas } as never);
  if (error) throw new Error(mensagemDeFalhaDaUtilidade(error));
  const mapeado = mapUtilidadeIa(data);
  if (!mapeado) throw new Error('A utilidade da IA respondeu fora do formato esperado.');
  return mapeado;
}

export function useUtilidadeIa(janela: JanelaUtilidadeIa) {
  const horas = JANELAS_UTILIDADE_IA.find((j) => j.valor === janela)?.horas ?? 24;
  const query = useQuery({
    queryKey: ['utilidade-ia', janela],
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