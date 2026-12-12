import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { CRISIS_ROOM_REFETCH_INTERVAL_MS, type CrisisSeverity } from './useCrisisRoomMetrics';

/**
 * Sala de Crise — registro dos alertas (`public.crisis_room_alerts`).
 *
 * Regra de negócio: uma linha por métrica que saiu de "ok" para atenção/crítico, com o
 * valor medido, o limiar cruzado e a mensagem em PT-BR. Só existe 1 alerta ATIVO por
 * métrica (índice único parcial `ux_crisis_room_alerts_active_metric`). O alerta deixa
 * de estar ativo quando (a) um admin/supervisor o reconhece (`acknowledged_by` =
 * `profiles.id`, não `auth.uid()`) ou (b) a métrica volta a "ok" (resolução automática,
 * sem `acknowledged_by`). Reconhecer ENCERRA o alerta: a métrica ainda ruim não reabre outro
 * até voltar a "ok" (ou piorar de severidade). Métrica `unknown` (não medida) NUNCA grava nem resolve alerta:
 * falha de leitura não é zero (PF-02).
 *
 * Limitação: o registro só acontece com a Sala de Crise aberta por um supervisor/admin
 * (a medição é a RPC `crisis_room_snapshot()`, que exige `auth.uid()`).
 */

export type CrisisAlertRow = Tables<'crisis_room_alerts'>;

export const CRISIS_ALERTS_QUERY_KEY = ['crisis-room-alerts'] as const;
export const CRISIS_ALERTS_HISTORY_LIMIT = 20;

/** Leitura de uma métrica já pronta para decidir alerta (vem da tela, sem recálculo). */
export interface CrisisAlertSignal {
  /** `unanswered_messages | queue_ratio | sla_breached | online_agents | whatsapp_channels`. */
  metricName: string;
  label: string;
  unit: string;
  /** `null` = não medido. */
  value: number | null;
  /** Limiar cruzado (atenção quando `warning`, crítico quando `critical`). */
  threshold: number;
  severity: CrisisSeverity;
}

export interface CrisisAlertsData {
  active: CrisisAlertRow[];
  history: CrisisAlertRow[];
  /** `profiles.id` -> nome, para "reconhecido por". Vazio se a leitura dos nomes falhar. */
  names: Record<string, string>;
}

/** Mensagem do alerta, em PT-BR. */
export function crisisAlertMessage(signal: CrisisAlertSignal): string {
  const nivel = signal.severity === 'critical' ? 'crítico' : 'atenção';
  return `${signal.label}: ${signal.value ?? '—'} ${signal.unit} (limite de ${nivel}: ${signal.threshold})`;
}

const SEVERITY_RANK: Record<string, number> = { warning: 1, critical: 2 };

/**
 * `true` quando o alerta mais recente da métrica (o histórico vem do mais novo ao mais
 * antigo) foi RECONHECIDO por um supervisor e cobre a severidade atual: a métrica segue
 * ruim, mas o supervisor já tomou ciência — reabrir seria repetir o alerta que ele acabou
 * de encerrar. Alerta fechado sem `acknowledged_by` (métrica normalizou ou escalou) não
 * suprime nada.
 */
function foiReconhecido(signal: CrisisAlertSignal, history: CrisisAlertRow[]): boolean {
  const ultimo = history.find((alert) => alert.metric_name === signal.metricName);
  if (!ultimo?.acknowledged_by) return false;
  return (SEVERITY_RANK[ultimo.severity] ?? 0) >= (SEVERITY_RANK[signal.severity] ?? 0);
}

export interface CrisisAlertSyncPlan {
  /** Ids de alertas ativos a fechar sem reconhecimento (métrica normalizou ou escalou). */
  close: string[];
  /** Alertas novos a abrir. */
  open: CrisisAlertSignal[];
}

/**
 * Decide o que gravar. Pura: o mesmo par (sinais, ativos) dá o mesmo plano, e o plano de
 * um estado já sincronizado é vazio (por isso o efeito que a chama não entra em laço).
 *  - `unknown`: ignora (não abre, não fecha);
 *  - `ok`: fecha os ativos da métrica;
 *  - `warning`/`critical` sem ativo: abre — exceto se o alerta mais recente da métrica foi
 *    reconhecido com severidade igual ou maior e a métrica não passou por "ok" desde então
 *    (`okVistas` = métricas vistas em "ok" nesta sessão): reconhecer encerra o alerta;
 *  - severidade que ESCALA (warning -> critical): fecha o ativo e abre outro;
 *  - mesma severidade ou queda de critical -> warning: mantém o ativo.
 */
export function planCrisisAlertSync(
  signals: CrisisAlertSignal[],
  active: CrisisAlertRow[],
  history: CrisisAlertRow[] = [],
  okVistas: ReadonlySet<string> = new Set(),
): CrisisAlertSyncPlan {
  const plan: CrisisAlertSyncPlan = { close: [], open: [] };
  for (const signal of signals) {
    if (signal.severity === 'unknown') continue;
    const doMetric = active.filter((alert) => alert.metric_name === signal.metricName);
    if (signal.severity === 'ok') {
      plan.close.push(...doMetric.map((alert) => alert.id));
      continue;
    }
    if (doMetric.length === 0) {
      if (okVistas.has(signal.metricName) || !foiReconhecido(signal, history)) plan.open.push(signal);
      continue;
    }
    if (signal.severity === 'critical' && doMetric.every((alert) => alert.severity !== 'critical')) {
      plan.close.push(...doMetric.map((alert) => alert.id));
      plan.open.push(signal);
    }
  }
  return plan;
}

async function fetchCrisisAlerts(): Promise<CrisisAlertsData> {
  const [ativos, historico] = await Promise.all([
    supabase
      .from('crisis_room_alerts')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('crisis_room_alerts')
      .select('*')
      .not('is_active', 'is', true)
      .order('created_at', { ascending: false })
      .limit(CRISIS_ALERTS_HISTORY_LIMIT),
  ]);
  if (ativos.error) throw new Error(ativos.error.message || 'Falha ao ler os alertas de crise');
  if (historico.error) throw new Error(historico.error.message || 'Falha ao ler os alertas de crise');
  const active = ativos.data ?? [];
  const history = historico.data ?? [];

  const ids = [
    ...new Set(
      [...active, ...history]
        .map((alert) => alert.acknowledged_by)
        .filter((id): id is string => !!id),
    ),
  ];
  const names: Record<string, string> = {};
  if (ids.length > 0) {
    const { data } = await supabase.from('profiles').select('id, name').in('id', ids);
    for (const perfil of data ?? []) names[perfil.id] = perfil.name;
  }
  return { active, history, names };
}

export interface UseCrisisRoomAlertsOptions {
  enabled?: boolean;
}

export function useCrisisRoomAlerts({ enabled = true }: UseCrisisRoomAlertsOptions = {}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const query = useQuery({
    queryKey: CRISIS_ALERTS_QUERY_KEY,
    enabled,
    queryFn: fetchCrisisAlerts,
    staleTime: 0,
    refetchInterval: CRISIS_ROOM_REFETCH_INTERVAL_MS,
  });

  const acknowledge = useMutation({
    mutationFn: async (alertId: string) => {
      if (!user?.id) throw new Error('Sessão expirada. Entre novamente para reconhecer o alerta.');
      // `acknowledged_by` referencia profiles(id), não auth.uid().
      const { data: perfil, error: perfilError } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (perfilError) throw new Error(perfilError.message);
      if (!perfil) throw new Error('Perfil do usuário não encontrado.');
      const { data, error } = await supabase
        .from('crisis_room_alerts')
        .update({
          is_active: false,
          acknowledged_by: perfil.id,
          acknowledged_at: new Date().toISOString(),
        })
        .eq('id', alertId)
        .eq('is_active', true)
        .select('id');
      if (error) throw new Error(error.message);
      // Outro supervisor já reconheceu / a métrica normalizou: nada a gravar.
      return (data ?? []).length > 0;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CRISIS_ALERTS_QUERY_KEY }),
  });

  return {
    active: query.data?.active ?? [],
    history: query.data?.history ?? [],
    names: query.data?.names ?? {},
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as Error | null) ?? null,
    /** `true` quando a leitura dos alertas já voltou (base para o sync). */
    isReady: !!query.data,
    refetch: () => {
      void query.refetch();
    },
    acknowledge: acknowledge.mutateAsync,
    acknowledgingId: acknowledge.isPending ? (acknowledge.variables ?? null) : null,
  };
}

/**
 * Mantém o registro em dia com as métricas da tela: abre, escala e resolve alertas.
 * Só roda com `enabled` (supervisor/admin) e com a lista de ativos já lida. Falha de
 * escrita não entra em laço: a mesma situação não é repetida até algo mudar.
 */
export function useCrisisAlertSync(
  signals: CrisisAlertSignal[] | undefined,
  active: CrisisAlertRow[],
  { enabled, history = [] }: { enabled: boolean; history?: CrisisAlertRow[] },
) {
  const queryClient = useQueryClient();
  const emVoo = useRef(false);
  const ultimaFalha = useRef<string | null>(null);
  // Métricas vistas em "ok" desde o último alerta aberto: só elas reabrem após um
  // reconhecimento (a métrica voltou ao normal e piorou de novo = transição nova).
  const okVistas = useRef(new Set<string>());

  const assinatura = signals
    ? signals.map((s) => `${s.metricName}:${s.severity}:${s.value ?? '-'}`).join('|') +
      '#' +
      active.map((a) => `${a.id}:${a.severity}`).join('|') +
      '#' +
      history.map((a) => `${a.id}:${a.acknowledged_by ?? '-'}`).join('|')
    : null;

  useEffect(() => {
    if (!enabled || !signals || assinatura === null || emVoo.current) return;
    for (const s of signals) if (s.severity === 'ok') okVistas.current.add(s.metricName);
    if (ultimaFalha.current === assinatura) return;
    const plan = planCrisisAlertSync(signals, active, history, okVistas.current);
    if (plan.close.length === 0 && plan.open.length === 0) return;

    emVoo.current = true;
    void (async () => {
      try {
        // Fechar antes de abrir: o índice único parcial só admite 1 ativo por métrica.
        if (plan.close.length > 0) {
          const { error } = await supabase
            .from('crisis_room_alerts')
            .update({ is_active: false })
            .in('id', plan.close)
            .eq('is_active', true);
          if (error) throw error;
        }
        for (const signal of plan.open) {
          const { error } = await supabase.from('crisis_room_alerts').insert({
            severity: signal.severity,
            metric_name: signal.metricName,
            metric_value: signal.value,
            threshold: signal.threshold,
            message: crisisAlertMessage(signal),
          });
          // 23505 = outro supervisor já abriu o alerta ativo desta métrica: está ok.
          if (error && error.code !== '23505') throw error;
        }
        for (const signal of plan.open) okVistas.current.delete(signal.metricName);
        ultimaFalha.current = null;
      } catch {
        ultimaFalha.current = assinatura;
      } finally {
        emVoo.current = false;
        void queryClient.invalidateQueries({ queryKey: CRISIS_ALERTS_QUERY_KEY });
      }
    })();
    // `signals`/`active` entram pela assinatura: a lista é recriada a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, assinatura, queryClient]);
}
