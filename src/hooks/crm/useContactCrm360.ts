import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { daFicha, listaInteira } from '@/lib/fichaDaConversa';
import { getLogger } from '@/lib/logger';

const log = getLogger('contact-crm360');

export interface Crm360Deal {
  id: string;
  title: string;
  value: number | null;
  status: string | null;
  stage_id: string | null;
  expected_close_date: string | null;
  updated_at: string | null;
}

export interface Crm360Stage {
  id: string;
  name: string;
  position: number;
  is_active: boolean | null;
}

export interface Crm360Activity {
  id: string;
  deal_id: string;
  activity_type: string;
  description: string | null;
  created_at: string | null;
}

export interface Crm360Event {
  id: string;
  event_type: string;
  created_at: string;
}

export interface Crm360Interaction {
  id: string;
  at: string;
  kind: 'deal_activity' | 'event';
  text: string;
  color: 'primary' | 'success' | 'warning' | 'muted';
}

export interface Crm360Result {
  openDeals: Crm360Deal[];
  stages: Crm360Stage[];
  currentStage: Crm360Stage | null;
  currentDeal: Crm360Deal | null;
  interesses: string[];
  pipeline: {
    propostas: { total: number; count: number };
    negociacao: { total: number; count: number };
    ganhos: { total: number; count: number };
  };
  interacoes: Crm360Interaction[];
  resumo: {
    propostas: number;
    emAberto: number;
  };
}

/** Agregações puras do CRM 360 — sem I/O, testável com dataset sintético. */
export function aggregateCrm360(
  input: {
    deals: Crm360Deal[];
    stages: Crm360Stage[];
    tagNames: string[];
    activities: Crm360Activity[];
    events: Crm360Event[];
  },
): Crm360Result {
  const { deals, stages, tagNames, activities, events } = input;

  const openDeals = deals.filter((d) => d.status === 'open');
  const currentDeal = [...openDeals].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))[0] ?? null;
  const sortedStages = [...stages].sort((a, b) => a.position - b.position);
  const currentStage = currentDeal ? sortedStages.find((s) => s.id === currentDeal.stage_id) ?? null : null;

  const interesses = [...new Set(tagNames)].slice(0, 3);

  const propostasStages = new Set(sortedStages.filter((s) => s.name.toLowerCase().includes('propost')).map((s) => s.id));
  const propostas = openDeals.filter((d) => d.stage_id && propostasStages.has(d.stage_id));
  const negociacao = openDeals.filter((d) => !(d.stage_id && propostasStages.has(d.stage_id)));
  const ganhos = deals.filter((d) => d.status === 'won');

  const sum = (list: Crm360Deal[]) => list.reduce((s, d) => s + (d.value ?? 0), 0);

  const interacoes: Crm360Interaction[] = [
    ...activities.map((a): Crm360Interaction => ({
      id: `activity-${a.id}`,
      at: a.created_at ?? '',
      kind: 'deal_activity',
      text: a.description || a.activity_type,
      color: 'primary',
    })),
    ...events
      .filter((e) => ['transfer', 'close', 'reopen'].includes(e.event_type))
      .map((e): Crm360Interaction => ({
        id: `event-${e.id}`,
        at: e.created_at,
        kind: 'event',
        text: e.event_type === 'transfer' ? 'Conversa transferida' : e.event_type === 'close' ? 'Conversa encerrada' : 'Conversa reaberta',
        color: 'muted',
      })),
  ]
    .filter((i) => i.at)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 4);

  return {
    openDeals,
    stages: sortedStages,
    currentStage,
    currentDeal,
    interesses,
    pipeline: {
      propostas: { total: sum(propostas), count: propostas.length },
      negociacao: { total: sum(negociacao), count: negociacao.length },
      ganhos: { total: sum(ganhos), count: ganhos.length },
    },
    interacoes,
    resumo: {
      propostas: propostas.length + negociacao.length,
      emAberto: openDeals.length,
    },
  };
}

export const contactCrm360Key = (contactId: string | null | undefined) => ['contact-crm-360', contactId] as const;

const etapasDoFunilQuery = {
  queryKey: ['sales-pipeline-stages'] as const,
  queryFn: async (): Promise<Crm360Stage[]> => {
    const { data, error } = await supabase.from('sales_pipeline_stages').select('id, name, position, is_active').order('position');
    if (error) throw error;
    return (data ?? []) as Crm360Stage[];
  },
  staleTime: 60_000,
};

/** Etapas do funil para mostrar sem negócio aberto (com negócio, elas já vêm no CRM 360). */
export function useEtapasDoFunil(enabled: boolean) {
  return useQuery({ ...etapasDoFunilQuery, enabled });
}

export function useContactCrm360(contactId: string | null | undefined) {
  return useQuery({
    queryKey: contactCrm360Key(contactId),
    queryFn: async ({ client }): Promise<Crm360Result> => {
      const cid = contactId as string;
      const ficha = await daFicha(cid, ['contacts', 'sales_deals', 'conversation_events'], contactCrm360Key(contactId), (f) => {
        const negocios = listaInteira(f.sales_deals);
        return negocios && f.conversation_events ? { negocios, eventos: f.conversation_events, tags: f.tags } : undefined;
      });
      const [dealsRes, tagsRes] = await Promise.all([
        ficha
          ? { data: ficha.valor.negocios, error: null }
          : supabase.from('sales_deals').select('id, title, value, status, stage_id, expected_close_date, updated_at').eq('contact_id', cid),
        ficha ? { data: { tags: ficha.valor.tags }, error: null } : supabase.from('contacts').select('tags').eq('id', cid).maybeSingle(),
      ]);
      if (dealsRes.error) throw dealsRes.error;
      if (tagsRes.error) throw tagsRes.error;

      const deals = (dealsRes.data ?? []) as Crm360Deal[];
      const dealIds = deals.map((d) => d.id);
      // Contato sem negócio (a maioria) não precisa das etapas nem das atividades para o resumo.
      const [stages, activitiesRes] = dealIds.length
        ? await Promise.all([
          client.fetchQuery(etapasDoFunilQuery),
          supabase.from('deal_activities').select('id, deal_id, activity_type, description, created_at').in('deal_id', dealIds),
        ])
        : [[] as Crm360Stage[], { data: [] as Crm360Activity[], error: null }];
      if (activitiesRes.error) throw activitiesRes.error;

      const eventsRes = ficha ? { data: ficha.valor.eventos, error: null } : await supabase
        .from('conversation_events')
        .select('id, event_type, created_at')
        .eq('contact_id', cid)
        .in('event_type', ['transfer', 'close', 'reopen'])
        .order('created_at', { ascending: false })
        .limit(20);
      if (eventsRes.error) throw eventsRes.error;

      const tagNames = ((tagsRes.data?.tags || []) as string[]).filter(Boolean);

      return aggregateCrm360({
        deals,
        stages,
        tagNames,
        activities: (activitiesRes.data ?? []) as Crm360Activity[],
        events: (eventsRes.data ?? []) as Crm360Event[],
      });
    },
    enabled: !!contactId,
    staleTime: 60_000,
  });
}

/** lead_score/risk_score crus de `contacts` — não fazem parte da agregação pura (sem I/O) acima. */
export function useContactLeadScore(contactId: string | null | undefined) {
  return useQuery({
    queryKey: ['contact-lead-score', contactId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contacts')
        .select('lead_score, risk_score')
        .eq('id', contactId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!contactId,
    staleTime: 60_000,
  });
}

/** Avança um deal aberto para a próxima etapa do funil — mesma mutação usada pelo Pipeline (moveDeal). */
export function useAdvanceDealStage(contactId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ dealId, nextStageId, nextStageName }: { dealId: string; nextStageId: string; nextStageName: string }) => {
      const { error } = await supabase.from('sales_deals').update({ stage_id: nextStageId }).eq('id', dealId);
      if (error) throw error;
      const { error: activityError } = await supabase.from('deal_activities').insert({
        deal_id: dealId,
        activity_type: 'stage_change',
        description: `Movido para ${nextStageName}`,
      });
      // A etapa já mudou: não desfaz nem falha a mutação, só avisa que o histórico ficou sem o registro.
      if (activityError) {
        log.error('Etapa alterada sem registro no histórico', activityError);
        toast.warning('Etapa alterada, mas o histórico do negócio não foi registrado');
      }
    },
    onSuccess: () => {
      if (contactId) queryClient.invalidateQueries({ queryKey: contactCrm360Key(contactId) });
    },
  });
}
