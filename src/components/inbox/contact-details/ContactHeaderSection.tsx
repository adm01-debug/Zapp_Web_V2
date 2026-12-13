import { useState, lazy, Suspense } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Briefcase, Crown, Star, Calendar } from 'lucide-react';
import { CompanyLogo } from '@/components/contacts/CompanyLogo';
import { motion, useReducedMotion } from 'framer-motion';
import { format, isValid } from 'date-fns';
import { cn } from '@/lib/utils';
import { normalizeOperationalPriority, normalizeSentiment, type OperationalPriority, type Sentiment } from '@/lib/ai-vocabulary';
import { useContactStats, type ContactStats } from '@/hooks/crm/useContactStats';
import { engagementScore, engagementLevel } from '@/lib/engagementScore';
import { getInitials } from '@/lib/formatters';
import { EnrichedContactData } from '@/hooks/crm/useContactEnrichedData';
import { ImagePreview } from '../ImagePreview';
import { useExternalContact360 } from '@/hooks/crm/useExternalContact360';
import { useConversationActions } from '@/hooks/chat/useConversationActions';
import { useCRMIntegrationEnabled } from '@/hooks/system/useCRMIntegrationEnabled';
import type { Conversation } from '@/types/chat';
import { CompactContactHeader } from './CompactContactHeader';
import { ContactPresenceIndicator } from '../chat/ContactPresenceIndicator';
import type { ContactPresenceFields } from '../chat/contactPresence';
import { ContactActionButtons } from './ContactActionButtons';
import { CONTACT_TYPE_CONFIG } from '@/components/contacts/contactTypeConfig';
import { AnalysisBadges } from '../AnalysisBadges';
import { BusinessHoursBadge } from '../BusinessHoursBadge';

// Rótulo e cor do SENTIMENTO canônico (pt-BR). O valor cru passa antes por
// normalizeSentiment, que traduz o legado em inglês e devolve `value: null`
// para o que não tem rótulo — daí o chip fica oculto, nunca um sentimento
// inventado. Tinta e fundo saem de tokens: o `--success` já é o par de TEXTO
// (L27 no claro); âmbar e vermelho usam `--warning-text`/`--destructive-text`,
// o par AA da etapa 80/E.3, porque `--warning`/`--destructive` crus não passam
// 4,5:1 sobre a própria tinta clara.
const SENTIMENT_CHIP: Record<Sentiment, { label: string; color: string }> = {
  positivo: { label: 'Positivo', color: 'bg-success/15 text-success border-success/40' },
  neutro: { label: 'Neutro', color: 'bg-warning/15 text-[hsl(var(--warning-text))] border-warning/40' },
  negativo: { label: 'Negativo', color: 'bg-destructive/15 text-[hsl(var(--destructive-text))] border-destructive/40' },
  critico: { label: 'Crítico', color: 'bg-destructive/15 text-[hsl(var(--destructive-text))] border-destructive/40' },
};

// Rótulos da prioridade operacional canônica (EN). O valor cru passa por
// normalizeOperationalPriority: o legado pt-BR que as funções de análise
// gravam ('alta'/'media'/'baixa') vira a escala do front e 'normal' vira
// 'medium' — sem isso o selo nunca aparecia com o dado em português.
const priorityConfig: Record<OperationalPriority, { label: string; color: string }> = {
  urgent: { label: 'Prioridade urgente', color: 'bg-destructive/15 text-destructive border-destructive/40' },
  high: { label: 'Alta prioridade', color: 'bg-destructive/15 text-destructive border-destructive/40' },
  medium: { label: 'Prioridade média', color: 'bg-warning/15 text-warning border-warning/40' },
  low: { label: 'Prioridade baixa', color: 'bg-muted text-muted-foreground border-transparent' },
};

// Rótulo e cor dos 6 tipos canônicos vêm de src/components/contacts/contactTypeConfig.tsx;
// os aliases em inglês (legado de importações antigas) usam tokens.
const LEGACY_TYPE_BADGES: Record<string, { label: string; color: string }> = {
  customer: { label: 'Cliente', color: 'bg-primary/15 text-primary border-primary/40' },
  supplier: { label: 'Fornecedor', color: 'bg-warning/15 text-warning border-warning/40' },
  employee: { label: 'Colaborador', color: 'bg-success/15 text-success border-success/40' },
};
const getContactTypeBadge = (type: string) => {
  const canonical = CONTACT_TYPE_CONFIG[type];
  if (canonical) return { label: canonical.label, color: canonical.badgeClass };
  return LEGACY_TYPE_BADGES[type] ?? { label: type, color: 'bg-muted text-foreground border-transparent' };
};

interface ContactHeaderSectionProps {
  contact: { id: string; name: string; phone: string; avatar?: string; email?: string; tags?: string[] | null };
  enrichedData: EnrichedContactData | null | undefined;
  conversation?: Conversation;
  onQuickAction?: (action: string) => void;
  isCompact?: boolean;
  hasExpandedSections?: boolean;
  onCollapseAll?: () => void;
  /** Tags vivas do contato. O painel de detalhes não passa mais esta prop (a
   *  função de tags de contato saiu do app em 12/10); quando ausente, o selo
   *  VIP cai em `contact.tags` (legado) — ponto do cartão TG-A. */
  tags?: string[] | null;
  /** Estado de bloqueio do banco (`contacts.blocked_at`): muda o rótulo da ação. */
  isContactBlocked?: boolean;
  /** Estatísticas reais do contato (`useContactStats`): o anel de engajamento sai delas.
   *  Ausente/null → sem pontuação, em vez de inventar 50/100. */
  contactStats?: ContactStats | null;
}

export function ContactHeaderSection({ contact, enrichedData, conversation, onQuickAction, isCompact = false, hasExpandedSections = false, onCollapseAll, tags, isContactBlocked = false, contactStats }: ContactHeaderSectionProps) {
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);
  const crmIntegrationEnabled = useCRMIntegrationEnabled();
  const reduzido = useReducedMotion() ?? false;

  const { isFavorite, favoriteContact, unfavoriteContact } = useConversationActions();
  const isFav = isFavorite(contact.id);
  const toggleFavorite = () => { if (isFav) { unfavoriteContact(contact.id); } else { favoriteContact(contact.id); } };

  const { data: crmData } = useExternalContact360(crmIntegrationEnabled ? contact.id : undefined);
  const crmContact = crmData?.found ? crmData.contact : null;
  const crmCompany = crmData?.found ? crmData.company : null;
  // O selo VIP ainda deriva da tag 'VIP' da tabela de contatos (legado). A
  // escrita dessa tag saiu do app em 12/10 (useContactQuickActions não grava
  // mais etiquetas); o selo por etiqueta deve sumir quando a coluna dedicada
  // `is_vip` entrar — ponto do cartão TG-A (decisão D-T2).
  const isVip = (tags ?? contact.tags ?? []).some((t) => t.toLowerCase() === 'vip');
  const firstName = contact.name.trim().split(/\s+/)[0] || 'Sem nome';
  // Mesmo apelido (contacts.nickname) que a lista de conversas usa como nome
  // exibido (VirtualizedRealtimeList) — sem isso o mesmo contato mostrava um
  // nome na lista e outro aqui no painel de detalhes, lado a lado na mesma tela.
  const displayName = enrichedData?.nickname?.trim() || firstName;
  const nomeTratamentoRaw = crmContact?.nome_tratamento?.trim() || crmContact?.apelido?.trim();
  // Não repete a legenda quando ela é igual ao nome já exibido no título
  // (comum: quem cadastra o apelido local copia o que o CRM já mostrava).
  // localeCompare com sensitivity:'base' ignora acento/case (ex.: "Jose" vs
  // "JOSÉ") — CRM e Zapp acentuam nomes de forma inconsistente entre si
  // (auditoria 2026-09-26: 22% vs 46% dos nomes comuns testados), então um
  // simples toLowerCase() deixava a legenda duplicada visualmente.
  const nomeTratamento =
    nomeTratamentoRaw && nomeTratamentoRaw.localeCompare(displayName, 'pt-BR', { sensitivity: 'base' }) !== 0
      ? nomeTratamentoRaw
      : null;
  const companyName = crmCompany?.nome_fantasia ?? enrichedData?.company;

  const sentiment = normalizeSentiment(enrichedData?.ai_sentiment);
  const priority = normalizeOperationalPriority(enrichedData?.ai_priority);
  const contactType = enrichedData?.contact_type;
  // Selo só para prioridade alta/urgente. Ausente/desconhecido → null (nunca
  // 'não classificado' apresentado como prioridade alta).
  const priorityLevel = priority.value;
  const priorityBadge =
    priorityLevel === 'high' || priorityLevel === 'urgent' ? priorityConfig[priorityLevel] : null;

  // Engajamento REAL: o cálculo anterior partia de 50 fixo e somava bônus de
  // sentimento/prioridade/empresa (e um `contactType === 'customer'` que nunca casa
  // com os tipos oficiais cliente/fornecedor). Todo contato aparecia
  // "Engajamento Médio 50/100" sem nenhum dado de conversa. `engagementScore`
  // mede mensagens, conversas, velocidade de resposta e CSAT; sem histórico
  // devolve null e o cabeçalho NÃO mostra pontuação.
  const engajamento = engagementScore(contactStats);

  // Anel SVG: usa tokens do tema (decorativo, sem requisito de contraste de texto).
  const getScoreColor = (s: number) => s >= 80 ? 'hsl(var(--success))' : s >= 50 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))';
  // Badge com número: L reduzido para garantir ≥ 4.5:1 com texto branco (WCAG 1.4.3).
  // Os tokens brutos falham: --warning 38 92% 50% → ~2.1:1; --success 160 70% 42% → ~3.8:1;
  // --destructive 0 84% 60% → ~3.6:1. Ajuste só no badge, sem tocar tokens globais.
  const getScoreBadgeBg = (s: number) => s >= 80 ? 'hsl(160 70% 28%)' : s >= 50 ? 'hsl(38 90% 32%)' : 'hsl(0 84% 48%)';

  if (isCompact) {
    return <CompactContactHeader contact={contact} isVip={isVip} companyName={companyName ?? undefined} firstName={displayName} />;
  }

  return (
    <>
      <motion.div data-testid="contact-header-section" initial={reduzido ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
        className="p-4 border-b border-border">
        <div className="flex items-start gap-3">
          {/* Avatar with engagement ring */}
          <div className="relative shrink-0">
            <div className="relative inline-block">
              <svg className="absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] -rotate-90" viewBox="0 0 108 108">
                <circle cx="54" cy="54" r="50" fill="none" stroke="hsl(var(--muted))" strokeWidth="2.5" opacity="0.3" />
                {engajamento !== null && (
                  <motion.circle cx="54" cy="54" r="50" fill="none" stroke={getScoreColor(engajamento)} strokeWidth="2.5" strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 50} initial={{ strokeDashoffset: 2 * Math.PI * 50 }}
                    animate={{ strokeDashoffset: ((100 - engajamento) / 100) * 2 * Math.PI * 50 }} transition={{ duration: 1, ease: 'easeOut' }} />
                )}
              </svg>
              <Avatar data-testid="contact-avatar" className="w-[72px] h-[72px] ring-2 ring-background cursor-pointer hover:ring-primary/50 transition-all"
                onClick={() => contact.avatar && setShowAvatarPreview(true)}>
                <AvatarImage src={contact.avatar} alt={contact.name || 'Avatar'} />
                <AvatarFallback data-testid="contact-avatar-initials" className="bg-primary/10 text-primary text-xl font-semibold">
                  {getInitials(contact.name)}
                </AvatarFallback>
              </Avatar>
              {engajamento !== null && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div data-testid="contact-engagement-badge" className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full flex items-center justify-center text-3xs font-bold ring-2 ring-background"
                        style={{ backgroundColor: getScoreBadgeBg(engajamento), color: 'white' }}>
                        {engajamento}
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>Engajamento: {engagementLevel(engajamento)} ({engajamento}/100)</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {crmCompany?.logo_url && (
                <img src={crmCompany.logo_url} alt={crmCompany.nome_fantasia || ''}
                  className="absolute -top-1 -left-1 w-8 h-8 rounded-md object-contain bg-background border border-border/30 ring-2 ring-background" />
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0 pt-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <h4 className="font-bold text-lg text-foreground leading-tight truncate">{displayName}</h4>
              <button type="button" onClick={toggleFavorite} data-testid="contact-favorite-toggle"
                aria-label={isFav ? 'Remover dos favoritos' : 'Favoritar contato'} className="shrink-0 -m-1 p-1">
                <Star className={cn('w-4 h-4 transition-colors', isFav ? 'fill-warning text-warning' : 'text-muted-foreground hover:text-warning')} />
              </button>
            </div>

            {companyName && (
              <div className="text-[15px] text-muted-foreground flex items-center gap-1 mt-0.5">
                <CompanyLogo logoUrl={crmCompany?.logo_url} companyName={crmCompany?.nome_fantasia} fallbackCompanyName={companyName} size="sm" className="rounded-full" />
                <span className="truncate min-w-0 flex-1">{companyName}</span>
              </div>
            )}
            {nomeTratamento && <p className="text-3xs text-primary/70 italic mt-0.5 truncate">"{nomeTratamento}"</p>}
            {enrichedData?.job_title && (
              <p className={companyName
                ? 'text-3xs text-muted-foreground truncate mt-0.5'
                : 'text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5'}>
                {!companyName && <Briefcase className="w-3 h-3 shrink-0" />}{enrichedData.job_title}
              </p>
            )}

            {conversation?.updatedAt && isValid(conversation.updatedAt) && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground mt-1 w-fit">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />{format(conversation.updatedAt, 'dd/MM/yyyy')}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>Último contato</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            {/* Presença REAL do contato. Mesma fonte e mesmo limiar do cabeçalho
                do chat (ContactPresenceIndicator: "Online" só com online recente
                até 2 min; "Visto por último há X" com last_seen_at). Sem sinal,
                não desenha linha nenhuma — nunca afirma o que não sabe. */}
            {conversation?.contact && (
              <ContactPresenceIndicator
                contact={conversation.contact as ContactPresenceFields}
                hideWhenUnknown
                className="text-[13px] text-muted-foreground mt-1 w-fit"
              />
            )}
          </div>
        </div>

        {/* Chips do contato */}
        <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
          {contactType && (
            <Badge variant="outline" className={`h-6 px-2.5 rounded-full text-xs font-semibold ${getContactTypeBadge(contactType).color}`}>
              {getContactTypeBadge(contactType).label}
            </Badge>
          )}
          {isVip && (
            <Badge variant="outline" className="h-6 px-2.5 rounded-full text-xs font-semibold bg-warning/15 text-warning border-warning/40">
              <Crown className="w-3 h-3 mr-1" />VIP
            </Badge>
          )}
          {priorityBadge && (
            <Badge variant="outline" className={`h-6 px-2.5 rounded-full text-xs font-semibold ${priorityBadge.color}`}>{priorityBadge.label}</Badge>
          )}
          {sentiment.value && (
            <Badge
              variant="outline"
              data-testid="contact-sentiment-chip"
              className={`h-6 px-2.5 rounded-full text-xs font-semibold ${SENTIMENT_CHIP[sentiment.value].color}`}
            >
              {SENTIMENT_CHIP[sentiment.value].label}
            </Badge>
          )}
          {/* Sentimento/urgência da ÚLTIMA ANÁLISE de IA da conversa — fonte
              diferente do sentimento do contato acima (esse vem do cadastro).
              O componente e o hook `useLatestAnalysis` existiam sem nenhuma
              tela. */}
          <TooltipProvider>
            <AnalysisBadges contactId={contact.id} compact />
            {/* Fora do horário de atendimento da instância que atende a conversa. */}
            <BusinessHoursBadge connectionId={conversation?.contact?.whatsapp_connection_id} />
          </TooltipProvider>
        </div>

        <ContactActionButtons
          contact={contact} conversation={conversation}
          hasExpandedSections={hasExpandedSections} onCollapseAll={onCollapseAll}
          onQuickAction={onQuickAction}
          onStartCall={() => {}}
          isContactBlocked={isContactBlocked}
        />
      </motion.div>

      {showAvatarPreview && contact.avatar && (
        <ImagePreview src={contact.avatar} alt={contact.name} onClose={() => setShowAvatarPreview(false)} />
      )}
    </>
  );
}
