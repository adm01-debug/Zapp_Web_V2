/**
 * RadarPhase8to15Panel — painel de integração RADAR fases 8-15 (CV-071 a CV-150).
 *
 * Orquestra todos os hooks de Fases 8-15 e exibe os cards/banners relevantes
 * no contexto da conversa ativa.
 */
import { useObjectionHandler } from '@/hooks/copilot/useObjectionHandler';
import { useDiscountGuardrail } from '@/hooks/copilot/useDiscountGuardrail';
import { useLossRiskDetector } from '@/hooks/copilot/useLossRiskDetector';
import { useDeadlineCalculator } from '@/hooks/copilot/useDeadlineCalculator';
import { useQuoteDraft } from '@/hooks/copilot/useQuoteDraft';
import { useUpsellSuggestion } from '@/hooks/copilot/useUpsellSuggestion';
import { useLeadThermometer } from '@/hooks/copilot/useLeadThermometer';
import { usePurchaseSignals } from '@/hooks/copilot/usePurchaseSignals';
// CV-073 / CV-077 / CV-093 — cards que viviam só nos paineis Phase8/Phase10,
// nunca montados. Trazidos para cá para não ficarem fora da tela.
import { useBattleCard } from '@/hooks/copilot/useBattleCard';
import { useStallDetector } from '@/hooks/copilot/useStallDetector';
import { useSpeedToLead } from '@/hooks/copilot/useSpeedToLead';
import { useCoachingTip } from '@/hooks/copilot/useCoachingTip';
import { useGuardrails } from '@/hooks/copilot/useGuardrails';
import { useProductRecommendation } from '@/hooks/copilot/useProductRecommendation';
// CV-094 / CV-095 / CV-096 — follow-up e script de primeira resposta, feitos
// junto das Fases 8-15 mas nunca montados em nenhum painel.
import { useFirstResponseScript } from '@/hooks/copilot/useFirstResponseScript';
import { useFollowUpTiming } from '@/hooks/copilot/useFollowUpTiming';
import { useFollowUpContent } from '@/hooks/copilot/useFollowUpContent';
// CV-102 / CV-117 / CV-121 — análise de tom, verificação de viés e supervisor
// de insights, feitos junto das Fases 8-15 mas nunca montados em nenhum painel.
import { useAudioTone } from '@/hooks/copilot/useAudioTone';
import { useBiasChecker } from '@/hooks/copilot/useBiasChecker';
import { useCopilotSupervisor, type CopilotInsight } from '@/hooks/copilot/useCopilotSupervisor';
// CV-084 / CV-116 — guarda de negociação e urgência honesta, feitos junto das
// Fases 8-15 mas nunca montados em nenhum painel.
import { useNegotiationGuard } from '@/hooks/copilot/useNegotiationGuard';
import { useHonestUrgency } from '@/hooks/copilot/useHonestUrgency';
import { useTradeOffer } from '@/hooks/copilot/useTradeOffer';
import { useMinQuantityAlternative } from '@/hooks/copilot/useMinQuantityAlternative';
import { useFreightEstimate } from '@/hooks/copilot/useFreightEstimate';
import { useContactCrmAttributes } from '@/hooks/crm/useContactCrmAttributes';

import { ObjectionHandlerCard } from './ObjectionHandlerCard';
import { DiscountGuardrailBanner } from './DiscountGuardrailBanner';
import { DeadlineCalcCard } from './DeadlineCalcCard';
import { QuoteDraftCard } from './QuoteDraftCard';
import { UpsellCard } from './UpsellCard';
import { LeadThermometerBadge } from './LeadThermometerBadge';
import { PurchaseSignalAlert } from './PurchaseSignalAlert';
import { CoachingTipBanner } from './CoachingTipBanner';
import { ProductRecommendationCard } from './ProductRecommendationCard';
// IA-151 — briefing comercial extraido da conversa (sob demanda, custa IA).
import { BriefingComercialCard } from './BriefingComercialCard';
import { useBriefingComercial } from '@/hooks/copilot/useBriefingComercial';

import { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Ear, Flame, Handshake, MessageCircle, MessageSquareWarning, Package, Scale, Shield, ShieldAlert, Target, Truck, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

interface RadarPhase8to15PanelProps {
  lastClientMessage: string;
  draftText: string;
  onInsertText: (text: string) => void;
  daysSinceLastContact?: number;
  eventDate?: Date;
  productType?: string;
  quoteDraftItems?: Array<{ description: string; quantity: number; unitPrice: number }>;
  clientName?: string;
  /** Minutos desde a última mensagem da conversa (CV-077: estagnação). */
  minutesSinceLastMessage?: number;
  /** Data/hora da primeira mensagem do cliente (CV-093: speed-to-lead). */
  firstClientMessageAt?: Date | string | null;
  /** Data/hora da última mensagem do atendente (CV-093: speed-to-lead). */
  lastAgentMessageAt?: Date | string | null;
  /** CV-139 — contato da conversa; habilita "Sugerir tratamento ao catálogo" na objeção. */
  contactId?: string;
  /** CV-094/096 — histórico recente da conversa (script de 1ª resposta e follow-up). */
  messages?: Array<{ content: string; sender: string }>;
  /** CV-094 — true quando esta é a primeira mensagem do cliente na conversa. */
  isFirstMessage?: boolean;
  className?: string;
}

export function RadarPhase8to15Panel({
  lastClientMessage,
  draftText,
  onInsertText,
  daysSinceLastContact = 0,
  eventDate,
  productType = '',
  quoteDraftItems = [],
  clientName = '',
  minutesSinceLastMessage,
  firstClientMessageAt,
  lastAgentMessageAt,
  contactId,
  messages = [],
  isFirstMessage = false,
  className,
}: RadarPhase8to15PanelProps) {
  const [objectionDismissed, setObjectionDismissed] = useState(false);
  const [guardrailDismissed, setGuardrailDismissed] = useState(false);
  const [coachingDismissed, setCoachingDismissed] = useState(false);
  const [stallDismissed, setStallDismissed] = useState(false);

  const objection = useObjectionHandler({ clientText: lastClientMessage });
  const discountGuard = useDiscountGuardrail({ draftText });
  const lossRisk = useLossRiskDetector({ clientText: lastClientMessage, daysSinceLastContact });
  const deadline = useDeadlineCalculator({
    eventDate: eventDate ?? null,
    productType,
    today: new Date(),
  });
  const quoteDraft = useQuoteDraft({
    clientName,
    items: quoteDraftItems,
    deliveryDays: eventDate ? deadline.productionDays : undefined,
    now: Date.now(), // eslint-disable-line react-hooks/purity
  });
  const upsell = useUpsellSuggestion({ productMentioned: productType || null });
  const thermometer = useLeadThermometer({
    messages: lastClientMessage ? [{ content: lastClientMessage, sender: 'contact' }] : [],
  });
  const purchaseSignals = usePurchaseSignals({ clientText: lastClientMessage });
  const coachingTips = useCoachingTip({ draftText });
  const guardrailViolations = useGuardrails({ draftText });
  const battleCard = useBattleCard({ clientText: lastClientMessage });
  const stall = useStallDetector({ lastClientMessage, minutesSinceLastMessage });
  const speedToLead = useSpeedToLead({ firstClientMessageAt, lastAgentMessageAt });
  const firstResponse = useFirstResponseScript({ isFirstMessage, contactName: clientName || undefined });
  const followUpTiming = useFollowUpTiming({ lastClientMessage, leadTemperature: thermometer.temperature });
  const followUpContent = useFollowUpContent({ messages, contactName: clientName || undefined, daysSinceContact: daysSinceLastContact });
  const showFollowUp = !isFirstMessage && daysSinceLastContact >= 1;
  const audioTone = useAudioTone({ transcribedText: lastClientMessage });
  const biasCheck = useBiasChecker({ text: draftText });
  const supervisorInsights = useMemo<CopilotInsight[]>(() => {
    const list: CopilotInsight[] = [];
    if (lossRisk.level === 'high') list.push({ source: 'loss_risk', priority: 'critical', message: 'Risco de perda alto nesta conversa.' });
    if (objection.detected) list.push({ source: 'objection', priority: 'high', message: 'Objeção do cliente aguardando resposta.' });
    if (speedToLead && speedToLead.urgency === 'critical') list.push({ source: 'speed_to_lead', priority: 'critical', message: 'Atendente demorando para responder ao lead.' });
    if (guardrailViolations.length > 0) list.push({ source: 'guardrail', priority: 'high', message: 'Violação de guardrail no rascunho.' });
    if (discountGuard.detected) list.push({ source: 'discount_guardrail', priority: 'medium', message: 'Desconto sendo oferecido sem alternativa de valor.' });
    if (purchaseSignals.length > 0) list.push({ source: 'purchase_signal', priority: 'medium', message: 'Sinais de compra detectados.' });
    if (eventDate && deadline.feasibility !== 'ok') list.push({ source: 'deadline', priority: deadline.feasibility === 'impossible' ? 'critical' : 'medium', message: 'Prazo de entrega apertado ou inviável.' });
    return list;
  }, [lossRisk, objection, speedToLead, guardrailViolations, discountGuard, purchaseSignals, eventDate, deadline]);
  const supervisor = useCopilotSupervisor({ insights: supervisorInsights });
  const negotiationGuard = useNegotiationGuard({
    sellerMessages: messages.filter((m) => m.sender !== 'contact'),
    clientMessages: messages.filter((m) => m.sender === 'contact'),
  });
  const honestUrgency = useHonestUrgency({
    daysUntilEvent: deadline.daysUntilEvent,
    productionDays: deadline.productionDays,
  });
  const tradeOffer = useTradeOffer({ clientText: lastClientMessage });
  const minQtyAlternative = useMinQuantityAlternative({ lastClientMessage });
  const crmAttributes = useContactCrmAttributes(contactId);
  const freightEstimate = useFreightEstimate({ stateCode: crmAttributes.data?.state ?? null });
  // CV-105 — recomendação por IA. Fica sob demanda de propósito: cada clique é
  // uma chamada de edge paga, então o card só pede o payload quando o atendente
  // aperta. O gatilho é a última mensagem do cliente, a mesma fonte do resto
  // deste painel.
  const produto = useProductRecommendation();
  const pedirRecomendacao = useCallback(() => {
    if (!lastClientMessage) return;
    void produto.recommend({
      messages: [{ content: lastClientMessage, sender: 'contact' }],
      context: clientName || undefined,
    });
  }, [clientName, lastClientMessage, produto]);

  // IA-151 — o briefing tambem so existe sob demanda; o payload e o historico
  // que o painel ja recebe (sem inventar mensagem que nao foi dita).
  const briefingComercial = useBriefingComercial();
  const pedirBriefing = useCallback(() => {
    if (!lastClientMessage) return;
    void briefingComercial.gerar({
      messages: (messages ?? []).length > 0
        ? messages!.map((m) => ({ content: m.content, sender: m.sender }))
        : [{ content: lastClientMessage, sender: 'contact' }],
    });
  }, [briefingComercial, lastClientMessage, messages]);

  // CV-105 e o termometro so dependem de haver mensagem do cliente. Antes, o
  // portao abaixo escondia o painel inteiro quando nenhum card de REGRA tinha
  // disparado — e o bloco do termometro, escrito para aparecer com qualquer
  // mensagem do cliente, nunca chegava a tela. Com a recomendacao sob demanda,
  // esconder o painel tambem deixaria o atendente sem como pedi-la.
  const hasContent =
    Boolean(lastClientMessage) ||
    (objection.detected && !objectionDismissed) ||
    (discountGuard.detected && !guardrailDismissed) ||
    lossRisk.level !== 'low' ||
    (eventDate !== undefined) ||
    quoteDraft.ready ||
    upsell.length > 0 ||
    purchaseSignals.length > 0 ||
    (coachingTips.length > 0 && !coachingDismissed) ||
    guardrailViolations.length > 0 ||
    Boolean(firstResponse) ||
    showFollowUp ||
    (audioTone !== null && audioTone.tone !== 'neutral') ||
    biasCheck.hasIssues ||
    supervisor.totalInsights > 1 ||
    negotiationGuard.alert ||
    honestUrgency.hasRealUrgency ||
    tradeOffer.triggered ||
    minQtyAlternative !== null ||
    freightEstimate.available;

  if (!hasContent) return null;

  return (
    <div className={cn('space-y-2', className)}>
      {/* Speed-to-lead (CV-093) — o relógio corre contra o atendente, então vem
          antes de tudo: é o único card que perde valor se lido tarde. */}
      {speedToLead && speedToLead.urgency !== 'ok' && (
        <div
          className={cn(
            'rounded-lg border p-2.5',
            speedToLead.urgency === 'critical'
              ? 'border-red-500/30 bg-red-50/50 dark:bg-red-900/10'
              : 'border-amber-500/30 bg-amber-50/50 dark:bg-amber-900/10',
          )}
        >
          <div className="flex items-center gap-1.5">
            <Zap className={cn('w-3.5 h-3.5 shrink-0',
              speedToLead.urgency === 'critical' ? 'text-red-500' : 'text-amber-500')} />
            <span className="text-xs font-medium text-foreground/80">{speedToLead.alertMessage}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{speedToLead.actionHint}</p>
        </div>
      )}

      {/* Supervisor do copiloto (CV-121) — só aparece quando há mais de 1 insight
          competindo por atenção; com 1 só, o card individual abaixo já basta. */}
      {supervisor.totalInsights > 1 && (
        <div className="rounded-lg border border-slate-500/30 bg-slate-50/50 dark:bg-slate-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 shrink-0 text-slate-500" />
            <span className="text-xs font-medium text-foreground/80">
              Prioridades agora ({supervisor.totalInsights} sinais ativos)
            </span>
          </div>
          <ul className="mt-1 space-y-0.5">
            {supervisor.activeInsights.map((insight, i) => (
              <li key={i} className="text-xs text-muted-foreground">• {insight.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tom do áudio transcrito (CV-102) */}
      {audioTone && audioTone.tone !== 'neutral' && (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-50/50 dark:bg-cyan-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Ear className="w-3.5 h-3.5 shrink-0 text-cyan-500" />
            <span className="text-xs font-medium text-foreground/80">Tom detectado: {audioTone.tone}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{audioTone.suggestion}</p>
        </div>
      )}

      {/* Verificação de viés no rascunho (CV-117) */}
      {biasCheck.hasIssues && (
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-50/50 dark:bg-yellow-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <MessageSquareWarning className="w-3.5 h-3.5 shrink-0 text-yellow-600" />
            <span className="text-xs font-medium text-foreground/80">Revise antes de enviar</span>
          </div>
          {biasCheck.flags.map((flag, i) => (
            <p key={i} className="mt-0.5 text-xs text-muted-foreground">{flag.suggestion}</p>
          ))}
        </div>
      )}

      {/* Battlecard de concorrente (CV-073) */}
      {battleCard.detected && (
        <div className="rounded-lg border border-purple-500/30 bg-purple-50/50 dark:bg-purple-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 shrink-0 text-purple-500" />
            <span className="text-xs font-medium text-foreground/80">
              Concorrente mencionado{battleCard.competitorMentioned ? `: ${battleCard.competitorMentioned}` : ''}
            </span>
          </div>
          <ul className="mt-1 space-y-0.5">
            {battleCard.points.slice(0, 3).map((pt) => (
              <li key={pt.category} className="text-xs text-muted-foreground" title={pt.proof}>
                ✓ {pt.advantage}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Estagnação (CV-077) */}
      {stall && !stallDismissed && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-50/50 dark:bg-amber-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
            <span className="text-xs font-medium text-foreground/80">{stall.label}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{stall.recoveryAction}</p>
          <div className="mt-1 flex gap-3">
            <button
              type="button"
              className="text-xs text-primary hover:underline"
              onClick={() => onInsertText(stall.draftLine)}
            >
              Usar rascunho
            </button>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:underline"
              onClick={() => setStallDismissed(true)}
            >
              Ignorar
            </button>
          </div>
        </div>
      )}

      {/* Script de primeira resposta (CV-094) */}
      {firstResponse && (
        <div className="rounded-lg border border-blue-500/30 bg-blue-50/50 dark:bg-blue-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5 shrink-0 text-blue-500" />
            <span className="text-xs font-medium text-foreground/80">Primeira resposta sugerida</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{firstResponse.rendered}</p>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={() => onInsertText(firstResponse.rendered)}
          >
            Usar mensagem
          </button>
        </div>
      )}

      {/* Guarda de negociação (CV-116) */}
      {negotiationGuard.alert && (
        <div className="rounded-lg border border-orange-500/30 bg-orange-50/50 dark:bg-orange-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 shrink-0 text-orange-500" />
            <span className="text-xs font-medium text-foreground/80">Concessões sem reciprocidade</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{negotiationGuard.suggestion}</p>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={() => onInsertText(negotiationGuard.script)}
          >
            Usar script de reancoragem
          </button>
        </div>
      )}

      {/* Follow-up: timing + conteúdo (CV-095/CV-096) */}
      {showFollowUp && (
        <div className="rounded-lg border border-teal-500/30 bg-teal-50/50 dark:bg-teal-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0 text-teal-500" />
            <span className="text-xs font-medium text-foreground/80">{followUpTiming.reason}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{followUpContent.body}</p>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={() => onInsertText(followUpContent.body)}
          >
            Usar follow-up
          </button>
        </div>
      )}

      {/* Urgência honesta (CV-084) */}
      {honestUrgency.hasRealUrgency && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-50/50 dark:bg-rose-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 shrink-0 text-rose-500" />
            <span className="text-xs font-medium text-foreground/80">{honestUrgency.urgencyMessage}</span>
          </div>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={() => onInsertText(`${honestUrgency.urgencyMessage} ${honestUrgency.callToAction}`)}
          >
            Usar chamada para ação
          </button>
        </div>
      )}

      {/* Oferta de troca de valor (CV-076) */}
      {tradeOffer.triggered && (
        <div className="rounded-lg border border-orange-500/30 bg-orange-50/50 dark:bg-orange-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Handshake className="w-3.5 h-3.5 shrink-0 text-orange-500" />
            <span className="text-xs font-medium text-foreground/80">Peça algo em troca da concessão</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{tradeOffer.tradeScript}</p>
          <ul className="mt-1 space-y-0.5">
            {tradeOffer.tradeOptions.map((opt) => (
              <li key={opt} className="text-xs text-muted-foreground">• {opt}</li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={() => onInsertText(tradeOffer.tradeScript)}
          >
            Usar script de troca
          </button>
        </div>
      )}

      {/* Alternativa de quantidade mínima (CV-078) */}
      {minQtyAlternative && (
        <div className="rounded-lg border border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
            <span className="text-xs font-medium text-foreground/80">Quantidade abaixo do mínimo</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{minQtyAlternative.draftLine}</p>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={() => onInsertText(minQtyAlternative.draftLine)}
          >
            Usar sugestão
          </button>
        </div>
      )}

      {/* Estimativa de frete (CV-087) */}
      {freightEstimate.available && (
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-50/50 dark:bg-cyan-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 shrink-0 text-cyan-500" />
            <span className="text-xs font-medium text-foreground/80">Frete estimado: {freightEstimate.estimatedRange}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{freightEstimate.note}</p>
        </div>
      )}

      {/* Termômetro de lead */}
      {lastClientMessage && (
        <LeadThermometerBadge result={thermometer} />
      )}

      {/* Sinais de compra */}
      {purchaseSignals.length > 0 && (
        <PurchaseSignalAlert signals={purchaseSignals} />
      )}

      {/* CV-105 — recomendação de produto por IA (sob demanda) */}
      {lastClientMessage && (
        <ProductRecommendationCard
          recommendations={produto.recommendations}
          topPick={produto.topPick}
          upsellOpportunity={produto.upsellOpportunity}
          isLoading={produto.isLoading}
          error={produto.error}
          onRecommend={pedirRecomendacao}
          onUseSuggestion={onInsertText}
        />
      )}

      {/* IA-151 — briefing comercial por IA (sob demanda) */}
      {lastClientMessage && (
        <BriefingComercialCard
          finalidade={briefingComercial.finalidade}
          publico={briefingComercial.publico}
          quantidade={briefingComercial.quantidade}
          orcamento={briefingComercial.orcamento}
          isLoading={briefingComercial.isLoading}
          error={briefingComercial.error}
          onGerar={pedirBriefing}
          disabled={!lastClientMessage}
        />
      )}

      {/* Guardrail de desconto */}
      {discountGuard.detected && !guardrailDismissed && (
        <DiscountGuardrailBanner
          result={discountGuard}
          onSelectAlternative={onInsertText}
          onDismiss={() => setGuardrailDismissed(true)}
        />
      )}

      {/* Violações de guardrails */}
      {guardrailViolations.length > 0 && (
        <div className="rounded-lg border border-red-500/30 bg-red-50/50 dark:bg-red-900/10 p-2.5">
          <div className="flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-red-500 shrink-0" />
            <span className="text-xs font-medium text-red-700 dark:text-red-400">Guardrail</span>
          </div>
          {guardrailViolations.map((v, i) => (
            <p key={i} className="mt-0.5 text-xs text-muted-foreground">{v.message}</p>
          ))}
        </div>
      )}

      {/* Objeção detectada */}
      {objection.detected && !objectionDismissed && (
        <ObjectionHandlerCard
          result={objection}
          onUseSuggestion={onInsertText}
          onDismiss={() => setObjectionDismissed(true)}
          contactId={contactId}
        />
      )}

      {/* Risco de perda */}
      {lossRisk.level !== 'low' && (
        <div className={cn(
          'rounded-lg border p-2.5',
          lossRisk.level === 'high'
            ? 'border-red-500/30 bg-red-50/50 dark:bg-red-900/10'
            : 'border-amber-500/30 bg-amber-50/50 dark:bg-amber-900/10',
        )}>
          <p className="text-xs font-medium text-foreground/80">
            Risco de perda {lossRisk.level === 'high' ? 'alto' : 'médio'}
          </p>
          {lossRisk.recoveryAction && (
            <p className="mt-0.5 text-xs text-muted-foreground">{lossRisk.recoveryAction}</p>
          )}
          {lossRisk.script && (
            <button
              type="button"
              className="mt-1 text-xs text-primary hover:underline"
              onClick={() => onInsertText(lossRisk.script)}
            >
              Usar script de recuperação
            </button>
          )}
        </div>
      )}

      {/* Prazo de entrega */}
      {eventDate && (
        <DeadlineCalcCard
          result={deadline}
          onUseSuggestion={onInsertText}
        />
      )}

      {/* Rascunho de proposta */}
      {quoteDraft.ready && (
        <QuoteDraftCard
          draft={quoteDraft}
          onUseText={onInsertText}
        />
      )}

      {/* Upsell */}
      {upsell.length > 0 && (
        <UpsellCard
          suggestions={upsell}
          onUseSuggestion={onInsertText}
        />
      )}

      {/* Coaching tip */}
      {coachingTips.length > 0 && !coachingDismissed && (
        <CoachingTipBanner
          tips={coachingTips}
          onDismiss={() => setCoachingDismissed(true)}
        />
      )}
    </div>
  );
}
