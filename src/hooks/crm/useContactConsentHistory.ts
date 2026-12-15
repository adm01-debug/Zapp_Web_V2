import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type ConsentStatus = 'granted' | 'unknown' | 'revoked';

export interface ConsentHistoryEntry {
  id: string;
  contact_id: string;
  from_status: ConsentStatus | null;
  to_status: ConsentStatus;
  source: 'admin' | 'agent' | 'system';
  changed_by: string | null;
  /** Nome de quem mudou (quando ainda existe a conta). */
  changed_by_name: string | null;
  changed_at: string;
}

export const CONSENT_LABEL: Record<ConsentStatus, string> = {
  granted: 'Concedido',
  unknown: 'Desconhecido',
  revoked: 'Revogado',
};

export const CONSENT_SOURCE_LABEL: Record<ConsentHistoryEntry['source'], string> = {
  admin: 'Admin (tela do contato)',
  agent: 'Atendimento (rotina interna)',
  system: 'Rotina do sistema',
};

export const contactConsentHistoryKey = (contactId: string) =>
  ['contact-consent-history', contactId] as const;

/**
 * CS1 — trilha de consentimento LGPD do contato (`contact_consent_history`).
 * A escrita é do banco: quem decide o consentimento usa a própria ficha do contato
 * (a guarda `enforce_contacts_consent_status_guard` aceita só admin) e o gatilho grava a linha.
 */
export function useContactConsentHistory(contactId: string | undefined) {
  return useQuery({
    queryKey: contactConsentHistoryKey(contactId ?? ''),
    enabled: !!contactId,
    staleTime: 30_000,
    queryFn: async (): Promise<ConsentHistoryEntry[]> => {
      const { data, error } = await supabase
        .from('contact_consent_history' as never)
        .select('id, contact_id, from_status, to_status, source, changed_by, changed_at')
        .eq('contact_id', contactId!)
        .order('changed_at', { ascending: false })
        .limit(100);
      if (error) throw error;

      const linhas = (data ?? []) as unknown as Omit<ConsentHistoryEntry, 'changed_by_name'>[];
      const ids = [...new Set(linhas.map(l => l.changed_by).filter((v): v is string => !!v))];
      let nomes = new Map<string, string>();
      if (ids.length > 0) {
        const { data: perfis } = await supabase.from('profiles').select('id, name').in('id', ids);
        nomes = new Map((perfis ?? []).map(p => [p.id as string, (p.name as string) ?? '']));
      }
      return linhas.map(l => ({ ...l, changed_by_name: l.changed_by ? nomes.get(l.changed_by) ?? null : null }));
    },
  });
}

/** Grava o estado do consentimento na ficha; a trilha é criada pelo gatilho do banco. */
export function useSetContactConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ contactId, status }: { contactId: string; status: ConsentStatus }) => {
      const { error } = await supabase
        .from('contacts')
        .update({ consent_status: status })
        .eq('id', contactId);
      if (error) throw error;
      return status;
    },
    onSuccess: (status, { contactId }) => {
      toast.success(`Consentimento atualizado para "${CONSENT_LABEL[status]}".`);
      qc.invalidateQueries({ queryKey: contactConsentHistoryKey(contactId) });
      qc.invalidateQueries({ queryKey: ['contact', contactId] });
      qc.invalidateQueries({ queryKey: ['contacts'] });
      qc.invalidateQueries({ queryKey: ['sidebar-contact', contactId] });
      // A ficha do inbox (LeadRiskScorePanel) lê o mesmo campo.
      qc.invalidateQueries({ queryKey: ['lead-risk-score', contactId] });
    },
    onError: (erro: unknown) => {
      const msg = erro instanceof Error ? erro.message : 'falha desconhecida';
      toast.error('Não foi possível registrar o consentimento', {
        description: /permission|policy|denied|negad/i.test(msg)
          ? 'Só administradores podem alterar o consentimento do contato.'
          : msg,
      });
    },
  });
}
