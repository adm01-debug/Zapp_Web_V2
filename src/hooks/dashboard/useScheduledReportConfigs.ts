import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { readEdgeErrorBody } from '@/lib/invokeEdge';
import { nextScheduledSend } from '@/lib/scheduledReportSchedule';
import { useAuth } from '@/hooks/auth/useAuth';

const AGENDAVEIS = new Set(['daily', 'weekly', 'biweekly', 'monthly']);

export interface ScheduledReportForm {
  name: string;
  report_type: string;
  frequency: string;
  recipients: string[];
}

/** Resposta da edge send-scheduled-report (campos lidos pela UI). */
interface SendNowResult {
  success?: boolean;
  status?: 'sent' | 'partial' | 'failed' | 'duplicate' | 'forbidden';
  delivered?: number;
  total?: number;
  error?: string;
}

/**
 * Fonte de dados do widget de Relatórios Agendados do dashboard (versão leve,
 * sem edição nem "enviar agora" — ver ScheduledReportsManager.tsx). Extraído
 * do componente para não importar `supabase` direto em `src/components`
 * (regra do lint `no-restricted-imports`).
 */
/** DASH-017: a chave do cache leva o usuário — a lista é escopada por RLS, então o cache de um
 * usuário não pode sobreviver ao logout de outro na mesma aba. */
export const scheduledReportsQueryKey = (userId: string | null | undefined) =>
  ['scheduled-reports', userId ?? 'anon'] as const;

export function useScheduledReportConfigs() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const queryKey = scheduledReportsQueryKey(user?.id);

  const { data: configs = [], isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase.from('scheduled_report_configs').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  // Memo do próximo envio: a MESMA regra da edge (send-scheduled-report), 08:00 de Brasília
  // (DASH-082), para que o cron do pg_cron eleja a config no momento correto.
  const calculateNextSendAt = (frequency: string): string | null =>
    // custom é sob demanda (botão "Enviar agora") e frequência desconhecida não agenda.
    AGENDAVEIS.has(frequency) ? nextScheduledSend(frequency) : null;

  const createConfig = useMutation({
    mutationFn: async (form: ScheduledReportForm) => {
      const { error } = await supabase.from('scheduled_report_configs').insert({
        name: form.name, report_type: form.report_type, frequency: form.frequency, recipients: form.recipients, is_active: true,
        next_send_at: calculateNextSendAt(form.frequency),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      toast.success('Relatório criado com sucesso');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // DASH-087: ao reativar a config o próximo envio é recalculado a partir de
  // agora. Sem isso, uma config pausada há semanas volta com o `next_send_at`
  // antigo (no passado) e o cron dispara na hora, fora da cadência escolhida.
  // Pausar não mexe na data: ela é recalculada no próximo "ligar".
  const toggleActive = useMutation({
    mutationFn: async ({ id, isActive, frequency }: { id: string; isActive: boolean; frequency: string }) => {
      const patch: { is_active: boolean; next_send_at?: string | null } = { is_active: !isActive };
      if (!isActive) patch.next_send_at = calculateNextSendAt(frequency);
      const { error } = await supabase.from('scheduled_report_configs').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey }),
    onError: (e: Error) => toast.error(e.message),
  });

  // DASH-083: dispara a edge imediatamente (configId). A edge resolve o tipo,
  // valida o papel/cron e atualiza last_sent_at; em `custom` o next_send_at
  // permanece null (continua elegível pelo cron como "nunca agendado").
  // DASH-085: a edge distingue enviado (200 sent), parcial (207 partial, ciclo
  // avançado), já enviado no ciclo (200 duplicate) e dono sem permissão (403
  // forbidden). Fora de 2xx o corpo só é lido por `error.context`.
  const sendNow = useMutation({
    mutationFn: async (id: string): Promise<SendNowResult> => {
      const { data, error } = await supabase.functions.invoke('send-scheduled-report', {
        body: { configId: id },
      });
      if (error) {
        const body = (await readEdgeErrorBody(error)) as SendNowResult | null;
        if (body?.status === 'forbidden') {
          throw new Error(body.error || 'O criador deste relatório não tem mais permissão de envio');
        }
        if (body?.status === 'duplicate') {
          throw new Error('Relatório inativo ou inexistente; nada foi enviado');
        }
        if (body && typeof body.error === 'string' && body.error) throw new Error(body.error);
        throw error;
      }
      const result = (data ?? {}) as SendNowResult;
      // Parcial chega com success:false, mas o ciclo avançou: não é erro.
      if (result.status === 'partial' || result.status === 'duplicate') return result;
      if (result.success === false) {
        throw new Error(result.error || 'Falha ao enviar relatório');
      }
      return result;
    },
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey });
      if (result.status === 'duplicate') {
        toast.info('Este relatório já foi enviado neste ciclo');
      } else if (result.status === 'partial') {
        toast.warning(`Enviado para ${result.delivered ?? 0} de ${result.total ?? 0} destinatários`);
      } else {
        toast.success('Relatório enviado');
      }
    },
    onError: (e: Error) => {
      qc.invalidateQueries({ queryKey });
      toast.error(e.message);
    },
  });

  // DASH-084: ação manual do admin — devolve a ocorrência e o lease de um ciclo
  // preso pela última falha, sem esperar o lease expirar. A RPC só aceita
  // admin/supervisor (ou service_role) e não zera as falhas seguidas (o cron só
  // volta a eleger a config com `consecutive_failures = 0`) nem reenvia ciclo já enviado.
  const releaseClaim = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('release_scheduled_report_claim', { p_config_id: id });
      if (error) throw error;
      if ((data as { released?: boolean } | null)?.released !== true) {
        throw new Error('Relatório não encontrado; nada foi liberado');
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      toast.success('Ciclo liberado');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // DASH-087: `.select('id')` devolve as linhas realmente removidas. Sem isso um
  // delete barrado pela RLS (ou de um id que já não existe) "acontece" sem erro e
  // a tela anuncia "Relatório removido" com o relatório ainda na lista.
  const deleteConfig = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('scheduled_report_configs').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error('Relatório não encontrado ou sem permissão para excluir');
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey }); toast.success('Relatório removido'); },
    onError: (e: Error) => toast.error(e.message),
  });

  return { configs, isLoading, createConfig, toggleActive, sendNow, releaseClaim, deleteConfig };
}
