import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { contactCrm360Key } from './useContactCrm360';

/**
 * CRUD de negócio (sales_deals) — o que torna o CRM interno capaz de substituir o
 * Bitrix24. Antes disso o Zapp só LEITURA de sales_deals: o funil tinha 5 etapas
 * cadastradas e 0 negócios, porque nenhuma tela criava, fechava ou reagendava.
 *
 * `contactId` é opcional para permitir mutação fora do contexto de contato
 * (ex.: pipeline global), mas quando presente invalida o cache do CRM 360 do
 * contato para a aba refletir a mudança sem recarregar a página.
 */

export interface CreateDealInput {
  contactId?: string | null;
  title: string;
  value?: number | null;
  stageId?: string | null;
  expectedCloseDate?: string | null;
  priority?: 'low' | 'medium' | 'high';
  notes?: string | null;
}

export interface CloseDealInput {
  dealId: string;
  outcome: 'won' | 'lost';
  lostReason?: string | null;
  value?: number | null;
}

export interface RescheduleDealInput {
  dealId: string;
  expectedCloseDate: string | null;
}

export interface UpdateDealInput {
  dealId: string;
  title?: string;
  value?: number | null;
  expectedCloseDate?: string | null;
  priority?: 'low' | 'medium' | 'high';
  notes?: string | null;
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>, contactId?: string | null) {
  if (contactId) queryClient.invalidateQueries({ queryKey: contactCrm360Key(contactId) });
  queryClient.invalidateQueries({ queryKey: ['contact-crm-360'] });
}

export function useCreateDeal(contactId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateDealInput) => {
      const title = input.title.trim();
      if (!title) throw new Error('Título do negócio é obrigatório');
      if (input.value != null && input.value < 0) throw new Error('Valor não pode ser negativo');

      const { data, error } = await supabase
        .from('sales_deals')
        .insert({
          title,
          value: input.value ?? 0,
          contact_id: input.contactId ?? contactId ?? null,
          stage_id: input.stageId ?? null,
          expected_close_date: input.expectedCloseDate ?? null,
          priority: input.priority ?? 'medium',
          notes: input.notes ?? null,
          status: 'open',
        })
        .select('id, title, value, status, stage_id, expected_close_date, updated_at')
        .single();
      if (error) throw error;

      await supabase.from('deal_activities').insert({
        deal_id: data.id,
        activity_type: 'deal_created',
        description: `Negócio criado: ${title}`,
      });
      return data;
    },
    onSuccess: (_d, v) => invalidate(queryClient, v.contactId ?? contactId),
  });
}

export function useUpdateDeal(contactId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateDealInput) => {
      const patch: {
        title?: string;
        value?: number | null;
        expected_close_date?: string | null;
        priority?: 'low' | 'medium' | 'high';
        notes?: string | null;
      } = {};
      if (input.title !== undefined) {
        const t = input.title.trim();
        if (!t) throw new Error('Título do negócio é obrigatório');
        patch.title = t;
      }
      if (input.value !== undefined) {
        if (input.value != null && input.value < 0) throw new Error('Valor não pode ser negativo');
        patch.value = input.value;
      }
      if (input.expectedCloseDate !== undefined) patch.expected_close_date = input.expectedCloseDate;
      if (input.priority !== undefined) patch.priority = input.priority;
      if (input.notes !== undefined) patch.notes = input.notes;
      if (Object.keys(patch).length === 0) return null;

      const { error } = await supabase.from('sales_deals').update(patch).eq('id', input.dealId);
      if (error) throw error;
      return null;
    },
    onSuccess: () => invalidate(queryClient, contactId),
  });
}

export function useCloseDeal(contactId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ dealId, outcome, lostReason, value }: CloseDealInput) => {
      if (outcome === 'lost' && !lostReason?.trim()) {
        throw new Error('Informe o motivo da perda');
      }
      const now = new Date().toISOString();
      const patch =
        outcome === 'won'
          ? { status: 'won', won_at: now, lost_at: null, lost_reason: null, ...(value !== undefined ? { value } : {}) }
          : { status: 'lost', lost_at: now, lost_reason: lostReason!.trim() };

      const { error } = await supabase.from('sales_deals').update(patch).eq('id', dealId);
      if (error) throw error;

      await supabase.from('deal_activities').insert({
        deal_id: dealId,
        activity_type: outcome === 'won' ? 'deal_won' : 'deal_lost',
        description:
          outcome === 'won' ? 'Negócio marcado como ganho' : `Negócio marcado como perdido: ${lostReason!.trim()}`,
      });
      return null;
    },
    onSuccess: () => invalidate(queryClient, contactId),
  });
}

export function useReopenDeal(contactId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dealId: string) => {
      const { error } = await supabase
        .from('sales_deals')
        .update({ status: 'open', won_at: null, lost_at: null, lost_reason: null })
        .eq('id', dealId);
      if (error) throw error;
      await supabase.from('deal_activities').insert({
        deal_id: dealId,
        activity_type: 'deal_reopened',
        description: 'Negócio reaberto',
      });
      return null;
    },
    onSuccess: () => invalidate(queryClient, contactId),
  });
}

export function useRescheduleDeal(contactId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ dealId, expectedCloseDate }: RescheduleDealInput) => {
      const { error } = await supabase
        .from('sales_deals')
        .update({ expected_close_date: expectedCloseDate })
        .eq('id', dealId);
      if (error) throw error;
      return null;
    },
    onSuccess: () => invalidate(queryClient, contactId),
  });
}

export function useDeleteDeal(contactId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dealId: string) => {
      const { error } = await supabase.from('sales_deals').delete().eq('id', dealId);
      if (error) throw error;
      return null;
    },
    onSuccess: () => invalidate(queryClient, contactId),
  });
}
