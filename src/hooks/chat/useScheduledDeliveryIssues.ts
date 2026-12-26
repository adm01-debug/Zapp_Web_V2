import { useQuery } from '@tanstack/react-query';
import { subDays } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';

export const SCHEDULED_ISSUES_DAYS = 30;
const LIMITE = 50;

export interface ScheduledDeliveryIssue {
  id: string;
  content: string;
  scheduled_at: string;
  status: string;
  error_message: string | null;
  contacts: { name: string | null } | null;
}

/** Agendadas com falha, expiradas ou ainda aguardando confirmação do WhatsApp. */
export function useScheduledDeliveryIssues() {
  return useQuery({
    // Mesmo prefixo da Agenda: agendar ou cancelar também atualiza esta lista.
    queryKey: ['scheduled-messages', 'problemas'],
    refetchInterval: 60_000,
    queryFn: async (): Promise<ScheduledDeliveryIssue[]> => {
      const { data, error } = await supabase
        .from('scheduled_messages')
        .select('id, content, scheduled_at, status, error_message, contacts(name)')
        .in('status', ['sending', 'failed', 'expired'])
        .gte('scheduled_at', subDays(new Date(), SCHEDULED_ISSUES_DAYS).toISOString())
        .order('scheduled_at', { ascending: false })
        .limit(LIMITE);
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as ScheduledDeliveryIssue[];
    },
  });
}
