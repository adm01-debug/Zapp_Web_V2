/**
 * Dados simulados do RADAR para as telas de funil, melhoria continua e
 * role-play enquanto o backend dessas frentes nao existe.
 *
 * Ligado por padrao: sem VITE_RADAR_MOCK definida, as telas usam estes dados
 * em vez de chamar uma rota que nao responde. Para apontar ao backend real,
 * defina `VITE_RADAR_MOCK=false` — os hooks passam a fazer o fetch normal.
 *
 * Este arquivo e a unica fonte dos numeros falsos: os hooks so o consomem.
 */
import type { FunnelStage } from './useConversionFunnelAnalysis';
import type { ImprovementGap } from './useContinuousImprovement';
import type {
  RolePlayCharacter,
  RolePlayMessage,
  RolePlaySession,
} from './useRolePlaySimulator';

export function radarMockEnabled(): boolean {
  const v = import.meta.env.VITE_RADAR_MOCK;
  return !(v === 'false' || v === '0');
}

/** Espera artificial para a UI exercitar o estado de carregamento. */
export function mockDelay<T>(value: T, ms = 350): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

export const MOCK_FUNNEL_STAGES: FunnelStage[] = [
  {
    stage: 'lead',
    label: 'Novo lead',
    totalConversations: 420,
    convertedToNext: 318,
    conversionRate: 75.7,
    avgTimeInStageMs: 1000 * 60 * 42,
    topDropOffReason: 'Nao respondeu a primeira mensagem',
  },
  {
    stage: 'diagnostico',
    label: 'Diagnostico',
    totalConversations: 318,
    convertedToNext: 214,
    conversionRate: 67.3,
    avgTimeInStageMs: 1000 * 60 * 90,
    topDropOffReason: 'Cliente parou de responder apos o briefing',
  },
  {
    stage: 'proposta',
    label: 'Proposta',
    totalConversations: 214,
    convertedToNext: 121,
    conversionRate: 56.5,
    avgTimeInStageMs: 1000 * 60 * 60 * 26,
    topDropOffReason: 'Achou o prazo de producao longo',
  },
  {
    stage: 'negociacao',
    label: 'Negociacao',
    totalConversations: 121,
    convertedToNext: 94,
    conversionRate: 77.7,
    avgTimeInStageMs: 1000 * 60 * 60 * 40,
    topDropOffReason: 'Comparou com concorrente no preco',
  },
  {
    stage: 'fechado',
    label: 'Fechado',
    totalConversations: 94,
    convertedToNext: 0,
    conversionRate: 0,
    avgTimeInStageMs: 0,
    topDropOffReason: null,
  },
];

export const MOCK_IMPROVEMENT_GAPS: ImprovementGap[] = [
  {
    gapId: 'gap-prazo',
    area: 'Prazo de producao',
    description:
      'Clientes que perguntam prazo antes do preco convertem 2,1x menos. O prazo de 25 dias uteis nao esta sendo antecipado na primeira resposta.',
    impactScore: 9,
    effortScore: 3,
    priority: 92,
    suggestedAction:
      'Incluir prazo estimado na primeira resposta do RADAR e oferecer producao expressa acima de 500 pecas.',
    expectedUpliftPct: 11.4,
    detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
  },
  {
    gapId: 'gap-briefing',
    area: 'Briefing',
    description:
      'Em 34% das conversas o vendedor pergunta a quantidade antes de entender o evento e a data.',
    impactScore: 7,
    effortScore: 2,
    priority: 81,
    suggestedAction:
      'Fazer o RADAR sugerir as perguntas de evento + data + publico antes de falar de quantidade.',
    expectedUpliftPct: 7.2,
    detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
  },
  {
    gapId: 'gap-followup',
    area: 'Follow-up',
    description:
      'Propostas enviadas sem retorno ficam sem acompanhamento depois de 48h em 41% dos casos.',
    impactScore: 8,
    effortScore: 4,
    priority: 74,
    suggestedAction:
      'Ligar o follow-up automatico a 24h e 72h com conteudo de valor (mockup, referencia).',
    expectedUpliftPct: 9.8,
    detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 52).toISOString(),
  },
  {
    gapId: 'gap-concorrente',
    area: 'Competicao',
    description:
      'Quando o cliente cita concorrente, a resposta nao traz diferencial concreto em 68% dos casos.',
    impactScore: 6,
    effortScore: 3,
    priority: 61,
    suggestedAction:
      'Anexar automaticamente o battlecard do concorrente citado na barra lateral do vendedor.',
    expectedUpliftPct: 5.6,
    detectedAt: new Date(Date.now() - 1000 * 60 * 60 * 74).toISOString(),
  },
];

export const MOCK_CHARACTER_DESCRIPTIONS: Record<RolePlayCharacter, string> = {
  'hr-budget-constrained':
    'RH com orcamento apertado: pergunta preco cedo, reclama do custo e pede desconto.',
  'marketing-deadline-pressure':
    'Marketing com evento marcado: pressa, prazo curto e cobranca por confirmacao.',
  'procurement-skeptical':
    'Compras cetico: questiona qualidade, pede amostra e compara fornecedores.',
  'ceo-time-limited':
    'CEO sem tempo: respostas curtas, quer o resultado e nao quer detalhe.',
  'reseller-price-hunter':
    'Revendedor caçando preco: pede tabela, quantidade alta e margem.',
};

const MOCK_FIRST_REPLIES: Record<RolePlayCharacter, string> = {
  'hr-budget-constrained':
    'Bom dia. Preciso de brindes para 300 pessoas, mas nosso orcamento esta curto. Quanto sai?',
  'marketing-deadline-pressure':
    'Oi! Tenho um evento dia 12 e ainda nao fechei os brindes. Voces entregam ate la?',
  'procurement-skeptical':
    'Antes de falar de preco: como funciona a garantia? Ja tivemos problema com impressao borrada.',
  'ceo-time-limited':
    'Direto ao ponto: voces fazem caneca com logo para 1000 unidades? Preco e prazo.',
  'reseller-price-hunter':
    'Trabalho com revenda. Preciso de tabela para 5000 pecas e saber qual a margem.',
};

export function mockStartRolePlay(character: RolePlayCharacter): RolePlaySession {
  const now = new Date().toISOString();
  const buyer: RolePlayMessage = {
    role: 'buyer',
    text: MOCK_FIRST_REPLIES[character],
    timestamp: now,
  };
  return {
    sessionId: `mock-${character}-${Date.now()}`,
    character,
    characterDescription: MOCK_CHARACTER_DESCRIPTIONS[character],
    messages: [buyer],
    radarHints: [
      'Descubra o evento e a data antes de falar de preco.',
      'Pergunte quantidade e prazo de entrega nesta primeira resposta.',
    ],
    startedAt: now,
    endedAt: null,
    score: null,
  };
}

export function mockRolePlayReply(session: RolePlaySession, vendorText: string): RolePlaySession {
  const buyerReplies = [
    'Entendi. E se eu fechar em 48h, consegue melhorar o valor?',
    'Preciso mesmo para antes do dia 12. Tem como garantir?',
    'Achei um pouco caro comparado ao que vi. Qual o diferencial de voces?',
    'Ok. Manda a proposta por escrito com prazo e forma de pagamento.',
    'Antes de decidir preciso ver como fica a arte na peca.',
  ];
  const turno = session.messages.filter((m) => m.role === 'vendor').length;
  return {
    ...session,
    messages: [
      ...session.messages,
      { role: 'vendor', text: vendorText, timestamp: new Date().toISOString() },
      {
        role: 'buyer',
        text: buyerReplies[turno % buyerReplies.length],
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

export function mockEndRolePlay(session: RolePlaySession): RolePlaySession {
  const vendorMsgs = session.messages.filter((m) => m.role === 'vendor').length;
  return {
    ...session,
    endedAt: new Date().toISOString(),
    score: Math.min(100, 55 + vendorMsgs * 9),
  };
}
