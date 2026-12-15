import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  Sparkles, MessageSquare, FileText, ShieldQuestion, Zap, Package, Smile, Meh, Frown, AlertTriangle, ChevronRight, Brain, Lightbulb, BookOpen, GraduationCap,
} from 'lucide-react';
import { normalizeSentiment, type Sentiment } from '@/lib/ai-vocabulary';
import { cn } from '@/lib/utils';
import { formatBRL } from '@/lib/formatters';
import { useLatestAnalysis } from '@/hooks/chat/useLatestAnalysis';
import { useNextBestAction } from '@/hooks/chat/useNextBestAction';
import { useRecommendedProducts } from '@/hooks/chat/useRecommendedProducts';
import { useContactLeadScore } from '@/hooks/crm/useContactCrm360';
import { SectionCard } from './SectionCard';
import { AssistantAgendaCard } from './AssistantAgendaCard';
import { AssistantAskCard } from './AssistantAskCard';
import { AISuggestions } from '../AISuggestions';
import { ConversationSummary } from '../ConversationSummary';
import { ObjectionDetector } from '../ObjectionDetector';
import { UniversityHelp } from '../UniversityHelp';
import { CopilotPanel } from '../copilot/CopilotPanel';
import { LiveSuggestions } from '../copilot/LiveSuggestions';
import { KnowledgeBaseSearchPanel } from '../KnowledgeBaseSearchPanel';
import { AIInsightsWidget } from '../contact-details/AIInsightsWidget';
import { useCopilotSession } from '@/hooks/copilot/useCopilotSession';
import { useLiveSuggestions } from '@/hooks/copilot/useLiveSuggestions';
import { useCopilotSellerSettings } from '@/hooks/copilot/useCopilotSellerSettings';
import { SupervisorReviewCard } from '../copilot/SupervisorReviewCard';
import { ConversationOutcomeCard } from '../copilot/ConversationOutcomeCard';
import { EmptyState } from '@/components/ui/empty-state';
import { markAiDraftOrigin } from '@/lib/aiDraftOrigin';
import type { Conversation, Message } from '@/types/chat';

const SENTIMENT_CONFIG: Record<Sentiment, { label: string; icon: typeof Smile; className: string }> = {
  positivo: { label: 'Positivo', icon: Smile, className: 'text-success bg-success/10' },
  neutro: { label: 'Neutro', icon: Meh, className: 'text-muted-foreground bg-muted/30' },
  negativo: { label: 'Negativo', icon: Frown, className: 'text-warning bg-warning/10' },
  critico: { label: 'Crítico', icon: AlertTriangle, className: 'text-destructive bg-destructive/10' },
};

interface AiTabProps {
  conversation: Conversation;
  messages: Message[];
  onUseSuggestion: (text: string) => void;
}

/** Aba IA (2.7) — banner de status + grid 2x3 de cards, cada um reaproveitando o componente/hook de IA já existente. */
export function AiTab({ conversation, messages, onUseSuggestion }: AiTabProps) {
  const contactId = conversation.contact.id;
  const contactName = conversation.contact.name;
  const [showAllActions, setShowAllActions] = useState(false);
  // IA-080: só o que a IA gerou entra na trilha gerar → usar → enviar; base de
  // conhecimento e catálogo continuam usando `onUseSuggestion` sem marca.
  const usarSugestaoIA = (text: string) => {
    markAiDraftOrigin(contactId, text, 'aba_ia');
    onUseSuggestion(text);
  };

  const { data: latestAnalysis, isError: analysisError, refetch: refetchAnalysis } = useLatestAnalysis(contactId);
  const { actions: nextActions, loading: nextActionsLoading } = useNextBestAction(contactId, contactName);
  const { data: leadScoreData } = useContactLeadScore(contactId);

  const { session, refresh: refreshSession } = useCopilotSession(contactId);
  const live = useLiveSuggestions(session?.id ?? null, refreshSession);
  // CV-116: vendedor que desligou o RADAR não vê o painel do motor (o gatilho do banco
  // também deixou de gerar tick para os contatos dele).
  const { optedIn: radarLigado } = useCopilotSellerSettings();

  const interesses = useMemo(() => conversation.contact.tags ?? [], [conversation.contact.tags]);
  const { data: products = [], isLoading: productsLoading } = useRecommendedProducts(contactId, interesses);

  const summaryMessages = useMemo(
    () => messages
      .filter((m): m is Message & { sender: 'agent' | 'contact' } => m.sender === 'agent' || m.sender === 'contact')
      .map((m) => ({ id: m.id, sender: m.sender, content: m.content, created_at: m.created_at ?? m.timestamp.toISOString() })),
    [messages]
  );
  const lastContactMessages = useMemo(
    () => messages.filter((m) => m.sender === 'contact').slice(-5).map((m) => m.content),
    [messages]
  );
  const allMessagesForObjections = useMemo(
    () => messages.map((m) => ({ id: m.id, content: m.content, sender: m.sender, timestamp: m.timestamp.toISOString(), created_at: m.created_at })),
    [messages]
  );

  const sentimentValue = normalizeSentiment(conversation.contact.ai_sentiment).value;
  const sentimentCfg = sentimentValue ? SENTIMENT_CONFIG[sentimentValue] : undefined;

  const analysisStatusLabel = latestAnalysis
    ? `Análise atualizada às ${format(new Date(latestAnalysis.created_at), 'HH:mm')}`
    : 'Sem análise ainda';

  return (
    <div className="flex flex-col gap-4" data-testid="ai-tab">
      <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 flex items-center gap-3">
        <span className="w-10 h-10 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-foreground">Assistente IA</p>
          <p className="text-[13px] text-muted-foreground truncate">Seu copiloto para conversas mais produtivas</p>
        </div>
        {analysisError ? (
          <span
            role="alert"
            data-testid="analysis-error"
            className="text-xs text-destructive shrink-0 inline-flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Não foi possível carregar a análise
            <button
              type="button"
              onClick={() => { void refetchAnalysis(); }}
              className="font-semibold text-primary hover:underline"
            >
              Tentar novamente
            </button>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            {analysisStatusLabel}
          </span>
        )}
      </div>

      {radarLigado ? (
        <>
          <SectionCard icon={Brain} title="Copiloto B·R·I·N·D·E" tone="purple">
            <CopilotPanel conversation={conversation} messages={messages} />
          </SectionCard>

          <SectionCard icon={Lightbulb} title="Plays em tempo real" tone="purple">
            <LiveSuggestions
              suggestions={live.suggestions}
              loading={live.loading}
              onUse={usarSugestaoIA}
              onUseSplit={(parts) => usarSugestaoIA(parts.join('\n'))}
              onRefresh={() => {
                refreshSession();
                live.refresh();
              }}
            />
          </SectionCard>
        </>
      ) : (
        <p data-testid="radar-desligado" className="text-xs text-muted-foreground rounded-lg border border-border bg-muted/20 p-3">
          Copiloto RADAR desligado nas suas preferências (Configurações &gt; Assistente).
        </p>
      )}

      <SupervisorReviewCard contactId={contactId} messages={messages} />

      <ConversationOutcomeCard contactId={contactId} />

      <AssistantAskCard contactId={contactId} contactName={contactName} />

      <AssistantAgendaCard
        contactId={contactId}
        contactName={contactName}
        lastContactMessage={lastContactMessages[lastContactMessages.length - 1] ?? null}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Restaurados em 2026-11-12 (saíram como órfãos na #1886). */}
        <SectionCard icon={Sparkles} title="Insights da IA" subtitle="Ações, abordagem DISC e última interação do CRM" tone="purple">
          <AIInsightsWidget contactId={contactId} />
        </SectionCard>

        <SectionCard icon={BookOpen} title="Base de conhecimento" subtitle="Pesquise artigos e use na resposta" tone="blue">
          <KnowledgeBaseSearchPanel onInsertText={onUseSuggestion} />
        </SectionCard>

        <SectionCard icon={MessageSquare} title="Sugestão de resposta" tone="blue">
          <p className="text-xs text-muted-foreground -mt-1">Gere uma sugestão de resposta com base nas últimas mensagens.</p>
          <AISuggestions messages={messages} contactName={contactName} contactId={contactId} onSelectSuggestion={usarSugestaoIA} />
        </SectionCard>

        <SectionCard icon={FileText} title="Resumo da conversa" tone="blue">
          <ConversationSummary messages={summaryMessages} contactName={contactName} contactId={contactId} />
        </SectionCard>

        <SectionCard icon={ShieldQuestion} title="Objeções detectadas" tone="red">
          <ObjectionDetector
            contactId={contactId}
            contactName={contactName}
            lastMessages={lastContactMessages}
            allMessages={allMessagesForObjections}
            onSelectSuggestion={usarSugestaoIA}
          />
        </SectionCard>

        <SectionCard icon={GraduationCap} title="Ajuda dos universitários" subtitle="Resposta a partir das mensagens selecionadas" tone="blue">
          <UniversityHelp
            contactId={contactId}
            contactName={contactName}
            messages={allMessagesForObjections}
            onSelectSuggestion={usarSugestaoIA}
          />
        </SectionCard>

        <SectionCard
          icon={Zap}
          title="Próxima melhor ação"
          tone="purple"
          action={nextActions.length > 1 ? { label: showAllActions ? 'Ver menos' : 'Ver todas', onClick: () => setShowAllActions((v) => !v) } : undefined}
        >
          {nextActionsLoading ? (
            <div className="h-16 rounded-lg bg-muted/30 animate-pulse" />
          ) : nextActions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem ações sugeridas</p>
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-lg bg-primary/10 border border-primary/30 p-3">
                <span className="w-8 h-8 rounded-[10px] bg-kpi-purple text-kpi-purple-fg flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{nextActions[0].label}</p>
                  <p className="text-xs text-muted-foreground truncate">{nextActions[0].description}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-primary shrink-0" />
              </div>
              {showAllActions && nextActions.length > 1 && (
                <ul className="space-y-1.5">
                  {nextActions.slice(1).map((a) => (
                    <li key={a.type} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 shrink-0" />
                      {a.label}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </SectionCard>

        <SectionCard icon={Package} title="Produtos recomendados" tone="blue">
          {productsLoading ? (
            <div className="h-16 rounded-lg bg-muted/30 animate-pulse" />
          ) : products.length === 0 ? (
            <EmptyState icon={Package} title="Nenhum produto cadastrado" description="Produtos ativos do catálogo aparecerão aqui." size="sm" />
          ) : (
            <ul className="space-y-2">
              {products.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-lg border border-border bg-muted/20 p-2.5">
                  <span className="w-10 h-10 rounded-lg bg-muted/40 shrink-0 overflow-hidden flex items-center justify-center">
                    {p.image_url ? <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" /> : <Package className="w-4 h-4 text-muted-foreground" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    {p.category && <p className="text-xs text-muted-foreground truncate">{p.category}</p>}
                  </div>
                  {p.price != null && <span className="text-sm font-semibold text-success shrink-0">{formatBRL(p.price)}</span>}
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary hover:underline shrink-0"
                    onClick={() => onUseSuggestion(`${p.name}${p.price != null ? ` — ${formatBRL(p.price)}` : ''}`)}
                  >
                    Adicionar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard icon={sentimentCfg?.icon ?? Meh} title="Risco / sentimento">
          {sentimentCfg ? (
            <div className="flex items-center gap-3">
              <span className={cn('w-10 h-10 rounded-lg flex items-center justify-center shrink-0', sentimentCfg.className)}>
                <sentimentCfg.icon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{sentimentCfg.label}</p>
                {leadScoreData?.risk_score != null && (
                  <p className="text-xs text-muted-foreground">Risk score {leadScoreData.risk_score}</p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Sem análise recente</p>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
