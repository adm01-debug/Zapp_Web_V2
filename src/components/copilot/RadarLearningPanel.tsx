/**
 * CV-125–140 — Painel de aprendizado do RADAR.
 *
 * Reune as quatro frentes de desenvolvimento do vendedor que estavam sem tela:
 * treino (por que a sugestao apareceu), role-play (personas), funil de
 * conversao e melhoria continua. Alimentado pelos hooks de `@/hooks/copilot`;
 * o backend dessas frentes ainda nao existe, entao o conteudo so aparece com
 * `VITE_RADAR_MOCK=true` (demonstracao, com aviso de dados simulados).
 */
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { GraduationCap, MessagesSquare, Filter, TrendingUp, Loader2, ArrowRight } from 'lucide-react';
import { useTrainingMode } from '@/hooks/copilot/useTrainingMode';
import { useABTest } from '@/hooks/copilot/useABTest';
import { useRolePlaySimulator } from '@/hooks/copilot/useRolePlaySimulator';
import type { RolePlayCharacter } from '@/hooks/copilot/useRolePlaySimulator';
import { useConversionFunnelAnalysis } from '@/hooks/copilot/useConversionFunnelAnalysis';
import { useContinuousImprovement } from '@/hooks/copilot/useContinuousImprovement';
import { radarMockEnabled } from '@/hooks/copilot/radarMockData';

type Aba = 'treino' | 'roleplay' | 'funil' | 'melhoria';

const ABAS: Array<{ id: Aba; rotulo: string; Icone: typeof GraduationCap }> = [
  { id: 'treino', rotulo: 'Treino', Icone: GraduationCap },
  { id: 'roleplay', rotulo: 'Role-play', Icone: MessagesSquare },
  { id: 'funil', rotulo: 'Funil', Icone: Filter },
  { id: 'melhoria', rotulo: 'Melhoria', Icone: TrendingUp },
];

const PERSONAS: Array<{ id: RolePlayCharacter; rotulo: string }> = [
  { id: 'hr-budget-constrained', rotulo: 'RH com orcamento apertado' },
  { id: 'marketing-deadline-pressure', rotulo: 'Marketing com prazo' },
  { id: 'procurement-skeptical', rotulo: 'Compras cetico' },
  { id: 'ceo-time-limited', rotulo: 'CEO sem tempo' },
  { id: 'reseller-price-hunter', rotulo: 'Revendedor caca-preco' },
];

function formatarMinutos(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto === 0 ? `${h}h` : `${h}h ${resto}min`;
}

function EstadoVazio({ texto }: { texto: string }) {
  return <p className="text-xs text-muted-foreground px-3 py-2">{texto}</p>;
}

function Carregando() {
  return (
    <p className="text-xs text-muted-foreground flex items-center gap-1.5 px-3 py-2">
      <Loader2 className="h-3 w-3 animate-spin" /> Carregando…
    </p>
  );
}

function Erro({ mensagem }: { mensagem: string }) {
  return <p className="text-xs text-destructive px-3 py-2">{mensagem}</p>;
}

export interface RadarLearningPanelProps {
  vendorId?: string;
  className?: string;
}

export function RadarLearningPanel({ vendorId = 'default', className }: RadarLearningPanelProps) {
  const [aba, setAba] = useState<Aba>('treino');

  if (!radarMockEnabled()) {
    return (
      <div className={cn('rounded-md border bg-card py-1', className)}>
        <EstadoVazio texto="O treino, o role-play e o funil do RADAR ainda não estão disponíveis." />
      </div>
    );
  }

  return (
    <div className={cn('rounded-md border bg-card', className)}>
      <p className="border-b bg-warning/10 px-3 py-1.5 text-xs text-foreground">
        Demonstração: os dados abaixo são simulados.
      </p>
      <div role="tablist" aria-label="Aprendizado do RADAR" className="flex gap-1 border-b px-2 py-1.5">
        {ABAS.map(({ id, rotulo, Icone }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => setAba(id)}
            className={cn(
              'flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors',
              aba === id
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            <Icone className="h-3 w-3" />
            {rotulo}
          </button>
        ))}
      </div>

      <div className="py-2">
        {aba === 'treino' && <AbaTreino />}
        {aba === 'roleplay' && <AbaRolePlay vendorId={vendorId} />}
        {aba === 'funil' && <AbaFunil vendorId={vendorId} />}
        {aba === 'melhoria' && <AbaMelhoria vendorId={vendorId} />}
      </div>
    </div>
  );
}

function AbaTreino() {
  const { isEnabled, toggle, getExplanation } = useTrainingMode();
  const { activeVariant, recordExposure } = useABTest('copilot-learning-panel', ['controle', 'explicita']);

  useEffect(() => {
    recordExposure();
    // recordExposure é estável (closure sem deps mutáveis); roda uma vez por montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const explicacao = getExplanation('sugestao-atual');

  return (
    <div className="space-y-2 px-3">
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium">Modo treino — explicar cada sugestao</span>
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={toggle}
          aria-label="Ativar modo treino"
          className="h-4 w-4 accent-primary"
        />
      </label>

      {!isEnabled && (
        <EstadoVazio texto="Ligue o modo treino para ver por que cada sugestao foi gerada." />
      )}

      {isEnabled && explicacao && (
        <div className="rounded border bg-muted/40 p-2 space-y-1.5">
          <p className="text-xs text-foreground leading-relaxed">{explicacao.reasoning}</p>
          <div className="flex flex-wrap gap-1">
            {explicacao.triggerSignals.map((sinal) => (
              <span
                key={sinal}
                className="rounded-full bg-background border px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                {sinal}
              </span>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground">
            Confiança {Math.round(explicacao.confidenceScore * 100)}% ·{' '}
            {explicacao.alternativeCount} alternativa(s) descartada(s) · variante {activeVariant}
          </p>
        </div>
      )}
    </div>
  );
}

function AbaRolePlay({ vendorId }: { vendorId: string }) {
  const { session, isStarting, isSending, error, startSession, sendMessage, endSession } =
    useRolePlaySimulator({ vendorId });
  const [texto, setTexto] = useState('');

  if (error) return <Erro mensagem={error} />;

  if (!session) {
    return (
      <div className="space-y-1.5 px-3">
        <p className="text-xs text-muted-foreground">Escolha a persona do comprador:</p>
        {isStarting && <Carregando />}
        {PERSONAS.map(({ id, rotulo }) => (
          <button
            key={id}
            type="button"
            disabled={isStarting}
            onClick={() => startSession(id)}
            className="block w-full rounded border px-2 py-1 text-left text-xs hover:bg-muted disabled:opacity-50"
          >
            {rotulo}
          </button>
        ))}
      </div>
    );
  }

  const encerrada = session.endedAt !== null;

  return (
    <div className="space-y-2 px-3">
      <p className="text-[11px] text-muted-foreground">{session.characterDescription}</p>

      <div className="max-h-44 space-y-1.5 overflow-y-auto">
        {session.messages.map((m, i) => (
          <div
            key={`${m.timestamp}-${i}`}
            className={cn(
              'rounded px-2 py-1 text-xs',
              m.role === 'vendor' ? 'bg-primary/10 ml-6' : 'bg-muted mr-6',
            )}
          >
            {m.text}
          </div>
        ))}
        {isSending && <Carregando />}
      </div>

      {session.radarHints.length > 0 && !encerrada && (
        <div className="rounded border border-dashed p-1.5">
          <p className="text-[10px] font-medium text-muted-foreground uppercase">Dicas do RADAR</p>
          {session.radarHints.map((d) => (
            <p key={d} className="text-[11px] text-foreground">
              · {d}
            </p>
          ))}
        </div>
      )}

      {encerrada ? (
        <div className="space-y-1">
          <p className="text-xs font-semibold">Pontuacao: {session.score ?? 0}/100</p>
          <button
            type="button"
            onClick={() => setTexto('')}
            className="text-xs text-primary underline"
          >
            Encerrar sessao simulada
          </button>
        </div>
      ) : (
        <form
          className="flex gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (!texto.trim()) return;
            void sendMessage(texto.trim());
            setTexto('');
          }}
        >
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Sua resposta ao comprador…"
            aria-label="Resposta do vendedor"
            className="flex-1 rounded border bg-background px-2 py-1 text-xs"
          />
          <button
            type="submit"
            disabled={isSending || !texto.trim()}
            className="rounded bg-primary px-2 py-1 text-xs text-primary-foreground disabled:opacity-50"
          >
            <ArrowRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => void endSession()}
            className="rounded border px-2 py-1 text-xs"
          >
            Encerrar
          </button>
        </form>
      )}
    </div>
  );
}

function AbaFunil({ vendorId }: { vendorId: string }) {
  const { funnel, isFetching, error, fetchFunnel } = useConversionFunnelAnalysis({ vendorId });

  useEffect(() => {
    void fetchFunnel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) return <Erro mensagem={error} />;
  if (isFetching && !funnel) return <Carregando />;
  if (!funnel) return <EstadoVazio texto="Sem dados de funil." />;
  if (funnel.stages.length === 0) return <EstadoVazio texto="Nenhuma conversa no periodo." />;

  return (
    <div className="space-y-2 px-3">
      <p className="text-[11px] text-muted-foreground">
        Ultimos {funnel.periodDays} dias · conversao total {funnel.overallConversionRate}% · gargalo{' '}
        <span className="font-medium text-foreground">{funnel.weakestStage}</span>
      </p>
      <div className="space-y-1">
        {funnel.stages.map((s, i) => (
          <div key={s.stage} className="space-y-0.5">
            <div className="flex items-baseline justify-between text-xs">
              <span className="font-medium">{s.label}</span>
              <span className="tabular-nums text-muted-foreground">
                {s.totalConversations}
                {i < funnel.stages.length - 1 && ` → ${s.conversionRate}%`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-muted">
              <div
                className={cn(
                  'h-full rounded',
                  s.stage === funnel.weakestStage ? 'bg-destructive' : 'bg-primary',
                )}
                style={{
                  width: `${(s.totalConversations / (funnel.stages[0]?.totalConversations || 1)) * 100}%`,
                }}
              />
            </div>
            {s.topDropOffReason && (
              <p className="text-[10px] text-muted-foreground">
                Perda: {s.topDropOffReason} · {formatarMinutos(s.avgTimeInStageMs)} no estagio
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function AbaMelhoria({ vendorId }: { vendorId: string }) {
  const { gaps, isFetching, error, fetchGaps, acknowledgeGap } = useContinuousImprovement({ vendorId });
  const [ocupado, setOcupado] = useState<string | null>(null);

  useEffect(() => {
    void fetchGaps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) return <Erro mensagem={error} />;
  if (isFetching && gaps.length === 0) return <Carregando />;
  if (gaps.length === 0) return <EstadoVazio texto="Nenhum ponto de melhoria identificado." />;

  return (
    <div className="space-y-1.5 px-3">
      {gaps.map((g) => (
        <div key={g.gapId} className="rounded border p-2 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold">{g.area}</span>
            <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium">
              +{g.expectedUpliftPct}%
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">{g.description}</p>
          <p className="text-[11px] text-foreground">
            <span className="font-medium">Acao: </span>
            {g.suggestedAction}
          </p>
          <button
            type="button"
            disabled={ocupado === g.gapId}
            onClick={async () => {
              setOcupado(g.gapId);
              await acknowledgeGap(g.gapId);
              setOcupado(null);
            }}
            className="text-[11px] text-primary underline disabled:opacity-50"
          >
            {ocupado === g.gapId ? 'Reconhecendo…' : 'Marcar como tratado'}
          </button>
        </div>
      ))}
    </div>
  );
}
