import type { LucideIcon } from 'lucide-react';
import { BadgeDollarSign, MousePointerClick, RefreshCw, Users, Search, Building2 } from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Tipos                                                              */
/* ------------------------------------------------------------------ */

export type PillTone = 'success' | 'danger' | 'warning' | 'info' | 'violet' | 'muted';
export type TileColor = 'blue' | 'red' | 'green' | 'violet' | 'amber';

export const CAMPAIGN_STATUS: Record<string, { label: string; tone: PillTone }> = {
  draft: { label: 'Rascunho', tone: 'muted' },
  scheduled: { label: 'Agendada', tone: 'violet' },
  sending: { label: 'Em andamento', tone: 'info' },
  paused: { label: 'Pausada', tone: 'warning' },
  completed: { label: 'Concluída', tone: 'success' },
  cancelled: { label: 'Cancelada', tone: 'danger' },
};

export const RECIPIENT_STATUS: Record<string, { label: string; tone: PillTone }> = {
  pending: { label: 'Na fila', tone: 'muted' },
  sending: { label: 'Enviando', tone: 'info' },
  sent: { label: 'Enviada', tone: 'info' },
  delivered: { label: 'Entregue', tone: 'success' },
  failed: { label: 'Falha', tone: 'danger' },
  outcome_unknown: { label: 'Confirmação pendente', tone: 'warning' },
  skipped: { label: 'Suprimido', tone: 'muted' },
  cancelled: { label: 'Cancelado', tone: 'muted' },
};

/**
 * V25 — cada objetivo carrega um ícone. Os campos são aditivos: `TalkXOverview`
 * e `TalkXSegments` continuam lendo só `value`/`label`.
 * X124 — a descrição curta é o texto que o select do passo 1 mostra sob o
 * rótulo e que a revisão exibe na linha "Objetivo" (T09-012: "Vendas ·
 * Gerar mais vendas e conversões").
 */
export const OBJECTIVES: { value: string; label: string; icon: LucideIcon; description: string }[] = [
  { value: 'vendas', label: 'Vendas', icon: BadgeDollarSign, description: 'Gerar mais vendas e conversões' },
  { value: 'engajamento', label: 'Engajamento', icon: MousePointerClick, description: 'Aumentar interação e respostas dos contatos' },
  { value: 'reativacao', label: 'Reativação', icon: RefreshCw, description: 'Trazer de volta clientes inativos' },
  { value: 'relacionamento', label: 'Relacionamento', icon: Users, description: 'Fortalecer o relacionamento com a base' },
  { value: 'pesquisa', label: 'Pesquisa', icon: Search, description: 'Coletar opiniões e feedbacks' },
  { value: 'institucional', label: 'Institucional', icon: Building2, description: 'Comunicar avisos e novidades da empresa' },
];

/** Perfis de velocidade → intervalo entre envios (segundos). Digitação fica com o editor. */
export const SPEED_PROFILES = [
  { value: 'slow', label: 'Lenta (mais segura)', interval: [15, 30] as [number, number] },
  { value: 'moderate', label: 'Moderada (recomendado)', interval: [8, 20] as [number, number] },
  { value: 'fast', label: 'Rápida', interval: [3, 8] as [number, number] },
] as const;

export const SUPPRESSION_ORIGIN: Record<string, { label: string; tone: PillTone }> = {
  manual: { label: 'Bloqueio manual', tone: 'warning' },
  optout: { label: 'Opt-out solicitado', tone: 'danger' },
  system: { label: 'Número inválido', tone: 'muted' },
  lgpd: { label: 'LGPD', tone: 'violet' },
  list: { label: 'Sem permissão comercial', tone: 'info' },
  auto_optout: { label: 'Opt-out automático', tone: 'danger' },
};

export const TEMPLATE_CATEGORIES = [
  'boas-vindas', 'vendas', 'promocao', 'follow-up', 'pos-venda', 'reativacao', 'catalogo', 'sazonal', 'financeiro', 'geral',
] as const;

export const TEMPLATE_STATUS: Record<string, { label: string; tone: PillTone }> = {
  draft: { label: 'Rascunho', tone: 'muted' },
  review: { label: 'Em revisão', tone: 'warning' },
  approved: { label: 'Aprovado', tone: 'success' },
};

/**
 * X087 — catálogo de variáveis do Talk X. Tem de bater com o conjunto que o motor
 * realmente resolve (`supabase/functions/_shared/messaging/personalize.ts:94-95`, reserved
 * keys): `telefone` (telefone do contato) e `data` (mesma data de `data_atual`) resolvem
 * no envio, então o editor não pode acusá-las como desconhecidas.
 */
export const VARIABLE_KEYS = ['{{nome}}', '{{nome_completo}}', '{{apelido}}', '{{empresa}}', '{{saudacao}}', '{{vendedor}}', '{{data_atual}}', '{{data}}', '{{telefone}}', '{{link}}'] as const;

/**
 * A15 — Canal. O motor do Talk X envia só por WhatsApp, então o canal real é um
 * só: a coluna e o filtro existem com esse valor (campanha por e-mail não faz
 * parte do plano). Fonte das opções do select "Todos os canais" da Visão geral.
 */
export const TALKX_CHANNELS: { value: string; label: string }[] = [
  { value: 'whatsapp', label: 'WhatsApp' },
];

/** X082 — Dicas do dia exibidas no TipCard. Troca por dia (índice = dias desde
 *  a época + offset manual do usuário). A seta "›" avança o offset em +1. */
export const TIPS: string[] = [
  'Segmentar por ramo ajuda a direcionar a mensagem ao público certo.',
  'Enviar no horário de pico aumenta as taxas de abertura e resposta.',
  'Personalize com {{nome}} para aumentar o engajamento da campanha.',
  'Campanhas de reativação têm melhor resultado entre 30 e 60 dias após inatividade.',
  'Use o objetivo correto — ele define o tom e ajuda a medir o sucesso.',
  'Teste a mensagem com um segmento pequeno antes de enviar para toda a base.',
  'Contatos com opt-out são suprimidos automaticamente — mantenha a lista limpa.',
  'Mensagens curtas e diretas têm maior taxa de leitura no WhatsApp.',
  'Dicas de horário: evite enviar após as 20 h para não gerar reclamações.',
  'Campanha com imagem impacta mais — use uma arte de qualidade.',
];
