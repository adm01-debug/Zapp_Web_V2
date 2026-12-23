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
import { useBriefingComercial } from '@/hooks/copilot/useBriefingComercial';
// CV-076/078/087 e CV-084/116/102/117/121 - hooks escritos nas fases 8-15 que
// nunca foram montados em painel nenhum: a regra existia, a tela nao.
import { useTradeOffer } from '@/hooks/copilot/useTradeOffer';
import { useMinQuantityAlternative } from '@/hooks/copilot/useMinQuantityAlternative';
import { useFreightEstimate } from '@/hooks/copilot/useFreightEstimate';
import { useNegotiationGuard } from '@/hooks/copilot/useNegotiationGuard';
import { useHonestUrgency } from '@/hooks/copilot/useHonestUrgency';
import { useAudioTone } from '@/hooks/copilot/useAudioTone';
import { useBiasChecker } from '@/hooks/copilot/useBiasChecker';
import { useCopilotSupervisor, type CopilotInsight } from '@/hooks/copilot/useCopilotSupervisor';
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
import { BriefingComercialCard } from './BriefingComercialCard';

import { useCallback, useContext, useEffect, useState } from 'react';
import { ShieldAlert, Shield, Zap, AlertTriangle, MessageCircle, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Le a UF do contato sem derrubar o painel onde nao existe QueryClient.
 * `useContactCrmAttributes` usa `useQuery`, que exige contexto mesmo com
 * `enabled: false`; em preview e testes esse provider nao existe e o erro
 * "No QueryClient set" matava o painel inteiro por causa do frete.
 */
function useUfDoContato(contactId: string | undefined | null): string | null {
  const crmAttributes = useContactCrmAttributes(contactId);
  return crmAttributes.data?.state ?? null;
}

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
  // CV-105 — recomendação por IA. Fica sob demanda de propósito: cada clique é
  // uma chamada de edge paga, então o card só pede o payload quando o atendente
  // aperta. O gatilho é a última mensagem do cliente, a mesma fonte do resto
  // deste painel.
  // CV-084/116 - a guarda olha o histórico de concessões, nao so a mensagem atual.
  const sellerMessages = messages.filter(m => m.sender !== 'contact').map(m => ({ content: m.content ?? '' }));
  const clientMessages = messages.filter(m => m.sender === 'contact').map(m => ({ content: m.content ?? '' }));
  const negotiation = useNegotiationGuard({ sellerMessages, clientMessages });
  // Mesma exceção já declarada na linha 125 deste arquivo: "faltam N dias para o
  // evento" é leitura de relógio por definição. Congelar em `useState(() => ...)`
  // deixaria a contagem errada num painel que fica aberto o dia inteiro, e as
  // demais medidas de tempo daqui (`daysSinceLastContact`, `minutesSinceLastMessage`)
  // chegam prontas por prop — `eventDate` não tem par equivalente.
  const diasAteEvento = eventDate
    ? Math.ceil((eventDate.getTime() - Date.now()) / 86_400_000) // eslint-disable-line react-hooks/purity
    : null;
  const honestUrgency = useHonestUrgency({
    daysUntilEvent: diasAteEvento,
    productionDays: deadline.productionDays,
  });
  // CV-076/078/087
  const tradeOffer = useTradeOffer({ clientText: lastClientMessage });
  const minQty = useMinQuantityAlternative({ lastClientMessage });
  // O painel aparece tambem em arvores sem QueryClient (preview e testes). O
  // hook de CRM lancaria "No QueryClient set" e derrubaria TODO o painel so por
  // causa do frete, entao a UF vem de uma leitura que so acontece com provider.
  const ufContato = useUfDoContato(contactId);
  const freight = useFreightEstimate({ stateCode: ufContato });
  // CV-102/117/121
  const tone = useAudioTone({ transcribedText: lastClientMessage });
  const bias = useBiasChecker({ text: draftText });
  const supervisorInsights: CopilotInsight[] = [
    objection.detected && { source: 'objection' as const, priority: 'high' as const, message: objection.suggestedReply || 'Objeção detectada' },
    lossRisk.level === 'high' && { source: 'loss_risk' as const, priority: 'critical' as const, message: 'Risco alto de perda do cliente' },
    lossRisk.level === 'medium' && { source: 'loss_risk' as const, priority: 'high' as const, message: 'Risco médio de perda do cliente' },
    purchaseSignals.length > 0 && { source: 'purchase_signal' as const, priority: 'medium' as const, message: 'Sinal de compra detectado' },
  ].filter(Boolean) as CopilotInsight[];
  const supervisor = useCopilotSupervisor({ insights: supervisorInsights });
  // IA-151 — briefing comercial extraído da conversa. Mesmo desenho sob demanda
  // do CV-105: cada clique é uma chamada de edge paga.
  const briefing = useBriefingComercial();
  const pedirBriefing = useCallback(() => {
    if (!lastClientMessage) return;
    void briefing.gerar({
      messages: [{ content: lastClientMessage, sender: 'contact' }],
    });
  }, [briefing, lastClientMessage]);
  const produto = useProductRecommendation();
  const pedirRecomendacao = useCallback(() => {
    if (!lastClientMessage) return;
    void produto.recommend({
      messages: [{ content: lastClientMessage, sender: 'contact' }],
      context: clientName || undefined,
    });
  }, [clientName, lastClientMessage, produto]);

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
    tradeOffer.triggered ||
    minQty !== null ||
    freight.available ||
    negotiation.alert ||
    honestUrgency.hasRealUrgency ||
    (tone !== null && tone.tone !== 'neutral') ||
    bias.hasIssues ||
    supervisor.totalInsights >= 2;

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

      {/* IA-151 — briefing comercial extraído por IA (sob demanda) */}
      {lastClientMessage && (
        <BriefingComercialCard
          finalidade={briefing.finalidade}
          publico={briefing.publico}
          quantidade={briefing.quantidade}
          orcamento={briefing.orcamento}
          isLoading={briefing.isLoading}
          error={briefing.error}
          onGerar={pedirBriefing}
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

      {/* Objeção detectada. Só não aparece quando já há o card de quantidade
          mínima (CV-078): os dois trazem o mesmo botão "Usar sugestão". */}
      {objection.detected && !objectionDismissed && !minQty && (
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

      {/* CV-076 - pedido de concessão: peca algo em troca. */}
      {tradeOffer.triggered && (
        <div className="rounded-lg border border-blue-500/30 bg-blue-50/50 p-2.5 dark:bg-blue-900/10">
          <p className="text-xs font-medium text-foreground/80">Peça algo em troca da concessão</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{tradeOffer.tradeScript}</p>
          <button
            type="button"
            onClick={() => onInsertText(tradeOffer.tradeScript)}
            className="mt-1.5 rounded-md bg-blue-600 px-2 py-1 text-3xs font-medium text-white hover:bg-blue-700"
          >
            Usar script de troca
          </button>
        </div>
      )}

      {/* CV-078 - abaixo do mínimo: alternativa de quantidade. */}
      {minQty && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-50/50 p-2.5 dark:bg-amber-900/10">
          <p className="text-xs font-medium text-foreground/80">Quantidade abaixo do mínimo</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{minQty.draftLine}</p>
          <button
            type="button"
            onClick={() => onInsertText(minQty.draftLine)}
            className="mt-1.5 rounded-md bg-warning px-2 py-1 text-3xs font-medium text-warning-foreground hover:bg-warning/90"
          >
            Usar sugestão
          </button>
        </div>
      )}

      {/* CV-087 - frete estimado pela UF do contato. */}
      {freight.available && (
        <div className="rounded-lg border border-border/50 bg-muted/30 p-2.5">
          <p className="text-xs font-medium text-foreground/80">Frete estimado: {freight.estimatedRange}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{freight.note}</p>
        </div>
      )}

      {/* CV-116 - vendedor cedendo sem reciprocidade. */}
      {negotiation.alert && (
        <div className="rounded-lg border border-red-500/30 bg-red-50/50 p-2.5 dark:bg-red-900/10">
          <p className="text-xs font-medium text-foreground/80">Concessões sem reciprocidade</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{negotiation.suggestion}</p>
          <button
            type="button"
            onClick={() => onInsertText(negotiation.script)}
            className="mt-1.5 rounded-md bg-red-600 px-2 py-1 text-3xs font-medium text-white hover:bg-red-700"
          >
            Usar script de reancoragem          </button>
        </div>
      )}

      {/* CV-084 - urgência honesta: so quando o prazo e real. */}
      {honestUrgency.hasRealUrgency && (
        <div className="rounded-lg border border-orange-500/30 bg-orange-50/50 p-2.5 dark:bg-orange-900/10">
          <p className="text-xs font-medium text-foreground/80">{honestUrgency.urgencyMessage}</p>
          <button
            type="button"
            onClick={() => onInsertText(honestUrgency.callToAction)}
            className="mt-1.5 rounded-md bg-orange-600 px-2 py-1 text-3xs font-medium text-white hover:bg-orange-700"
          >
            Usar chamada para ação
          </button>
        </div>
      )}

      {/* CV-102 - tom do cliente. */}
      {tone && tone.tone !== 'neutral' && (
        <div className="rounded-lg border border-border/50 bg-muted/30 p-2.5">
          <p className="text-xs font-medium text-foreground/80">Tom detectado: {tone.tone}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{tone.suggestion}</p>
        </div>
      )}

      {/* CV-117 - rascunho com viés antes de enviar. */}
      {bias.hasIssues && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-50/50 p-2.5 dark:bg-amber-900/10">
          <p className="text-xs font-medium text-foreground/80">Revise antes de enviar</p>
          <ul className="mt-0.5 space-y-0.5">
            {bias.flags.map((flag, i) => (
              <li key={`${flag.category}-${i}`} className="text-xs text-muted-foreground">{flag.suggestion}</li>
            ))}
          </ul>
        </div>
      )}

      {/* CV-121 - supervisor: prioriza o que olhar primeiro quando ha muita coisa. */}
      {supervisor.totalInsights >= 2 && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5">
          <p className="text-xs font-medium text-foreground/80">
            Prioridades agora ({supervisor.totalInsights} sinais)
          </p>
          <ul className="mt-0.5 space-y-0.5">
            {supervisor.activeInsights.map((insight) => (
              <li key={insight.source} className="text-xs text-muted-foreground">{insight.message}</li>
            ))}
          </ul>
        </div>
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
