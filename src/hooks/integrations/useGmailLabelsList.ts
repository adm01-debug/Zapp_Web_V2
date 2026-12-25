import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { EmailLabel } from '../gmail/gmailTypes';
import { gmailLabelsQueryKey } from './useGmailLabels';

/**
 * Mesma chave e mesma leitura do `useGmail`, para quem precisa do
 * carregando/erro da lista (o `useGmail` só devolve o array).
 */
export function useGmailLabelsList(accountId?: string | null) {
  return useQuery({
    queryKey: gmailLabelsQueryKey(accountId),
    queryFn: async () => {
      const { data, error } = await supabase.from('email_labels').select('*').eq('gmail_account_id', accountId!).order('name');
      if (error) throw error;
      return (data || []) as EmailLabel[];
    },
    enabled: !!accountId,
  });
}
