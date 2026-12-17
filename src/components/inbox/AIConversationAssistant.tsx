import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { motion } from 'framer-motion';
import { log } from '@/lib/logger';
import { PeriodFilterSelector, usePeriodFilter, getPeriodDays } from './ai-tools/PeriodFilterSelector';
import { getPeriodCutoff } from './ai-tools/periodCutoff';
import { endOfDay, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { historyItemToAnalysis } from './ai-tools/HistoryTab';
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  VolumeX,
  RefreshCcw,
  X,
  Minus,
  History,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useConversationAnalyses } from '@/hooks/chat/useConversationAnalyses';
import { useSentimentAlerts } from '@/hooks/inbox/useSentimentAlerts';
import { withRetry } from '@/lib/retry';
import { VisionIcon } from './ai-tools/VisionIcon';
import { useAnalysisTts } from './ai-tools/useAnalysisTts';
import { AnalysisTabs } from './ai-tools/AnalysisTabs';
import { type AnalysisData, type AnalysisMessage, type AiEnvelope, aiEnvelopeErrorMessage, readAiErrorEnvelope, sentimentConfig } from './ai-tools/analysisConfigs';
import { normalizeScore } from '@/lib/ai-values';
import { buildPeriodKey, useAiRequestGeneration } from '@/lib/aiRequest/context';
import { mascararParaIA } from '@/hooks/copilot/useDataMasking';
import { conteudosParaIA } from './ai-tools/conteudoParaIA';
import { ImageAnalysisPanel } from './ai-tools/ImageAnalysisPanel';
import { getAnalysisFreshness, staleLabel } from './ai-tools/analysisFreshness';

interface AIConversationAssistantProps {
  messages: AnalysisMessage[];
  contactId: string;
  contactName: string;
  isOpen: boolean;
  onClose: () => void;
}

export function AIConversationAssistant({ messages, contactId, contactName, isOpen }: AIConversationAssistantProps) {
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('resumo'); const isMountedRef = useRef(true);

  const {
    analysisPeriod,
    setAnalysisPeriod,
    customDateFrom,
    customDateTo,
    setCustomDateFrom,
    setCustomDateTo,
    clearCustomDates,
    filteredMessages,
  } = usePeriodFilter(messages, '7d');

  const { analyses, refetch, getSentimentTrend, loading: historyLoading } = useConversationAnalyses(contactId);
  const { checkAndTriggerAlert } = useSentimentAlerts();
  const {
    isTtsPlaying,
    isTtsLoading,
    autoplayBlocked,
    stopTts,
    startTtsPlayback,
    handleRetryAutoplay,
    handleDismissAutoplayWarning,
  } = useAnalysisTts();

  // IA-062: período em dias com contato → o servidor busca o histórico do
  // período no banco; o que está carregado na tela deixa de ser o limite.
  // Fechamento IA-062: os modos "qualquer data", "última interação" e
  // "personalizado" também são resolvidos no servidor.
  const serverPeriod = Boolean(contactId) && (
    getPeriodDays(analysisPeriod) !== null
    || analysisPeriod === 'all'
    || analysisPeriod === 'last_interaction'
    || analysisPeriod === 'custom'
  );
  const canAnalyze = serverPeriod || filteredMessages.length >= 5;

  // IA-048 — identidade da requisição: contato + período ESCOLHIDO. Não inclui
  // `messages`/`filteredMessages` de propósito; mensagens que chegam por tempo
  // real não podem invalidar uma análise em voo.
  const {
    begin: beginRequest,
    isCurrent: isRequestCurrent,
    invalidate: invalidateRequests,
  } = useAiRequestGeneration({
    contactId,
    periodKey: buildPeriodKey(analysisPeriod, customDateFrom, customDateTo),
  });

  useEffect(() => {
    setAnalysis(null);
    setActiveTab('resumo');
    stopTts();
    // Invalida resposta em voo e encerra o spinner do pedido abandonado.
    invalidateRequests();
    setIsLoading(false);
  }, [analysisPeriod, customDateFrom, customDateTo, contactId, stopTts, invalidateRequests]);

  const handlePlaySummary = useCallback(() => {
    if (!analysis?.summary) return;
    startTtsPlayback(analysis.summary);
  }, [analysis?.summary, startTtsPlayback]);

  const analyzeConversation = useCallback(async () => {
    if (!canAnalyze) {
      toast.error('Mínimo de 5 mensagens necessárias para análise.');
      return;
    }

    const request = beginRequest();
    setIsLoading(true);

    try {
      const payload = await withRetry(
        async () => {
          // IA-139 — transcrição/legenda/nome do anexo entram no contexto,
          // mascarados como o texto e dentro do orçamento agregado do contrato.
          // Só vale quando a tela manda as mensagens: no recorte por período
          // (IA-062) quem lê o histórico é o servidor, que ainda não enriquece.
          const conteudos = serverPeriod ? [] : conteudosParaIA(filteredMessages);
          const { data, error } = await supabase.functions.invoke('ai-conversation-analysis', {
            body: {
              ...(serverPeriod
                ? {
                  ...(getPeriodCutoff(analysisPeriod)
                    ? { periodStart: getPeriodCutoff(analysisPeriod)!.toISOString() }
                    : {}),
                  periodMode: analysisPeriod === 'all'
                    || analysisPeriod === 'last_interaction'
                    || analysisPeriod === 'custom'
                    ? analysisPeriod
                    : 'days',
                  ...(analysisPeriod === 'custom' && customDateTo
                    ? { periodEnd: endOfDay(customDateTo).toISOString() }
                    : {}),
                }
                : {
                  messages: filteredMessages.map((message, i) => ({
                    id: message.id,
                    sender: message.sender,
                    content: conteudos[i],
                    type: message.type || 'text',
                    created_at: message.created_at,
                  })),
                }),
              contactName,
              contactId,
              periodDays: getPeriodDays(analysisPeriod),
              // IA-051 — mesmo id em todas as tentativas de `withRetry`: as linhas
              // de `ai_usage_logs` ficam agrupadas por clique, e um retry aparece
              // como segunda linha em vez de virar gasto órfão.
              requestId: request.requestId,
            },
          });

          if (error) {
            // O envelope de erro (IA-025) chega no corpo de `error.context`; lê-lo
            // para mostrar `payload.error` ao usuário em vez de silêncio.
            const envelope = await readAiErrorEnvelope<AnalysisData>(error);
            if (envelope) return envelope;
            throw error;
          }
          return data as AiEnvelope<AnalysisData>;
        },
        {
          maxRetries: 2,
          shouldRetry: (error) => {
            if (error instanceof Error) {
              const message = error.message.toLowerCase();
              return message.includes('fetch') || message.includes('network') || message.includes('timeout');
            }
            return false;
          },
        }
      );

      if (!isMountedRef.current) return;

      // IA-048 — a resposta só vale se contato/período ainda forem os do clique.
      // A checagem vem DEPOIS do `withRetry`: é no await que a resposta chega.
      if (!isRequestCurrent(request)) return;

      // `payload.error` + `status === 'error'` vira mensagem ao usuário, não silêncio.
      if (payload?.status === 'error') {
        toast.error(aiEnvelopeErrorMessage(payload.error, 'A IA não devolveu uma análise válida.'));
        return;
      }
      const analysisData = payload?.data;
      if (!analysisData) {
        toast.error('A IA não devolveu uma análise válida; nada foi exibido.');
        return;
      }

      // O id da linha gravada acompanha a análise exibida (IA-070: frescura).
      setAnalysis({ ...analysisData, analysisId: payload?.analysisId ?? analysisData.analysisId ?? null });
      setActiveTab('resumo');
      await refetch();

      // `refetch` também é await: revalida antes do efeito no servidor para não
      // disparar alerta de sentimento do contato anterior sob o contato atual.
      if (!isRequestCurrent(request)) return;

      // Nota ausente/inválida não vira 50: só dispara alerta com número válido (IA-023).
      const score = normalizeScore(analysisData.sentimentScore, { min: 0, max: 100, scale: 'percent' });
      const analysisId = payload?.analysisId ?? null;
      if (analysisId && score.value !== null) {
        const previousAnalysis = analyses[0];
        await checkAndTriggerAlert({
          contactId,
          contactName,
          sentimentScore: score.value,
          previousScore: previousAnalysis?.sentiment_score,
          analysisId,
        });
      }

      toast.success('Análise completa!');
    } catch (error) {
      // Falha de requisição superada não vira erro na tela do contato novo.
      if (!isMountedRef.current || !isRequestCurrent(request)) return;
      log.error('Error analyzing conversation:', error);
      toast.error('Erro ao analisar conversa. Tente novamente.');
    } finally {
      if (isMountedRef.current && isRequestCurrent(request)) setIsLoading(false);
    }
  }, [analysisPeriod, analyses, beginRequest, canAnalyze, checkAndTriggerAlert, contactId, contactName, filteredMessages, isRequestCurrent, refetch, serverPeriod]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const sentimentTrend = getSentimentTrend();
  // IA-070 — a análise exibida fica DESATUALIZADA quando chegaram mensagens
  // depois do recorte analisado. Compara com o recorte visível (filteredMessages),
  // não com todas: período personalizado do passado não acusa desatualização.
  const displayedAnalysisRow = analysis?.analysisId ? analyses.find((a) => a.id === analysis.analysisId) : undefined;
  const freshness = getAnalysisFreshness(displayedAnalysisRow, filteredMessages);
  const currentSentiment = analysis?.sentiment || 'neutro';
  const SentimentIcon = sentimentConfig[currentSentiment]?.icon || Minus;
  // Nota ausente/inválida fica `null` — a UI omite em vez de mostrar 50% (IA-023).
  const sentimentScore = analysis
    ? normalizeScore(analysis.sentimentScore, { min: 0, max: 100, scale: 'percent' }).value
    : null;

  // CV-102 — imagens que o cliente mandou nesta conversa, para a análise multimodal.
  const imagensDaConversa = useMemo(
    () =>
      filteredMessages
        .filter((m) => m.type === 'image' && typeof m.mediaUrl === 'string' && m.mediaUrl !== '')
        .map((m) => ({
          url: m.mediaUrl as string,
          label: m.sender === 'contact' ? `Imagem enviada por ${contactName}` : 'Imagem enviada pelo agente',
        })),
    [filteredMessages, contactName],
  );

  // Contexto mascarado (a Edge limita a 1000 caracteres) para a análise de imagem.
  const contextoDaConversa = useMemo(
    () =>
      mascararParaIA(
        filteredMessages
          .slice(-10)
          .map((m) => `${m.sender}: ${m.content}`)
          .join('\n'),
      ).slice(0, 1000),
    [filteredMessages],
  );

  if (!isOpen) return null;

  return (
    <div className="space-y-4">
      <PeriodFilterSelector
        period={analysisPeriod}
        onPeriodChange={setAnalysisPeriod}
        customFrom={customDateFrom}
        customTo={customDateTo}
        onCustomFromChange={setCustomDateFrom}
        onCustomToChange={setCustomDateTo}
        onClearCustom={clearCustomDates}
        filteredCount={filteredMessages.length}
        totalCount={messages.length}
      />

      <div className="flex flex-col items-center gap-1.5">
        <Button
          size="sm"
          onClick={analyzeConversation}
          disabled={isLoading || !canAnalyze}
          className="gap-2 rounded-xl bg-primary px-6 text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary/90"
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {isLoading ? 'Analisando...' : serverPeriod ? 'Analisar (histórico do período)' : `Analisar (${filteredMessages.length} msgs)`}
        </Button>
        {canAnalyze && !isLoading && !analysis && (
          <p className="text-3xs text-muted-foreground">Resumo · Sentimento · Pontos-chave · Histórico</p>
        )}
      </div>

      {autoplayBlocked && (
        <motion.div
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3"
        >
          <VolumeX className="h-4 w-4 shrink-0 text-warning" />
          <div className="flex-1">
            <p className="text-xs font-medium text-warning">Áudio bloqueado pelo navegador</p>
            <p className="text-3xs text-warning/70">Clique abaixo para tentar novamente</p>
          </div>
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 rounded-lg border-warning/30 px-2 text-3xs text-warning hover:bg-warning/20"
              onClick={handleRetryAutoplay}
            >
              <RefreshCcw className="h-3 w-3" />
              Tentar
            </Button>
            <Button size="sm" variant="ghost" aria-label="Dispensar aviso de áudio" className="h-7 rounded-lg px-1.5 text-3xs text-muted-foreground" onClick={handleDismissAutoplayWarning}>
              <X className="h-3 w-3" aria-hidden="true" />
            </Button>
          </div>
        </motion.div>
      )}

      {!canAnalyze && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-2 rounded-xl border border-warning/20 bg-warning/10 p-3"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-warning" />
          <p className="text-xs text-warning">Mínimo de 5 mensagens necessárias ({filteredMessages.length}/5)</p>
        </motion.div>
      )}

      {isLoading && (
        <div role="status" aria-live="polite" aria-atomic="true" className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
            <span className="text-xs font-medium text-muted-foreground">{serverPeriod ? 'Analisando o histórico do período...' : `Analisando ${filteredMessages.length} mensagens...`}</span>
          </div>
          <div className="space-y-3 animate-pulse">
            <div className="h-24 rounded-xl bg-muted/40 border border-border/20" />
            <div className="flex gap-2">
              <div className="h-6 w-24 rounded-full bg-muted/40" />
              <div className="h-6 w-20 rounded-full bg-muted/40" />
              <div className="h-6 w-16 rounded-full bg-muted/40" />
            </div>
            <div className="h-20 rounded-xl bg-muted/40 border border-border/20" />
          </div>
        </div>
      )}

      {sentimentTrend && !isLoading && (
        <motion.div
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-medium ${
            sentimentTrend === 'improving'
              ? 'border-success/20 bg-success/10 text-success'
              : sentimentTrend === 'declining'
                ? 'border-destructive/20 bg-destructive/10 text-destructive'
                : 'border-border bg-muted/50 text-muted-foreground'
          }`}
        >
          {sentimentTrend === 'improving' && <TrendingUp className="h-4 w-4" />}
          {sentimentTrend === 'declining' && <TrendingDown className="h-4 w-4" />}
          {sentimentTrend === 'stable' && <ArrowRight className="h-4 w-4" />}
          <span>
            Tendência: {sentimentTrend === 'improving' ? 'Melhorando ↑' : sentimentTrend === 'declining' ? 'Piorando ↓' : 'Estável →'}
          </span>
        </motion.div>
      )}

      {analysis && !isLoading && freshness.stale && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{staleLabel(freshness.newMessages)} desde esta análise. Use &quot;Reanalisar conversa&quot; para atualizar.</span>
        </div>
      )}

      {analysis && !isLoading && (
        <AnalysisTabs
          analysis={analysis}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          sentimentScore={sentimentScore}
          currentSentiment={currentSentiment}
          analyses={analyses}
          messages={filteredMessages}
          historyLoading={historyLoading}
          isTtsPlaying={isTtsPlaying}
          isTtsLoading={isTtsLoading}
          onPlaySummary={handlePlaySummary}
          onPlayText={startTtsPlayback}
          onLoadHistory={setAnalysis}
        />
      )}

      <ImageAnalysisPanel images={imagensDaConversa} conversationContext={contextoDaConversa} />

      {/* IA-069 — histórico disponível antes de qualquer geração: abrir uma
          análise antiga não chama a IA nem consome crédito. */}
      {!analysis && !isLoading && !historyLoading && analyses.length > 0 && (
        <section aria-label="Análises anteriores" className="space-y-2">
          <div className="flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-muted-foreground" />
            <h3 className="text-xs font-medium text-foreground">Análises anteriores</h3>
            <span className="text-3xs text-muted-foreground">({analyses.length})</span>
          </div>
          {analyses.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAnalysis(historyItemToAnalysis(item))}
              className="flex w-full flex-col gap-1 rounded-xl border border-border/50 bg-muted/30 p-3 text-left transition-colors hover:bg-muted/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-3xs text-muted-foreground">
                  {format(new Date(item.created_at), "dd 'de' MMM, HH:mm", { locale: ptBR })}
                </span>
                {item.sentiment_score != null && (
                  <span className="text-3xs text-muted-foreground">{item.sentiment_score}%</span>
                )}
              </div>
              <p className="line-clamp-2 text-xs leading-relaxed">{item.summary}</p>
            </button>
          ))}
        </section>
      )}

      {!analysis && !isLoading && canAnalyze && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <VisionIcon className="h-8 w-8 text-primary/60" />
          </div>
          <p className="mb-1 text-sm font-medium text-foreground">Analise esta conversa</p>
          <p className="text-xs leading-relaxed text-muted-foreground">Resumo, sentimento, pontos-chave, desempenho e oportunidades</p>
        </motion.div>
      )}

      {analysis && !isLoading && (
        <div className="border-t border-border pt-3 mt-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={analyzeConversation}
            disabled={isLoading}
            className="w-full gap-2 rounded-xl text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Reanalisar conversa
          </Button>
        </div>
      )}
    </div>
  );
}
