import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import type { ReportReason } from '@/hooks/chat/useReportMessage';

/**
 * Fila de denúncias de mensagens (`message_reports`), gravada pela RPC `report_message`.
 *
 * A RLS libera ler tudo e tratar apenas para admin/supervisor (`is_admin_or_supervisor`);
 * o CHECK do UPDATE exige `resolved_by = auth.uid()` quando o status deixa de ser `open`.
 */

export const MESSAGE_REPORTS_PAGE = 100;

export type MessageReportStatus = 'open' | 'resolved' | 'dismissed';
export type MessageReportFilter = MessageReportStatus | 'all';

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam',
  improprio: 'Conteúdo impróprio',
  urgencia: 'Urgência',
  outro: 'Outro motivo',
};

export interface MessageReport {
  id: string;
  reason: string;
  note: string | null;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  reporterName: string | null;
  resolverName: string | null;
  contactId: string | null;
  contactName: string | null;
  content: string | null;
  messageType: string | null;
}

const reportsKey = ['security-message-reports'] as const;

const NOT_UPDATED = 'Denúncia não atualizada: ela já foi tratada ou você não tem permissão.';

async function fetchReports(filter: MessageReportFilter) {
  let query = supabase
    .from('message_reports')
    .select(
      'id, reporter_id, reason, note, status, created_at, resolved_by, resolved_at, messages(content, caption, message_type, contact_id, contacts(name))',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .limit(MESSAGE_REPORTS_PAGE);
  if (filter !== 'all') query = query.eq('status', filter);
  const { data, error, count } = await query;
  if (error) throw error;

  const rows = data ?? [];
  const userIds = [
    ...new Set(rows.flatMap((r) => (r.resolved_by ? [r.reporter_id, r.resolved_by] : [r.reporter_id]))),
  ];
  const names = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('user_id, name')
      .in('user_id', userIds);
    if (profilesError) throw profilesError;
    for (const p of profiles ?? []) {
      if (p.user_id) names.set(p.user_id, p.name);
    }
  }

  const reports: MessageReport[] = rows.map((r) => ({
    id: r.id,
    reason: r.reason,
    note: r.note,
    status: r.status,
    createdAt: r.created_at,
    resolvedAt: r.resolved_at,
    reporterName: names.get(r.reporter_id) ?? null,
    resolverName: r.resolved_by ? (names.get(r.resolved_by) ?? null) : null,
    contactId: r.messages?.contact_id ?? null,
    contactName: r.messages?.contacts?.name ?? null,
    content: r.messages?.content || r.messages?.caption || null,
    messageType: r.messages?.message_type ?? null,
  }));

  return { reports, total: count ?? reports.length };
}

export function useMessageReports(filter: MessageReportFilter) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: [...reportsKey, filter],
    queryFn: () => fetchReports(filter),
    // Fila de moderação: o padrão do app (5 min sem rebuscar ao remontar) esconderia
    // denúncia nova de quem sai da aba e volta.
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const mutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Exclude<MessageReportStatus, 'open'> }) => {
      if (!user) throw new Error(NOT_UPDATED);
      const { data, error } = await supabase
        .from('message_reports')
        .update({ status, resolved_by: user.id, resolved_at: new Date().toISOString() })
        .eq('id', id)
        .eq('status', 'open')
        .select('id');
      if (error) throw error;
      // RLS que filtra a linha não devolve erro: 0 linhas é falha.
      if (!data?.length) throw new Error(NOT_UPDATED);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: reportsKey }),
  });

  return {
    reports: query.data?.reports ?? [],
    total: query.data?.total ?? 0,
    // `isPending`, não `isLoading`: sem rede a consulta pausa e não pode parecer fila vazia.
    isLoading: query.isPending,
    isError: query.isError,
    isFetching: query.isFetching,
    refetch: query.refetch,
    decide: mutation.mutateAsync,
    isDeciding: mutation.isPending,
  };
}
