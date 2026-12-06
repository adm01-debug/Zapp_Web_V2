// talkxServerInsights.ts — leitura das recomendações MEDIDAS NO SERVIDOR (RPC talkx_insights).
//
// A tela de Analytics já trazia recomendações calculadas no navegador
// (useTalkXInsights): ela baixa linhas de campanha com limite de amostra e conta no
// cliente. A RPC `talkx_insights(p_from, p_to)` aplica as mesmas quatro regras no banco,
// sobre o período inteiro, e devolve a amostra que sustenta cada conclusão — por isso
// este painel pode dizer de onde vem o número, e não só o número.
//
// O lint só admite componente exportado em arquivo .tsx; as regras ficam aqui.

import type { PillTone } from '../kit/constants';

/** As quatro regras que a RPC sabe devolver (`id` de cada insight). */
export type TalkXServerInsightId = 'best-window' | 'segment-lift' | 'best-template' | 'low-clicks';

export type TalkXServerInsightPriority = 'high' | 'medium' | 'low';

export interface TalkXServerInsight {
  id: string;
  type: string;
  priority: TalkXServerInsightPriority;
  /** Quantos envios/campanhas sustentam a regra (vem da RPC, não é estimado). */
  sample: number | null;
  params: Record<string, unknown>;
}

export interface TalkXServerInsightsPayload {
  insights: TalkXServerInsight[];
  /** Ganho estimado em % — só vem quando as três regras de resposta estão ativas. */
  estimatedLiftPct: number | null;
  ruleCount: number;
}

const PRIORIDADES: TalkXServerInsightPriority[] = ['high', 'medium', 'low'];

function numero(valor: unknown): number | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Converte a resposta `jsonb` da RPC no formato da tela.
 *
 * Resposta sem `insights` (ou com lista vazia) é um resultado LEGÍTIMO: significa
 * "nenhuma regra alcançou amostra suficiente no período", e não falha de leitura —
 * quem separa as duas coisas é o boundary da consulta.
 */
export function mapServerInsights(raw: unknown): TalkXServerInsightsPayload {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const lista = Array.isArray(obj.insights) ? obj.insights : [];
  const resumo = (obj.summary ?? {}) as Record<string, unknown>;

  const insights: TalkXServerInsight[] = lista
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => {
      const prioridade = String(item.priority ?? '') as TalkXServerInsightPriority;
      return {
        id: String(item.id ?? ''),
        type: String(item.type ?? ''),
        priority: PRIORIDADES.includes(prioridade) ? prioridade : 'low',
        sample: numero(item.sample),
        params: (item.params ?? {}) as Record<string, unknown>,
      };
    })
    .filter((item) => item.id !== '');

  return {
    insights,
    estimatedLiftPct: numero(resumo.estimated_lift_pct),
    ruleCount: numero(resumo.rule_count) ?? insights.length,
  };
}

export const TOM_POR_PRIORIDADE: Record<TalkXServerInsightPriority, PillTone> = {
  high: 'danger',
  medium: 'warning',
  low: 'info',
};

export const ROTULO_PRIORIDADE: Record<TalkXServerInsightPriority, string> = {
  high: 'Prioridade alta',
  medium: 'Prioridade média',
  low: 'Prioridade baixa',
};

function pct(valor: unknown): string {
  const n = numero(valor);
  return n === null ? '—' : `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

function inteiro(valor: unknown): string {
  const n = numero(valor);
  return n === null ? '—' : Math.round(n).toLocaleString('pt-BR');
}

/** Faixa de 2h que a regra `best-window` devolve, no formato "14h–16h". */
export function faixaDeHorario(hora: unknown, janelaHoras: unknown): string {
  const inicio = numero(hora);
  if (inicio === null) return '—';
  const duracao = numero(janelaHoras) ?? 2;
  const fim = (inicio + duracao) % 24;
  return `${String(inicio).padStart(2, '0')}h–${String(fim).padStart(2, '0')}h`;
}

export interface TalkXServerInsightTexto {
  titulo: string;
  descricao: string;
  /** Linha de prova: a amostra medida pelo banco. */
  amostra: string;
}

/**
 * Texto de cada regra em PT-BR, montado só com números que vieram da RPC.
 *
 * Regra ausente do mapa (uma nova no banco antes desta tela) não é escondida: cai no
 * texto genérico com o id, porque esconder seria afirmar que não há recomendação.
 */
export function textoDoInsight(insight: TalkXServerInsight): TalkXServerInsightTexto {
  const p = insight.params;

  switch (insight.id as TalkXServerInsightId) {
    case 'best-window':
      return {
        titulo: `Melhor horário de envio: ${faixaDeHorario(p.hour, p.window_hours)}`,
        descricao: `Nessa faixa a resposta foi de ${pct(p.reply_rate_pct)} contra ${pct(p.avg_reply_rate_pct)} na média do período (${pct(p.lift_pct)} acima).`,
        amostra: `${inteiro(insight.sample)} envios nessa faixa`,
      };
    case 'segment-lift':
      return {
        titulo: 'Campanha com segmento responde mais',
        descricao: `Com segmento: ${pct(p.with_segment_reply_rate_pct)} de resposta (${inteiro(p.with_segment_campaigns)} campanhas). Sem segmento: ${pct(p.without_segment_reply_rate_pct)} (${inteiro(p.without_segment_campaigns)} campanhas). Diferença de ${pct(p.lift_pct)}.`,
        amostra: `${inteiro(insight.sample)} campanhas concluídas`,
      };
    case 'best-template':
      return {
        titulo: 'Um template responde acima da média',
        descricao: `Esse template teve ${pct(p.reply_rate_pct)} de resposta contra ${pct(p.avg_reply_rate_pct)} na média (${pct(p.lift_pct)} acima), em ${inteiro(p.campaigns)} campanhas.`,
        amostra: `${inteiro(insight.sample)} envios com esse template`,
      };
    case 'low-clicks':
      return {
        titulo: 'Cliques nos links abaixo do mínimo',
        descricao: `A média de cliques ficou em ${pct(p.avg_click_rate_pct)}, abaixo do mínimo de ${pct(p.max_rate_pct)}: ${inteiro(p.low_click_campaigns)} de ${inteiro(p.completed_campaigns)} campanhas concluídas ficaram abaixo disso.`,
        amostra: `${inteiro(insight.sample)} campanhas concluídas`,
      };
    default:
      return {
        titulo: `Recomendação do servidor: ${insight.id}`,
        descricao: 'Esta regra é nova no banco e ainda não tem texto próprio nesta tela.',
        amostra: `${inteiro(insight.sample)} registros`,
      };
  }
}

/**
 * Frase do resumo. O ganho estimado só aparece quando o banco mandou um número —
 * ausência nunca vira "0%".
 */
export function resumoDoServidor(payload: TalkXServerInsightsPayload): string {
  const total = payload.insights.length;
  if (total === 0) return 'Nenhuma regra alcançou amostra suficiente neste período.';

  const quantas = total === 1 ? '1 recomendação medida' : `${total} recomendações medidas`;
  if (payload.estimatedLiftPct === null) {
    return `${quantas} no servidor, sobre o período inteiro.`;
  }
  return `${quantas} no servidor — ganho estimado de ${pct(payload.estimatedLiftPct)} (estimativa medida, não garantia).`;
}
