import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeftRight, History, Loader2, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { type AnalysisData, type AgentPerformance, statusConfig, sentimentConfig, departmentConfig, urgencyConfig } from './analysisConfigs';
import { SentimentEmoji } from '@/components/inbox/SentimentIndicator';
import { type AnalysisFreshnessSource, getAnalysisFreshness, staleLabel } from './analysisFreshness';
import { cn } from '@/lib/utils';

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

// IA-069 — filtro do histórico: 'todos' ou uma chave de `sentimentConfig`.
type FiltroSentimento = 'todos' | 'positivo' | 'neutro' | 'negativo' | 'critico';

const FILTROS: Array<{ chave: FiltroSentimento; rotulo: string }> = [
  { chave: 'todos', rotulo: 'Todas' },
  { chave: 'positivo', rotulo: 'Positivo' },
  { chave: 'neutro', rotulo: 'Neutro' },
  { chave: 'negativo', rotulo: 'Negativo' },
  { chave: 'critico', rotulo: 'Crítico' },
];

/** IA-069 — pontos-chave que só existem em uma das duas análises comparadas. */
function pontosExclusivos(base: readonly string[], outra: readonly string[]) {
  const normalizar = (texto: string) => texto.trim().toLowerCase();
  const naOutra = new Set(outra.map(normalizar));
  return base.filter((ponto) => !naOutra.has(normalizar(ponto)));
}

function dataCurta(iso: string) {
  return format(new Date(iso), "dd 'de' MMM, HH:mm", { locale: ptBR });
}

/** IA-069 — comparação entre duas análises anteriores, sem gerar nada na IA. */
function ComparacaoPainel({
  primeira,
  segunda,
  onLimpar,
}: {
  primeira: HistoryItem;
  segunda: HistoryItem;
  onLimpar: () => void;
}) {
  const scoreA = primeira.sentiment_score;
  const scoreB = segunda.sentiment_score;
  const deltaScore = scoreA == null || scoreB == null ? null : scoreB - scoreA;
  const seta = deltaScore == null || deltaScore === 0 ? '=' : deltaScore > 0 ? '↑' : '↓';

  const linhas: Array<{ rotulo: string; a: string; b: string }> = [
    { rotulo: 'Sentimento', a: sentimentConfig[primeira.sentiment]?.label ?? primeira.sentiment, b: sentimentConfig[segunda.sentiment]?.label ?? segunda.sentiment },
    { rotulo: 'Status', a: statusConfig[primeira.status]?.label ?? primeira.status, b: statusConfig[segunda.status]?.label ?? segunda.status },
    { rotulo: 'Urgência', a: primeira.urgency ? (urgencyConfig[primeira.urgency]?.label ?? primeira.urgency) : '—', b: segunda.urgency ? (urgencyConfig[segunda.urgency]?.label ?? segunda.urgency) : '—' },
    { rotulo: 'Mensagens', a: primeira.message_count == null ? '—' : String(primeira.message_count), b: segunda.message_count == null ? '—' : String(segunda.message_count) },
  ];

  const entraram = pontosExclusivos(segunda.key_points, primeira.key_points);
  const sairam = pontosExclusivos(primeira.key_points, segunda.key_points);

  return (
    <div data-testid="historico-comparacao" className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">Comparando duas análises</span>
        <button
          type="button"
          onClick={onLimpar}
          aria-label="Limpar comparação"
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-3xs text-muted-foreground">
        <span>{dataCurta(primeira.created_at)}</span>
        <span className="text-right">{dataCurta(segunda.created_at)}</span>
      </div>

      <div className="space-y-1">
        {linhas.map((linha) => (
          <div key={linha.rotulo} className="grid grid-cols-2 gap-2 text-3xs">
            <span className="truncate text-muted-foreground">
              {linha.rotulo}: <span className="text-foreground">{linha.a}</span>
            </span>
            <span className="truncate text-right text-muted-foreground">
              {linha.rotulo}: <span className="text-foreground">{linha.b}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="text-3xs text-muted-foreground">
        Sentimento:{' '}
        {deltaScore == null ? (
          <span>sem nota nas duas análises — não inventamos variação</span>
        ) : (
          <span className={cn('font-medium', deltaScore > 0 ? 'text-success' : deltaScore < 0 ? 'text-destructive' : 'text-muted-foreground')}>
            {seta} {Math.abs(deltaScore)} p.p. ({scoreA}% → {scoreB}%)
          </span>
        )}
      </div>

      {(entraram.length > 0 || sairam.length > 0) && (
        <div className="space-y-1 text-3xs">
          {entraram.length > 0 && (
            <p className="text-muted-foreground">
              Entraram: <span className="text-foreground">{entraram.join(' · ')}</span>
            </p>
          )}
          {sairam.length > 0 && (
            <p className="text-muted-foreground">
              Saíram: <span className="text-foreground">{sairam.join(' · ')}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function HistoryTab({ analyses, historyLoading, onLoadHistory, messages }: HistoryTabProps) {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroSentimento>('todos');
  const [comparando, setComparando] = useState<string[]>([]);

  const contagem = useMemo(() => {
    const mapa: Record<string, number> = { todos: analyses.length };
    for (const item of analyses) mapa[item.sentiment] = (mapa[item.sentiment] ?? 0) + 1;
    return mapa;
  }, [analyses]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return analyses.filter((item) => {
      if (filtro !== 'todos' && item.sentiment !== filtro) return false;
      if (!termo) return true;
      return (
        item.summary.toLowerCase().includes(termo) ||
        item.topics.some((topico) => topico.toLowerCase().includes(termo)) ||
        item.key_points.some((ponto) => ponto.toLowerCase().includes(termo))
      );
    });
  }, [analyses, busca, filtro]);

  const par = comparando
    .map((id) => analyses.find((item) => item.id === id))
    .filter((item): item is HistoryItem => Boolean(item));

  const alternarComparacao = (id: string) => {
    setComparando((atual) => {
      if (atual.includes(id)) return atual.filter((alvo) => alvo !== id);
      // Duas por vez: a terceira escolha substitui a mais antiga.
      return [...atual, id].slice(-2);
    });
  };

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
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar no histórico"
            aria-label="Buscar no histórico de análises"
            className="h-8 rounded-lg pl-8 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {FILTROS.map((opcao) => {
            const total = contagem[opcao.chave] ?? 0;
            const ativo = filtro === opcao.chave;
            return (
              <button
                key={opcao.chave}
                type="button"
                onClick={() => setFiltro(opcao.chave)}
                aria-pressed={ativo}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-3xs transition-colors',
                  ativo
                    ? 'border-primary/40 bg-primary/15 text-foreground'
                    : 'border-border/60 text-muted-foreground hover:bg-muted',
                  opcao.chave !== 'todos' && total === 0 && 'opacity-40',
                )}
              >
                {opcao.rotulo} {opcao.chave === 'todos' ? '' : total > 0 ? `(${total})` : '(0)'}
              </button>
            );
          })}
        </div>
      </div>

      {par.length === 2 && (
        <ComparacaoPainel primeira={par[0]} segunda={par[1]} onLimpar={() => setComparando([])} />
      )}

      {visiveis.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">Nenhuma análise com esse filtro</p>
      ) : (
        visiveis.map((item) => {
          const marcada = comparando.includes(item.id);
          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                'cursor-pointer rounded-xl border border-border/50 bg-muted/30 p-3 transition-colors hover:bg-muted/50',
                marcada && 'border-primary/50 bg-primary/10',
              )}
              onClick={() =>
                onLoadHistory({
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
                })
              }
            >
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-3xs text-muted-foreground">{dataCurta(item.created_at)}</span>
                  {item.department && departmentConfig[item.department] && (
                    <Badge variant="outline" className={`${departmentConfig[item.department].color} text-3xs px-1.5 py-0`}>
                      <span className="mr-0.5">{departmentConfig[item.department].emoji}</span>
                      {departmentConfig[item.department].label}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={marcada ? `Remover ${dataCurta(item.created_at)} da comparação` : `Comparar análise de ${dataCurta(item.created_at)}`}
                    aria-pressed={marcada}
                    onClick={(evento) => {
                      evento.stopPropagation();
                      alternarComparacao(item.id);
                    }}
                    className={cn(
                      'rounded-md p-1 transition-colors hover:bg-muted',
                      marcada ? 'text-primary' : 'text-muted-foreground',
                    )}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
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
          );
        })
      )}
    </div>
  );
}
