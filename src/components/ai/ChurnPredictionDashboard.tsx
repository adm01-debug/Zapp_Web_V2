import { useState, useEffect, useCallback } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { TrendingDown, Users, AlertTriangle, Brain, RefreshCw, Loader2, ArrowUpRight, ArrowDownRight, Clock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { format, subDays } from 'date-fns';
import { CHURN_INDEX_METHOD, computeChurnRisk } from './churnRisk';
import type { ChurnRisk } from './churnRisk';
import { fetchContactEngagement } from '@/services/churnEngagement';
import type { ContactEngagement } from '@/services/churnEngagement';
import { InfoOriginBadge } from '@/components/ui/info-origin-badge';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';

/**
 * IA-142 — `ai-churn-analysis` também é heurística (nenhum modelo é chamado:
 * supabase/functions/ai-churn-analysis/index.ts e churn-risk.ts). O selo do
 * resultado do servidor continua "Calculado por regra", nunca "Gerado por IA".
 */
const ORIGEM_SERVIDOR = 'Calculado no servidor a partir das mensagens (heurística, não é probabilidade)';

/** IA-006: a linha diz de onde saiu o número sem depender do selo de origem (IA-142). */
const rotuloOrigem = (risk: ChurnRisk) =>
  risk.originDetail === ORIGEM_SERVIDOR ? 'Servidor (mensagens)' : 'Estimativa local';

/**
 * Formato devolvido por `ai-churn-analysis` (IA-112). É o resultado CANÔNICO que
 * a tela passa a exibir: o cálculo local (abaixo) só preenche a primeira leitura.
 */
interface AiChurnResult {
  contactId: string;
  riskScore: number;
  riskLevel: ChurnRisk['riskLevel'];
  daysSinceLastMessage: number | null;
  totalMessageCount?: number;
  reasons?: string[];
}

const computeStats = (list: ChurnRisk[]) => ({
  total: list.length,
  critical: list.filter(r => r.riskLevel === 'critical').length,
  high: list.filter(r => r.riskLevel === 'high').length,
  medium: list.filter(r => r.riskLevel === 'medium').length,
  low: list.filter(r => r.riskLevel === 'low').length,
});

export function ChurnPredictionDashboard() {
  // CT-70 — com "reduzir movimento" ligado, a lista entra já no estado final.
  const prefersReducedMotion = useReducedMotion();
  const [risks, setRisks] = useState<ChurnRisk[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [stats, setStats] = useState({ total: 0, critical: 0, high: 0, medium: 0, low: 0 });

  const analyzeChurnRisk = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch contacts with their latest messages
      const { data: contacts, error } = await supabase
        .from('contacts')
        .select('id, name, phone, ai_sentiment, created_at')
        .order('created_at', { ascending: true })
        .limit(500);

      if (error) throw error;

      // IA-111: a inatividade vem da última MENSAGEM (mesma fonte do servidor).
      // Antes vinha de `updated_at` e qualquer edição de cadastro zerava o risco.
      const ids = (contacts || []).map((c) => c.id);
      let engagementByContact: Record<string, ContactEngagement> = {};
      try {
        engagementByContact = await fetchContactEngagement(ids);
      } catch {
        // Sem a leitura de mensagens, a lista continua: cada linha dirá que não há
        // histórico de interação em vez de inventar inatividade pelo cadastro.
      }

      const now = new Date();
      const churnRisks: ChurnRisk[] = (contacts || []).map((contact) =>
        computeChurnRisk(contact, now, engagementByContact[contact.id] ?? { lastMessageAt: null }),
      );

      // Sort by risk score descending
      churnRisks.sort((a, b) => b.riskScore - a.riskScore);
      setRisks(churnRisks);

      setStats(computeStats(churnRisks));
    } catch (err) {
      toast.error('Erro ao analisar risco de churn');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount padrão, sem estado derivado de props para sincronizar.
    analyzeChurnRisk();
  }, [analyzeChurnRisk]);

  /**
   * IA-112 — o número que a tela mostra depois de "Análise IA" é o que o backend
   * calculou. Antes o retorno era descartado e a tela só recalculava localmente,
   * de modo que o botão não mudava nada; no erro o toast ainda dizia "análise
   * local concluída com sucesso", escondendo a falha.
   */
  const applyAiResults = (results: AiChurnResult[]): number => {
    const byContact = new Map(results.map(r => [r.contactId, r]));
    let appliedCount = 0;
    const respondidoEm = new Date().toISOString();
    const merged = risks.map((risk): ChurnRisk => {
      const ai = byContact.get(risk.contactId);
      if (!ai) return risk;
      appliedCount += 1;
      return {
        ...risk,
        riskScore: ai.riskScore,
        riskLevel: ai.riskLevel,
        daysSinceLastMessage: ai.daysSinceLastMessage,
        totalMessages: ai.totalMessageCount ?? risk.totalMessages,
        reasons: ai.reasons && ai.reasons.length > 0 ? ai.reasons : risk.reasons,
        origin: 'calculado',
        originDetail: ORIGEM_SERVIDOR,
        originAt: respondidoEm,
      };
    });
    if (appliedCount === 0) return 0;
    merged.sort((a, b) => b.riskScore - a.riskScore);
    setRisks(merged);
    setStats(computeStats(merged));
    return appliedCount;
  };

  const runAIAnalysis = async () => {
    const contactIds = risks.slice(0, 20).map(r => r.contactId);
    if (contactIds.length === 0) {
      toast.error('Nenhum contato carregado para analisar.');
      return;
    }
    setAnalyzing(true);
    try {
      const { data, error } = await supabase.functions.invoke('ai-churn-analysis', {
        body: { contactIds }
      });
      if (error) throw error;

      const results = Array.isArray(data?.results) ? (data.results as AiChurnResult[]) : [];
      if (results.length === 0) {
        toast.error('O servidor não devolveu resultados de churn; os números locais foram mantidos.');
        return;
      }

      const appliedCount = applyAiResults(results);
      if (appliedCount === 0) {
        toast.error('O servidor não devolveu resultados para os contatos carregados; os números locais foram mantidos.');
        return;
      }
      toast.success(`Recálculo por regras aplicado a ${appliedCount} contato(s).`);
    } catch {
      toast.error('O recálculo por regras não pôde ser aplicado; os números locais foram mantidos.');
    } finally {
      setAnalyzing(false);
    }
  };

  const getRiskColor = (level: string) => {
    switch (level) {
      case 'critical': return 'bg-destructive text-destructive-foreground';
      case 'high': return 'bg-warning text-warning-foreground';
      case 'medium': return 'bg-accent text-accent-foreground';
      case 'low': return 'bg-success text-success-foreground';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  // Cor da BARRA pela mesma severidade do badge. O indicador do `Progress` é o
  // primeiro div filho, então a cor vai pelo seletor de filho. Antes a barra era
  // sempre azul (bg-primary do indicador) e risco baixo também usava bg-primary:
  // a barra e o badge ficavam fora do padrão de severidade mínima (verde/success,
  // como em AutoTicketClassifier) — e esta função existia mas nunca era chamada.
  const getRiskProgressColor = (score: number) => {
    if (score >= 80) return '[&>div]:bg-destructive';
    if (score >= 60) return '[&>div]:bg-warning';
    if (score >= 30) return '[&>div]:bg-accent';
    return '[&>div]:bg-success';
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10">
            <Brain className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold">Previsão de Churn</h2>
            <p className="text-sm text-muted-foreground">Índice de risco calculado por regra — não é previsão validada</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={analyzeChurnRisk} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          <Button size="sm" onClick={runAIAnalysis} disabled={analyzing} title="Recalcula no servidor por regras a partir das mensagens; não usa modelo de IA">
            {analyzing ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Brain className="w-4 h-4 mr-1" />}
            Recalcular por regras
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Total Analisados', value: stats.total, icon: Users, color: 'text-primary' },
          { label: 'Crítico', value: stats.critical, icon: AlertTriangle, color: 'text-destructive' },
          { label: 'Alto', value: stats.high, icon: ArrowUpRight, color: 'text-warning' },
          { label: 'Médio', value: stats.medium, icon: Clock, color: 'text-accent-foreground' },
          { label: 'Baixo', value: stats.low, icon: ArrowDownRight, color: 'text-success' },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2">
                <stat.icon className={`w-4 h-4 ${stat.color}`} />
                <div>
                  <p className="text-xl font-bold">{stat.value}</p>
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Risk List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-destructive" />
            Contatos em Risco ({risks.filter(r => r.riskScore > 30).length})
            <Badge variant="outline" className="text-3xs font-normal">Cálculo por regra</Badge>
          </CardTitle>
          <CardDescription>
            Contatos com maior índice de risco de churn (0–100, heurístico, não é probabilidade calibrada)
          </CardDescription>
          {/* IA-113 — método do índice na própria tela; <details> nativo dispensa TooltipProvider. */}
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none">Como é calculado</summary>
            <div className="mt-2 space-y-1">
              <p>{CHURN_INDEX_METHOD.summary}</p>
              <p>{CHURN_INDEX_METHOD.local}</p>
              <p>{CHURN_INDEX_METHOD.server}</p>
            </div>
          </details>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[400px]">
            <div className="space-y-2">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 bg-muted/50 animate-pulse rounded-lg" />
                ))
              ) : (
                risks.filter(r => r.riskScore > 20).slice(0, 50).map((risk) => (
                  <motion.div
                    key={risk.contactId}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: -10 }}
                    animate={prefersReducedMotion ? undefined : { opacity: 1, x: 0 }}
                    className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                  >
                    <Badge
                      className={`${getRiskColor(risk.riskLevel)} text-xs shrink-0`}
                      aria-label={`Índice de risco ${risk.riskScore} de 100`}
                    >
                      {`${risk.riskScore}/100`}
                    </Badge>
                    <InfoOriginBadge origin={risk.origin} at={risk.originAt} detail={risk.originDetail} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{risk.contactName}</p>
                      <p className="text-xs text-muted-foreground">{risk.phone}</p>
                      <Badge variant="outline" className="text-3xs px-1 py-0 mt-0.5 font-normal">
                        {rotuloOrigem(risk)}
                      </Badge>
                    </div>
                    <div className="w-24 hidden md:block">
                      <Progress 
                        value={risk.riskScore}
                        aria-label={`Risco de ${risk.contactName}`}
                        className={cn('h-2', getRiskProgressColor(risk.riskScore))}
                      />
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-muted-foreground">
                        {risk.daysSinceLastMessage === null
                          ? 'sem interação registrada'
                          : `${risk.daysSinceLastMessage}d sem contato`}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-1 justify-end">
                        {risk.reasons.slice(0, 2).map((reason, i) => (
                          <Badge key={i} variant="outline" className="text-3xs px-1 py-0">
                            {reason.length > 25 ? reason.substring(0, 25) + '...' : reason}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}
