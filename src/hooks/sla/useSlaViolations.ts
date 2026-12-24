import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getLogger } from '@/lib/logger';

const log = getLogger('sla-violations');

/** Faixas de escalonamento suportadas pela função check_sla_violations(). */
export type SlaEscalationPct = 150 | 200 | 300;

export type SlaViolationType = 'first_response' | 'resolution';

/** Teto de leitura: a tela é o painel de ação do dia, não o histórico completo. */
export const SLA_VIOLATIONS_LIMIT = 200;

export const SLA_VIOLATIONS_QUERY_KEY = 'sla-violations';

export interface SlaViolation {
  id: string;
  contactId: string;
  contactName: string | null;
  contactPhone: string | null;
  queueId: string | null;
  queueName: string | null;
  assignedTo: string | null;
  assignedName: string | null;
  violationType: SlaViolationType;
  escalationPct: SlaEscalationPct;
  targetMinutes: number;
  elapsedMinutes: number;
  detectedAt: string;
  /** Quando o alerta de escalonamento foi disparado (sla_alert_events). Nulo = ainda não avisado. */
  notifiedAt: string | null;
}

interface ViolationRow {
  id: string;
  contact_id: string;
  queue_id: string | null;
  assigned_to: string | null;
  violation_type: string;
  escalation_pct: number;
  target_minutes: number;
  elapsed_minutes: number;
  detected_at: string;
  notified_at: string | null;
}

const COLUNAS =
  'id, contact_id, queue_id, assigned_to, violation_type, escalation_pct, target_minutes, elapsed_minutes, detected_at, notified_at';

const TIPOS: readonly SlaViolationType[] = ['first_response', 'resolution'];
const FAIXAS: readonly SlaEscalationPct[] = [150, 200, 300];

function tipoValido(v: string): v is SlaViolationType {
  return (TIPOS as readonly string[]).includes(v);
}

function faixaValida(v: number): v is SlaEscalationPct {
  return (FAIXAS as readonly number[]).includes(v);
}

export const SLA_VIOLATION_TYPE_LABELS: Record<SlaViolationType, string> = {
  first_response: 'Primeira resposta',
  resolution: 'Resolução',
};

/** Texto da faixa. A ordem de gravidade é a do número, não a da lista. */
export const SLA_ESCALATION_LABELS: Record<SlaEscalationPct, string> = {
  150: 'Atenção',
  200: 'Crítico',
  300: 'Grave',
};

/**
 * Ocorrências de escalonamento ATIVAS (resolved_at nulo), da mais grave para a
 * mais branda. Quem alimenta a tabela é a função check_sla_violations(), que o
 * cron roda de 5 em 5 minutos — esta tela só lê.
 */
export function useSlaViolations(enabled = true) {
  return useQuery({
    queryKey: [SLA_VIOLATIONS_QUERY_KEY],
    enabled,
    queryFn: async (): Promise<SlaViolation[]> => {
      const { data, error } = await supabase
        .from('sla_violations')
        .select(COLUNAS)
        .is('resolved_at', null)
        .order('escalation_pct', { ascending: false })
        .order('detected_at', { ascending: true })
        .limit(SLA_VIOLATIONS_LIMIT);

      if (error) {
        log.error('falha ao listar violações de SLA', error);
        throw error;
      }

      const linhas = (data ?? []) as ViolationRow[];
      if (linhas.length === 0) return [];

      const contatos = [...new Set(linhas.map((l) => l.contact_id))];
      const filas = [...new Set(linhas.map((l) => l.queue_id).filter((v): v is string => Boolean(v)))];
      const agentes = [...new Set(linhas.map((l) => l.assigned_to).filter((v): v is string => Boolean(v)))];

      const [contatosRes, filasRes, agentesRes] = await Promise.all([
        supabase.from('contacts').select('id, name, phone').in('id', contatos),
        filas.length > 0
          ? supabase.from('queues').select('id, name').in('id', filas)
          : Promise.resolve({ data: [], error: null }),
        agentes.length > 0
          ? supabase.from('profiles').select('id, name').in('id', agentes)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (contatosRes.error) {
        log.error('falha ao carregar contatos das violações', contatosRes.error);
        throw contatosRes.error;
      }

      const nomeContato = new Map(
        (contatosRes.data ?? []).map((c) => [c.id, { name: c.name as string | null, phone: c.phone as string | null }]),
      );
      const nomeFila = new Map((filasRes.data ?? []).map((f) => [f.id, f.name as string]));
      const nomeAgente = new Map((agentesRes.data ?? []).map((p) => [p.id, p.name as string | null]));

      return linhas
        .filter((l) => tipoValido(l.violation_type) && faixaValida(l.escalation_pct))
        .map((l) => ({
          id: l.id,
          contactId: l.contact_id,
          contactName: nomeContato.get(l.contact_id)?.name ?? null,
          contactPhone: nomeContato.get(l.contact_id)?.phone ?? null,
          queueId: l.queue_id,
          queueName: l.queue_id ? (nomeFila.get(l.queue_id) ?? null) : null,
          assignedTo: l.assigned_to,
          assignedName: l.assigned_to ? (nomeAgente.get(l.assigned_to) ?? null) : null,
          violationType: l.violation_type as SlaViolationType,
          escalationPct: l.escalation_pct as SlaEscalationPct,
          targetMinutes: l.target_minutes,
          elapsedMinutes: l.elapsed_minutes,
          detectedAt: l.detected_at,
          notifiedAt: l.notified_at,
        }));
    },
    staleTime: 60_000,
  });
}

/**
 * Varredura manual: roda a MESMA função do cron e devolve quantos escalonamentos
 * novos foram abertos. Idempotente — repetir não duplica faixa já registrada.
 */
export function useRunSlaViolationCheck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<number> => {
      const { data, error } = await supabase.rpc('check_sla_violations');
      if (error) {
        log.error('falha na varredura manual de violações de SLA', error);
        throw error;
      }
      return (data as number | null) ?? 0;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [SLA_VIOLATIONS_QUERY_KEY] });
    },
  });
}
