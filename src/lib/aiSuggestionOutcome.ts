/**
 * IA-060 — registra o desfecho de uma sugestão de resposta da IA
 * (gerada -> aceita -> descartada) em `public.ai_suggestion_outcomes`
 * (migration 20261222030000, RPC de leitura `ai_utility_health`).
 *
 * Por que existe: `copilot_feedback` (IA-080) só enxerga o que JÁ foi aceito e
 * enviado. "A IA gerou três sugestões e o atendente fechou o painel" não ficava
 * registrado em lugar nenhum — sem isso não há taxa de aceitação nem motivo de
 * descarte, e não dá para distinguir "a IA não ajuda" de "a IA nem foi aberta".
 *
 * Regras:
 *  * Só ids opacos e contagens. NUNCA entra texto de sugestão, de conversa ou
 *    nome de contato — só `contact_id` (uuid).
 *  * Telemetria nunca interfere na tela: qualquer falha (rede, RLS, migration
 *    ainda não aplicada) só gera aviso no log e é engolida.
 *  * Cliente sem `from` (mocks de teste antigos, build sem Supabase) não quebra.
 */

import { log } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';

/** Evento de `ai_suggestion_outcomes.event`. */
export type AiSuggestionEvent = 'generated' | 'accepted' | 'discarded';

/** Motivo de `ai_suggestion_outcomes.discard_reason`. */
export type AiSuggestionDiscardReason = 'fechou' | 'regerou' | 'trocou_contato' | 'desmontou' | 'outro';

export type AiSuggestionType = 'direct' | 'empathetic' | 'followup';

export interface AiSuggestionOutcomeInput {
  requestId: string;
  event: AiSuggestionEvent;
  contactId?: string | null;
  /** Só para `generated`: quantas sugestões foram oferecidas. */
  suggestionCount?: number | null;
  /** Só para `accepted`: índice e tipo da sugestão escolhida. */
  suggestionIndex?: number | null;
  suggestionType?: string | null;
  /** Só para `discarded`. */
  discardReason?: AiSuggestionDiscardReason | null;
  /** Só para `accepted`: milissegundos entre gerar e aceitar. */
  latencyMs?: number | null;
  capability?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIPOS: readonly string[] = ['direct', 'empathetic', 'followup'];
const MOTIVOS: readonly string[] = ['fechou', 'regerou', 'trocou_contato', 'desmontou', 'outro'];

/** Contagem inteira dentro da faixa, ou `null` (o CHECK do banco recusaria o resto). */
function inteiroNaFaixa(valor: unknown, minimo: number, maximo: number): number | null {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < minimo || valor > maximo) return null;
  return valor;
}

/**
 * Monta a linha a enviar — ou `null` quando o evento não tem forma válida.
 * A forma é a mesma do `ai_suggestion_outcomes_event_shape_check`: erro aqui
 * seria um 23514 no banco a cada clique.
 */
export function montarEvento(
  entrada: AiSuggestionOutcomeInput,
): Record<string, unknown> | null {
  const requestId = typeof entrada.requestId === 'string' ? entrada.requestId.trim() : '';
  if (!requestId || requestId.length > 64) return null;

  const base: Record<string, unknown> = {
    request_id: requestId,
    capability: entrada.capability ?? 'resposta_rapida',
    event: entrada.event,
    contact_id: entrada.contactId && UUID.test(entrada.contactId) ? entrada.contactId : null,
  };

  if (entrada.event === 'generated') {
    const count = inteiroNaFaixa(entrada.suggestionCount, 0, 50);
    if (count === null) return null;
    return { ...base, suggestion_count: count };
  }

  if (entrada.event === 'accepted') {
    const index = inteiroNaFaixa(entrada.suggestionIndex, 0, 49);
    if (index === null) return null;
    return {
      ...base,
      suggestion_index: index,
      suggestion_type: TIPOS.includes(entrada.suggestionType ?? '') ? entrada.suggestionType : null,
      latency_ms: inteiroNaFaixa(entrada.latencyMs, 0, 86_400_000),
    };
  }

  if (entrada.event === 'discarded') {
    const motivo = MOTIVOS.includes(entrada.discardReason ?? '') ? entrada.discardReason : 'outro';
    return { ...base, discard_reason: motivo };
  }

  return null;
}

/** Registra o desfecho. Fire-and-forget: nunca aguarda nem lança. */
export function registrarDesfechoDaSugestao(entrada: AiSuggestionOutcomeInput): void {
  try {
    const linha = montarEvento(entrada);
    if (!linha) {
      log.warn('IA-060: evento de utilidade fora da forma esperada; nada foi registrado', entrada.event);
      return;
    }
    // Mocks de teste e cliente sem tabela tipada não têm `from`. `ai_suggestion_outcomes`
    // entra em `types.ts` pelo bot de types-sync depois do apply, por isso o cast aqui.
    type ClienteOutcome = {
      from?: (tabela: string) => { insert?: (v: unknown) => PromiseLike<unknown> | undefined } | undefined;
    };
    const cliente = supabase as unknown as ClienteOutcome;
    if (typeof cliente.from !== 'function') return;
    const consulta = cliente.from('ai_suggestion_outcomes');
    if (!consulta || typeof consulta.insert !== 'function') return;
    const envio = consulta.insert(linha);
    if (!envio || typeof envio.then !== 'function') return;

    void envio.then(
      () => undefined,
      (erro: unknown) => {
        log.warn('IA-060: não foi possível registrar o desfecho da sugestão', erro instanceof Error ? erro.message : erro);
      },
    );
  } catch (erro) {
    log.warn('IA-060: falha inesperada ao registrar o desfecho da sugestão', erro instanceof Error ? erro.message : erro);
  }
}