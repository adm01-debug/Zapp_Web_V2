import { useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeftRight, History, Loader2, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type AnalysisData, type AgentPerformance, statusConfig, sentimentConfig, departmentConfig } from './analysisConfigs';
import { SentimentEmoji } from '@/components/inbox/SentimentIndicator';
import { type AnalysisFreshnessSource, getAnalysisFreshness, staleLabel } from './analysisFreshness';

interface HistoryItem {
  id: string;
  summary: string;
  status: string;
  key_points: string[];
  next_steps: string[];
  sentiment: string;
  sentiment_score: number | null;
  topics: string[];
  urgency: string | null;
  customer_satisfaction: number | null;
  message_count: number | null;
  created_at: string;
  department?: string;
  relationship_type?: string;
  // IA-026 — campos opcionais também ficam guardados no histórico; sem eles,
  // reabrir a análise perdia desempenho, risco de churn e oportunidade de venda.
  agent_performance?: unknown;
  churn_risk?: string | null;
  sales_opportunity?: string | null;
  // IA-070 — recorte analisado (impressão digital) e instante da análise.
  coverage?: unknown;
  analyzed_at?: string | null;
}

/** IA-069 — do registro salvo para o formato que o painel carrega. */
export function historyItemToAnalysis(item: HistoryItem): AnalysisData {
  return {
    analysisId: item.id,
    department: item.department,
    relationshipType: item.relationship_type,
    summary: item.summary,
    status: item.status,
    keyPoints: item.key_points,
    nextSteps: item.next_steps,
    sentiment: item.sentiment,
    sentimentScore: item.sentiment_score ?? undefined,
    topics: item.topics,
    urgency: item.urgency ?? undefined,
    customerSatisfaction: item.customer_satisfaction ?? undefined,
    agentPerformance: (item.agent_performance as AgentPerformance | null | undefined) ?? null,
    churnRisk: item.churn_risk ?? undefined,
    salesOpportunity: item.sales_opportunity ?? undefined,
  };
}

export type { HistoryItem };

interface HistoryTabProps {
  analyses: HistoryItem[];
  historyLoading: boolean;
  onLoadHistory: (item: AnalysisData) => void;
  /** Mensagens visíveis: com elas cada item mostra se ficou desatualizado (IA-070). */
  messages?: ReadonlyArray<{ created_at: string }>;
}

/** IA-070 — rótulo por item quando chegaram mensagens depois da análise. */
function StaleBadge({ item, messages }: { item: AnalysisFreshnessSource; messages?: ReadonlyArray<{ created_at: string }> }) {
  if (!messages) return null;
  const freshness = getAnalysisFreshness(item, messages);
  if (!freshness.stale) return null;
  return (
    <Badge variant="outline" className="text-3xs border-warning/30 bg-warning/10 text-warning">
      {staleLabel(freshness.newMessages)}
    </Badge>
  );
}

/** IA-069 — comparação de duas análises antigas, sem chamar a IA de novo. */
function linhaComparada(label: string, a: string | number | null, b: string | number | null) {
  const diferente = a !== b;
  return (
    <tr className="border-b border-border/40 last:border-0">
      <th scope="row" className="py-1.5 pr-2 text-left font-medium text-muted-foreground">{label}</th>
      <td className={diferente ? 'py-1.5 pr-2 text-foreground' : 'py-1.5 pr-2 text-muted-foreground'}>{a ?? '—'}</td>
      <td className={diferente ? 'py-1.5 text-foreground' : 'py-1.5 text-muted-foreground'}>{b ?? '—'}</td>
    </tr>
  );
}

function ComparacaoAnalises({ a, b, onFechar }: { a: HistoryItem; b: HistoryItem; onFechar: () => void }) {
  const num = (v: number | null | undefined) => (v == null ? null : v);
  return (
    <div className="mb-3 rounded-xl border border-primary/30 bg-primary/5 p-3" data-testid="comparacao-analises">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold text-foreground">Comparando 2 análises</p>
        <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs gap-1" onClick={onFechar}>
          <X className="h-3 w-3" />
          Fechar
        </Button>
      </div>
      <table className="w-full text-3xs">
        <thead>
          <tr className="border-b border-border/60">
            <th scope="col" className="pb-1 pr-2 text-left font-medium text-muted-foreground">Campo</th>
            <th scope="col" className="pb-1 pr-2 text-left font-medium text-muted-foreground">
              {format(new Date(a.created_at), "dd/MM HH:mm", { locale: ptBR })}
            </th>
            <th scope="col" className="pb-1 text-left font-medium text-muted-foreground">
              {format(new Date(b.created_at), "dd/MM HH:mm", { locale: ptBR })}
            </th>
          </tr>
        </thead>
        <tbody>
          {linhaComparada('Sentimento', a.sentiment, b.sentiment)}
          {linhaComparada('Nota', a.sentiment_score == null ? null : `${a.sentiment_score}%`, b.sentiment_score == null ? null : `${b.sentiment_score}%`)}
          {linhaComparada('Status', statusConfig[a.status]?.label ?? a.status, statusConfig[b.status]?.label ?? b.status)}
          {linhaComparada('Urgência', a.urgency, b.urgency)}
          {linhaComparada('Mensagens', num(a.message_count), num(b.message_count))}
          {linhaComparada('Satisfação', num(a.customer_satisfaction), num(b.customer_satisfaction))}
          {linhaComparada('Risco de churn', a.churn_risk ?? null, b.churn_risk ?? null)}
          {linhaComparada('Tópicos', a.topics?.length ? a.topics.join(', ') : null, b.topics?.length ? b.topics.join(', ') : null)}
        </tbody>
      </table>
      <div className="mt-2 space-y-1.5 text-3xs leading-relaxed">
        <p><span className="font-medium text-muted-foreground">Resumo antigo:</span> {a.summary}</p>
        <p><span className="font-medium text-muted-foreground">Resumo mais recente:</span> {b.summary}</p>
      </div>
    </div>
  );
}

export function HistoryTab({ analyses, historyLoading, onLoadHistory, messages }: HistoryTabProps) {
  // IA-069 — filtrar e comparar análises antigas é local: nenhuma chamada de IA nova.
  const [busca, setBusca] = useState('');
  const [departamento, setDepartamento] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [comparando, setComparando] = useState(false);

  const termo = busca.trim().toLowerCase();
  const departamentos = Array.from(new Set(analyses.map(i => i.department).filter((d): d is string => !!d && !!departmentConfig[d])));
  const filtradas = analyses.filter(item => {
    if (departamento && item.department !== departamento) return false;
    if (!termo) return true;
    return [item.summary, ...(item.topics ?? []), ...(item.key_points ?? [])].join(' ').toLowerCase().includes(termo);
  });

  const alternarSelecao = (id: string) => {
    setSelecionados(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      // Só duas colunas: ao escolher a terceira, a mais antiga sai da comparação.
      return prev.length >= 2 ? [prev[1], id] : [...prev, id];
    });
  };

  const [primeira, segunda] = selecionados.map(id => analyses.find(i => i.id === id));

  if (historyLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (analyses.length === 0) {
    return (
      <div className="py-8 text-center">
        <History className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Nenhuma análise anterior</p>
        <p className="mt-1 text-xs text-muted-foreground">Clique em &quot;Analisar&quot; para criar a primeira</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2" data-testid="historico-filtros">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={e => setBusca(e.target.value)}
              aria-label="Filtrar histórico de análises"
              placeholder="Filtrar por assunto, tópico ou ponto-chave..."
              className="h-7 pl-7 text-xs"
            />
          </div>
          <Button
            variant={comparando ? 'secondary' : 'outline'}
            size="sm"
            className="h-7 shrink-0 gap-1 px-2 text-xs"
            disabled={selecionados.length !== 2}
            onClick={() => setComparando(v => !v)}
            title={selecionados.length === 2
              ? 'Comparar as duas análises marcadas'
              : 'Marque duas análises para comparar'}
          >
            <ArrowLeftRight className="h-3 w-3" />
            Comparar{selecionados.length > 0 ? ` (${selecionados.length})` : ''}
          </Button>
        </div>
        {departamentos.length > 1 && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              onClick={() => setDepartamento(null)}
              aria-pressed={departamento === null}
              className={`rounded-full border px-2 py-0.5 text-3xs transition-colors ${departamento === null ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              Todos
            </button>
            {departamentos.map(d => (
              <button
                key={d}
                onClick={() => setDepartamento(departamento === d ? null : d)}
                aria-pressed={departamento === d}
                className={`rounded-full border px-2 py-0.5 text-3xs transition-colors ${departamento === d ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}
              >
                {departmentConfig[d].emoji} {departmentConfig[d].label}
              </button>
            ))}
          </div>
        )}
      </div>

      {comparando && primeira && segunda && (
        <ComparacaoAnalises a={primeira} b={segunda} onFechar={() => setComparando(false)} />
      )}

      {filtradas.length === 0 && (
        <p className="py-4 text-center text-xs text-muted-foreground">
          Nenhuma análise combina com o filtro atual
        </p>
      )}

      {filtradas.map((item) => (
        <motion.div
          key={item.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`cursor-pointer rounded-xl border bg-muted/30 p-3 transition-colors hover:bg-muted/50 ${selecionados.includes(item.id) ? 'border-primary/50 bg-primary/5' : 'border-border/50'}`}
          onClick={() => onLoadHistory(historyItemToAnalysis(item))}
        >
          <div className="mb-2 flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-3xs text-muted-foreground">
                {format(new Date(item.created_at), "dd 'de' MMM, HH:mm", { locale: ptBR })}
              </span>
              {item.department && departmentConfig[item.department] && (
                <Badge variant="outline" className={`${departmentConfig[item.department].color} text-3xs px-1.5 py-0`}>
                  <span className="mr-0.5">{departmentConfig[item.department].emoji}</span>
                  {departmentConfig[item.department].label}
                </Badge>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {/* IA-069 — marcar para comparar não abre a análise (o clique do card carrega). */}
              <button
                onClick={e => { e.stopPropagation(); alternarSelecao(item.id); }}
                aria-pressed={selecionados.includes(item.id)}
                aria-label={`Marcar análise de ${format(new Date(item.created_at), 'dd/MM HH:mm')} para comparar`}
                className={`rounded p-1 transition-colors ${selecionados.includes(item.id) ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <ArrowLeftRight className="h-3 w-3" />
              </button>
              <span data-testid="analise-historico-sentimento"><SentimentEmoji sentiment={item.sentiment} animated={false} /></span>
              <Badge variant="outline" className={`text-3xs ${sentimentConfig[item.sentiment]?.color || ''}`}>
                {item.sentiment_score == null ? '—' : `${item.sentiment_score}%`}
              </Badge>
            </div>
          </div>
          <p className="line-clamp-2 text-xs leading-relaxed">{item.summary}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <Badge variant="secondary" className="text-3xs">{item.message_count == null ? '—' : `${item.message_count} msgs`}</Badge>
            {statusConfig[item.status] && (
              <Badge variant="outline" className={`text-3xs ${statusConfig[item.status].className}`}>
                {statusConfig[item.status].label}
              </Badge>
            )}
            <StaleBadge item={item} messages={messages} />
          </div>
        </motion.div>
      ))}
    </div>
  );
}
