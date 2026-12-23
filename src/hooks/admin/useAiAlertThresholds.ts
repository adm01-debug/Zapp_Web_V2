import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Limiares que disparam os alertas de consumo de IA (`public.ai_alert_thresholds`).
 *
 * A tabela tem policy "Admin e supervisor leem limiares de ia" e `GRANT SELECT` a
 * `authenticated` — foi feita para gente olhar — e NENHUMA tela a lia. Medido no banco
 * oficial em 20/12/2026: 3 regras habilitadas, 37 incidentes já registrados em
 * `ai_usage_incidents`, e o cron `ia058-alerta-consumo` rodando a cada 15 minutos. A tela de
 * anomalias mostrava o incidente sem mostrar a régua que o criou.
 *
 * O que só se vê cruzando a tabela com a função: `ai_alert_tick` lê `ai_alert_thresholds`
 * exatamente duas vezes — `(usuario, gasto)` e `(capacidade, erros)`. A terceira regra,
 * `(departamento, gasto)`, está `habilitado = true` no banco e NUNCA é avaliada. Quem olha
 * só a tabela acha que o teto por departamento existe.
 *
 * E o motivo importa para decidir o que fazer: não é só o tick que ignora o par. O
 * `ai_usage_snapshot` que ele consome agrega apenas `usuarios` e `capacidades` — não existe
 * recorte por departamento. Medido em 20/12/2026: `departments` com 0 linhas e nenhum dos 11
 * perfis com `department_id`. Mexer no tick sem antes haver departamento cadastrado não
 * geraria um alerta sequer, então a tela diz o motivo em vez de sugerir conserto de código.
 */

/** Pares (escopo, sinal) que `ai_alert_tick` realmente avalia. */
const PARES_AVALIADOS = new Set(['usuario|gasto', 'capacidade|erros']);

export type UnidadeDoLimiar = 'tokens' | 'fracao' | 'desconhecida';

export interface LimiarDeAlerta {
  escopo: string;
  sinal: string;
  /** `*` significa "vale para todos os alvos do escopo". */
  alvoId: string;
  limiar: number;
  /** Abaixo deste número de chamadas na janela o sinal não vira incidente. */
  minSamples: number;
  habilitado: boolean;
  atualizadoEm: string | null;
  /** O cron avalia esta regra? `false` = regra ligada que não faz nada. */
  avaliadoPeloTick: boolean;
  /** Por que o cron ignora a regra, em português de dono. `null` quando ela é avaliada. */
  motivoSemEfeito: string | null;
  unidade: UnidadeDoLimiar;
}

/**
 * A unidade vem do que `ai_alert_tick` compara com o limiar: `gasto` é confrontado com
 * `tokens_reais` (tokens liquidados da janela) e `erros` com `taxa_erro` (fração 0..1).
 */
function unidadeDoSinal(sinal: string): UnidadeDoLimiar {
  if (sinal === 'gasto') return 'tokens';
  if (sinal === 'erros') return 'fracao';
  return 'desconhecida';
}

/**
 * O motivo é por escopo porque a saída muda: em `departamento` não adianta corrigir o tick
 * (não há o que agregar nem departamento cadastrado); nos demais, o par simplesmente não é
 * lido pela função.
 */
function motivoDeSemEfeito(escopo: string, sinal: string): string | null {
  if (PARES_AVALIADOS.has(`${escopo}|${sinal}`)) return null;
  if (escopo === 'departamento') {
    return 'O resumo de consumo não separa gasto por departamento e não há nenhum departamento cadastrado: não existe o que medir.';
  }
  return 'O robô que cria os alertas não lê esta combinação de escopo e sinal.';
}

function numero(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string') {
    const convertido = Number(valor);
    if (Number.isFinite(convertido)) return convertido;
  }
  return 0;
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}

/** Mapeia as linhas da tabela. Exportada para o teste. */
export function mapLimiares(data: unknown): LimiarDeAlerta[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((linha): linha is Record<string, unknown> => typeof linha === 'object' && linha !== null)
    .map((linha) => {
      const escopo = texto(linha.escopo);
      const sinal = texto(linha.sinal);
      return {
        escopo,
        sinal,
        alvoId: texto(linha.alvo_id) || '*',
        // `limiar` é `numeric`: o PostgREST entrega como texto.
        limiar: numero(linha.limiar),
        minSamples: Math.trunc(numero(linha.min_samples)),
        habilitado: linha.habilitado === true,
        atualizadoEm: typeof linha.updated_at === 'string' ? linha.updated_at : null,
        avaliadoPeloTick: PARES_AVALIADOS.has(`${escopo}|${sinal}`),
        motivoSemEfeito: motivoDeSemEfeito(escopo, sinal),
        unidade: unidadeDoSinal(sinal),
      } satisfies LimiarDeAlerta;
    })
    // Primeiro o que está ligado e não é avaliado: é a linha que engana quem lê.
    .sort((a, b) => {
      const pesoA = a.habilitado && !a.avaliadoPeloTick ? 0 : 1;
      const pesoB = b.habilitado && !b.avaliadoPeloTick ? 0 : 1;
      if (pesoA !== pesoB) return pesoA - pesoB;
      return `${a.escopo}${a.sinal}`.localeCompare(`${b.escopo}${b.sinal}`, 'pt-BR');
    });
}

/** Mostra o limiar na unidade que `ai_alert_tick` compara com ele. */
export function textoDoLimiar(limiar: LimiarDeAlerta): string {
  if (limiar.unidade === 'tokens') {
    return `${limiar.limiar.toLocaleString('pt-BR')} tokens na janela`;
  }
  if (limiar.unidade === 'fracao') {
    return `${(limiar.limiar * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% das chamadas`;
  }
  return String(limiar.limiar);
}

async function fetchLimiares(): Promise<LimiarDeAlerta[]> {
  const { data, error } = await supabase
    .from('ai_alert_thresholds')
    .select('escopo, alvo_id, sinal, limiar, min_samples, habilitado, updated_at')
    .limit(200);
  // Recusa de RLS não pode virar "nenhum limiar configurado": sobe como erro.
  if (error) throw new Error(describeAccessError(error));
  return mapLimiares(data);
}

export function useAiAlertThresholds() {
  const query = useQuery({
    queryKey: ['admin', 'ai-alert-thresholds'],
    queryFn: fetchLimiares,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const limiares = query.data ?? [];

  return {
    limiares,
    /** Regras ligadas que o cron não avalia. */
    ligadasSemEfeito: limiares.filter((l) => l.habilitado && !l.avaliadoPeloTick).length,
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
  };
}
