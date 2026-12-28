import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Brain, Send, Loader2, MessageSquare, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { WARROOM_MAX_ROWS, type WarRoomAgentRpcRow, type WarRoomQueueRpcRow } from '@/hooks/business/useWarRoomData';
import { parseShiftWindow, resolveManagerialPeriod, resolveShiftPeriod, type ManagerialPeriodRange } from '@/lib/managerialPeriods';

interface InsightResult {
  question: string;
  answer: string;
  timestamp: Date;
  /** IA-079 — falha (leitura ou IA) aparece como erro, nunca como insight neutro. */
  isError?: boolean;
}

/** IA-079 — erro com texto apresentável ao supervisor. */
class CopilotError extends Error {}

const QUICK_QUESTIONS = [
  'Quais filas estão em risco de SLA?',
  'Quem está com maior backlog?',
  'Quantas conversas estão sem resposta há mais de 1h?',
  'Qual atendente tem melhor performance hoje?',
  'Quais são os motivos de encerramento mais comuns?',
];

interface ManagerialMetrics {
  queueNames: string[];
  activeAgents: Array<{ name: string; role: string }>;
  messagesLast24h: number;
  /** IA-118 — mensagens desde 00:00 de hoje em São Paulo; `null` = não medido. */
  messagesToday: number | null;
  last24h: ManagerialPeriodRange;
  today: ManagerialPeriodRange;
  /**
   * IA-118 — recorte "expediente": `null` quando não há expediente configurado para
   * hoje (ou a janela não foi medida). Nunca um horário comercial inventado.
   */
  shift: ManagerialPeriodRange | null;
  /** Mensagens dentro do expediente; `null` = não medido. */
  messagesShift: number | null;
  /** `true` quando o dia TEM expediente configurado, mesmo que a janela ainda não tenha mensagem lida. */
  shiftConfigured: boolean;
  /** `null` = não medido (erro, sem permissão — a RPC devolve `[]` — ou resposta fora do formato). */
  queues: WarRoomQueueRpcRow[] | null;
  /** `null` = não medido, pelos mesmos motivos de `queues`. */
  agents: WarRoomAgentRpcRow[] | null;
  now: Date;
}

/** Limites de linhas no prompt (controle de tamanho do contexto enviado ao modelo). */
const CONTEXT_MAX_QUEUES = 20;
const CONTEXT_MAX_AGENTS = 50;

/**
 * A5 / IA-117 — lê as linhas de uma RPC do War Room sem nunca transformar falha em zero.
 * Erro, exceção, resposta que não é lista, lista vazia (o guard `is_admin_or_supervisor`
 * devolve `[]` em vez de erro) ou lista acima do teto viram `null` = "não medido".
 */
async function readWarRoomRows<T>(call: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[] | null> {
  try {
    const { data, error } = await call;
    if (error || !Array.isArray(data) || data.length === 0 || data.length > WARROOM_MAX_ROWS) return null;
    return data as T[];
  } catch {
    return null;
  }
}

const orNotMeasured = (value: number | null | undefined, suffix = '') =>
  value === null || value === undefined ? 'não medido' : `${value}${suffix}`;

function limitedLines<T>(rows: T[], max: number, line: (row: T) => string): string[] {
  const lines = rows.slice(0, max).map(row => `  - ${line(row)}`);
  if (rows.length > max) lines.push(`  - (mostrando ${max} de ${rows.length})`);
  return lines;
}

/**
 * IA-117/IA-118 — janelas da consulta gerencial, pelo contrato único de
 * `managerialPeriods` ("hoje" = dia em São Paulo; "últimas 24h" = janela móvel).
 * Fica fora do corpo do componente para não ler o relógio durante o render
 * (regra react-hooks/purity).
 */
function managerialWindow(): { now: Date; last24h: ManagerialPeriodRange; today: ManagerialPeriodRange } {
  const now = new Date();
  return { now, last24h: resolveManagerialPeriod('last24h', now), today: resolveManagerialPeriod('today', now) };
}

/**
 * IA-117 — a resposta gerencial precisa ser reprodutível: o contexto declara a
 * consulta feita, o período, a amostra e o que NÃO foi medido. Antes o prompt só
 * mandava "responder com base nos dados reais" sem dizer quais existiam, e o
 * copiloto respondia sobre SLA, backlog e motivos de encerramento sem base alguma.
 */
function buildManagerialContext({ queueNames, activeAgents, messagesLast24h, messagesToday, last24h, today, shift, messagesShift, shiftConfigured, queues, agents, now }: ManagerialMetrics): string {
  const lines = [
    'Consulta gerencial (base reproduzível):',
    `- Período: ${last24h.label} [${last24h.since.toISOString()} a ${now.toISOString()}]`,
    `- Amostra: ${queueNames.length} fila(s), ${activeAgents.length} agente(s) ativo(s)`,
    `- Mensagens no período: ${messagesLast24h}`,
    // IA-118 — "hoje" é o dia de calendário em São Paulo, não as últimas 24h.
    `- Período "hoje": ${today.label} [${today.since.toISOString()} a ${now.toISOString()}] (fuso America/Sao_Paulo)`,
    `- Mensagens hoje: ${orNotMeasured(messagesToday)}`,
    // IA-118 — expediente = união das janelas das conexões conectadas (managerial_shift_window).
    shift
      ? `- Período "expediente": ${shift.label} [${shift.since.toISOString()} a ${shift.until.toISOString()}]`
      : shiftConfigured
        ? '- Período "expediente": a janela do dia existe, mas não foi lida nesta consulta — não medido'
        : '- Período "expediente": nenhuma conexão conectada tem horário aberto hoje — não medido',
    `- Mensagens no expediente: ${orNotMeasured(messagesShift)}`,
    `- Filas: ${queueNames.join(', ') || 'nenhuma'}`,
    `- Agentes ativos: ${activeAgents.map(a => `${a.name} (${a.role})`).join(', ') || 'nenhum'}`,
  ];

  // A5 / IA-117 — cada bloco declara a própria janela (filas = agora; agentes = dia em SP).
  if (queues) {
    lines.push(`- Filas (estado atual em ${now.toISOString()}, filas ativas; fonte warroom_queue_stats):`);
    lines.push(...limitedLines(queues, CONTEXT_MAX_QUEUES, q =>
      `${q.name}: aguardando ${q.waiting}, em atendimento ${q.inProgress}, SLA de 1ª resposta estourado ${q.slaBreaches}, ` +
      `em risco de SLA (≥80% do prazo) ${orNotMeasured(q.slaWarnings)}, espera média ${orNotMeasured(q.avgWaitTime, ' min')}`));
  }
  if (agents) {
    lines.push('- Agentes (dia corrente, fuso America/Sao_Paulo; fonte warroom_agent_today):');
    lines.push(...limitedLines(agents, CONTEXT_MAX_AGENTS, a =>
      `${a.name}: conversas abertas ${a.activeChats}/${a.maxChats}, resolvidas hoje ${a.resolvedToday}, ` +
      `mediana da 1ª resposta ${orNotMeasured(a.avgResponseTime, ' s')}, CSAT ${orNotMeasured(a.satisfaction, '%')}`));
  }

  const notMeasured = [
    ...(queues ? [] : ['SLA, backlog e tempo de espera por fila']),
    ...(agents ? [] : ['backlog e desempenho por agente']),
    'contagem de conversas sem resposta há mais de 1h',
    'tempo de atendimento',
    'motivos de encerramento',
  ];
  lines.push(`Não medido nesta consulta: ${notMeasured.join(', ')}.`);
  return lines.join('\n');
}

export function SupervisorCopilot() {
  const [question, setQuestion] = useState('');
  const [insights, setInsights] = useState<InsightResult[]>([]);
  const [loading, setLoading] = useState(false);

  const askQuestion = async (q?: string) => {
    const query = q || question;
    if (!query.trim()) return;
    setLoading(true);
    setQuestion('');
    const { now, last24h, today } = managerialWindow();

    try {
      // Build context from real data — a consulta, o período e a amostra ficam
      // explícitos no contexto para que a resposta seja reproduzível (IA-117).
      const [queueData, agentData, messageData, messageTodayData, shiftData, queueStats, agentToday] = await Promise.all([
        supabase.from('queues').select('id, name').limit(20),
        supabase.from('profiles').select('id, name, role, is_active').eq('is_active', true).limit(50),
        supabase.from('messages').select('id', { count: 'exact', head: true })
          .gte('created_at', last24h.since.toISOString()),
        supabase.from('messages').select('id', { count: 'exact', head: true })
          .gte('created_at', today.since.toISOString()),
        // IA-118 — janela de expediente vigente, montada no servidor a partir de
        // `business_hours` das conexões conectadas (fuso, dia da semana e noite virada).
        // Erro aqui vira "não medido" e não impede a consulta.
        supabase.rpc('managerial_shift_window'),
        // A5 / IA-117 — SLA, backlog e espera por fila; carga e desempenho por agente.
        // Agregados no banco (só admin/supervisor); falha vira "não medido", nunca zero.
        readWarRoomRows<WarRoomQueueRpcRow>(supabase.rpc('warroom_queue_stats')),
        readWarRoomRows<WarRoomAgentRpcRow>(supabase.rpc('warroom_agent_today')),
      ]);

      // IA-079 — falha de leitura não vira "0 mensagens"/"nenhuma fila" no
      // contexto: a IA não é chamada com números que não foram medidos.
      if (queueData.error || agentData.error || messageData.error) {
        throw new CopilotError('Não foi possível ler as métricas do período; nada foi enviado à IA. Tente novamente.');
      }

      // IA-118 — o recorte de expediente só é medido com a janela do servidor.
      const shiftWindow = shiftData.error ? null : parseShiftWindow(shiftData.data);
      const shift = shiftWindow ? resolveShiftPeriod(shiftWindow, now) : null;
      let messagesShift: number | null = null;
      if (shift) {
        const { count, error } = await supabase.from('messages').select('id', { count: 'exact', head: true })
          .gte('created_at', shift.since.toISOString())
          .lte('created_at', shift.until.toISOString());
        messagesShift = error ? null : (count ?? null);
      }

      const context = buildManagerialContext({
        queueNames: (queueData.data || []).map(q => q.name),
        activeAgents: (agentData.data || []).map(a => ({ name: a.name, role: a.role ?? 'sem papel' })),
        messagesLast24h: messageData.count || 0,
        messagesToday: messageTodayData.error ? null : (messageTodayData.count ?? null),
        last24h,
        today,
        shift,
        messagesShift,
        shiftConfigured: shiftWindow !== null,
        queues: queueStats,
        agents: agentToday,
        now,
      });

      const { data: { session } } = await supabase.auth.getSession();
      const response = await supabase.functions.invoke('ai-proxy', {
        body: {
          messages: [
            { role: 'system', content: `Você é um copiloto de supervisor de atendimento. Responda SOMENTE com as métricas listadas em "Consulta gerencial". Se a pergunta exigir uma métrica marcada como não medida (ou fora da amostra do período), diga explicitamente que o dado não está disponível nesta consulta — não estime nem invente números. Se a pergunta disser "hoje", use o recorte "hoje" (dia em São Paulo); se disser "24h", use o recorte das últimas 24h; se disser "expediente" ou "horário comercial", use o recorte "expediente" (união das janelas de atendimento das conexões conectadas). Seja conciso e direto. Use bullet points.\n\n${context}` },
            { role: 'user', content: query },
          ],
          model: 'google/gemini-3-flash-preview',
        },
      });

      // `functions.invoke` devolve o erro em vez de lançar (IA-079).
      if (response.error) throw new CopilotError('A IA não respondeu. Tente novamente.');
      const answer = response.data?.content || response.data?.choices?.[0]?.message?.content;
      if (typeof answer !== 'string' || answer.trim() === '') {
        throw new CopilotError('A IA não devolveu resposta. Tente novamente.');
      }

      setInsights(prev => [{ question: query, answer, timestamp: new Date() }, ...prev]);
    } catch (err) {
      const message = err instanceof CopilotError ? err.message : 'Erro ao processar. Tente novamente.';
      toast.error(message);
      setInsights(prev => [{
        question: query,
        answer: message,
        timestamp: new Date(),
        isError: true,
      }, ...prev]);
    }
    setLoading(false);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Brain className="w-4 h-4 text-primary" />
          Copiloto do Supervisor
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Quick questions */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map((q) => (
            <Button
              key={q}
              variant="outline"
              size="sm"
              className="h-7 text-3xs"
              onClick={() => askQuestion(q)}
              disabled={loading}
            >
              <Sparkles className="w-3 h-3 mr-1" />
              {q.length > 40 ? q.slice(0, 40) + '...' : q}
            </Button>
          ))}
        </div>

        {/* Custom question */}
        <div className="flex gap-2">
          <Input aria-label="Pergunte sobre a operação"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Pergunte sobre a operação..."
            className="text-sm"
            onKeyDown={(e) => e.key === 'Enter' && askQuestion()}
          />
          <Button size="icon" aria-label="Perguntar ao copiloto" onClick={() => askQuestion()} disabled={loading || !question.trim()}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>

        {/* Results */}
        <AnimatePresence mode="popLayout">
          {insights.map((insight, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-2 p-3 rounded-xl bg-muted/20 border border-border/30"
            >
              <div className="flex items-start gap-2">
                <MessageSquare className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs font-medium">{insight.question}</p>
              </div>
              <div className="pl-6">
                <p
                  role={insight.isError ? 'alert' : undefined}
                  className={`text-xs whitespace-pre-wrap ${insight.isError ? 'text-destructive' : 'text-muted-foreground'}`}
                >
                  {insight.answer}
                </p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}
