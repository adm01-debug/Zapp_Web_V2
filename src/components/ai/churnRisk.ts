import { differenceInDays } from 'date-fns';
import { normalizeSentiment } from '@/lib/ai-vocabulary';
import type { InfoOrigin } from '@/components/ui/info-origin-badge';
import type { ContactEngagement } from '@/services/churnEngagement';

export interface ChurnContact {
  id: string;
  name: string;
  phone: string;
  ai_sentiment: string | null;
  /** Presente na linha de `contacts`; ignorado de propósito pelo cálculo (IA-111). */
  updated_at?: string;
  created_at: string;
}

export interface ChurnRisk {
  contactId: string;
  contactName: string;
  phone: string;
  riskScore: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  /** Dias desde a última mensagem; `null` = sem interação registrada (IA-111). */
  daysSinceLastMessage: number | null;
  totalMessages: number;
  sentiment: string | null;
  reasons: string[];
  /** IA-142 — de onde veio o score (selo de origem na tela). */
  origin: InfoOrigin;
  originDetail: string;
  originAt: string;
}

/**
 * IA-113 / IA-006 — método do índice de risco exibido na tela de churn. O número é uma
 * soma de pontos por regra (0–100), não uma probabilidade calibrada, e nenhum modelo de
 * IA é chamado. Mantido junto do cálculo local para o texto não divergir das regras.
 * O segundo item espelha `supabase/functions/ai-churn-analysis/churn-risk.ts`.
 */
export const CHURN_INDEX_METHOD = {
  summary: 'Índice de risco de 0 a 100, somado por regras fixas. Não é probabilidade calibrada nem previsão de modelo, e nenhum modelo de IA é usado.',
  local: 'Primeira leitura (estimativa local, no navegador): pontos por dias desde a última mensagem do contato (acima de 30 dias, até 40), sentimento negativo (30) ou neutro (10), contato novo sem follow-up (20) e inativo há mais de 60 dias (10). Edição de cadastro não conta como interação (IA-111).',
  server: 'Depois de "Recalcular por regras" (recalculado no servidor a partir das mensagens): pontos por dias sem mensagem, queda de ritmo nos últimos 30 dias frente à média mensal e poucas mensagens no total. Sentimento não entra.',
} as const;
/** IA-142: o score local é regra, não previsão de IA. */
export const ORIGEM_REGRA_LOCAL =
  'Regra local: dias desde a última atualização do contato + sentimento; não é previsão de IA';

export function getRiskLevel(score: number): ChurnRisk['riskLevel'] {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}

/**
 * IA-111 — a inatividade é medida pela última MENSAGEM, nunca por
 * `contacts.updated_at` (o cadastro é mutado por qualquer edição, o que
 * "reiniciava" a inatividade sem interação nova). Sem mensagem a lacuna é
 * preservada (`null` + motivo próprio), como no servidor.
 */
export function computeChurnRisk(
  contact: ChurnContact,
  now: Date = new Date(),
  engagement: ContactEngagement = { lastMessageAt: null },
): ChurnRisk {
  const daysSinceLastMessage = engagement.lastMessageAt === null
    ? null
    : Math.max(0, differenceInDays(now, new Date(engagement.lastMessageAt)));
  const daysSinceCreation = Math.max(0, differenceInDays(now, new Date(contact.created_at)));

  let score = 0;
  const reasons: string[] = [];

  // Inactivity factor (max 40 points)
  if (daysSinceLastMessage !== null && daysSinceLastMessage > 30) {
    score += Math.min(40, (daysSinceLastMessage - 30) * 2);
    reasons.push(`${daysSinceLastMessage} dias sem interação`);
  }

  // Sentiment factor (max 30 points)
  // Sentimento canônico (pt-BR) com tradução do legado EN na leitura: antes
  // comparava `=== 'negative'`/`'neutral'` e nunca casava com 'negativo'.
  // Desconhecido (ex.: 'very_positive') não pontua nem ganha motivo — não é
  // lido como negativo por adivinhação.
  const sentiment = normalizeSentiment(contact.ai_sentiment).value;
  if (sentiment === 'negativo') {
    score += 30;
    reasons.push('Sentimento negativo detectado');
  } else if (sentiment === 'neutro') {
    score += 10;
  }

  // New contact with no follow-up (max 20 points)
  if (daysSinceCreation < 7 && (daysSinceLastMessage === null || daysSinceLastMessage > 3)) {
    score += 20;
    reasons.push('Novo contato sem follow-up');
  }

  // Long-term inactive (max 10 points)
  if (daysSinceLastMessage !== null && daysSinceLastMessage > 60) {
    score += 10;
    reasons.push('Inativo por mais de 60 dias');
  }

  score = Math.min(100, score);

  if (daysSinceLastMessage === null && !reasons.includes('Sem histórico de interação registrado')) {
    reasons.push('Sem histórico de interação registrado');
  }
  if (reasons.length === 0) reasons.push('Engajamento regular');

  return {
    contactId: contact.id,
    contactName: contact.name,
    phone: contact.phone,
    riskScore: score,
    riskLevel: getRiskLevel(score),
    daysSinceLastMessage,
    totalMessages: 0,
    sentiment: contact.ai_sentiment,
    reasons,
    origin: 'calculado',
    originDetail: ORIGEM_REGRA_LOCAL,
    originAt: now.toISOString(),
  };
}
