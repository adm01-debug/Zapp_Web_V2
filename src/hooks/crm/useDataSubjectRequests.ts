/**
 * LGPD-2 — pedidos de titular do contato (portabilidade e exclusão).
 *
 * Só a gestão lê e decide (`is_admin_or_supervisor` nas RPCs e na RLS). O
 * atendente continua sem essa tela: exportar/anonimizar dado de titular é
 * decisão de responsável de tratamento, não de quem está no chat.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  decideDataSubjectRequest,
  downloadExportFile,
  exportContactData,
  listDataSubjectRequests,
  requestContactErasure,
  type DataSubjectRequest,
  type DecisionResult,
} from '@/lib/lgpd/dataSubjectRequests';

const requestKeys = {
  all: ['data-subject-requests'] as const,
  byContact: (contactId: string) => ['data-subject-requests', contactId] as const,
};

export function useDataSubjectRequests(contactId: string, enabled: boolean) {
  const queryClient = useQueryClient();

  const query = useQuery<DataSubjectRequest[]>({
    queryKey: requestKeys.byContact(contactId),
    queryFn: () => listDataSubjectRequests(contactId),
    enabled: enabled && !!contactId,
    staleTime: 30 * 1000,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: requestKeys.byContact(contactId) });

  const exportMutation = useMutation({
    mutationFn: async () => {
      const payload = await exportContactData(contactId);
      if (typeof document !== 'undefined') downloadExportFile(contactId, payload);
      return payload;
    },
    onSuccess: (payload) => {
      // Sucesso sem arquivo gerado (ambiente sem DOM, ex.: teste) ainda avisa.
      toast.success('Dados exportados', {
        description: `${payload.messages?.length ?? 0} mensagens e ${payload.contact_notes?.length ?? 0} notas no arquivo.`,
      });
      void invalidate();
    },
    onError: (error: Error) => {
      toast.error('Falha ao exportar', { description: error.message });
    },
  });

  const requestErasureMutation = useMutation({
    mutationFn: (reason?: string) => requestContactErasure(contactId, reason),
    onSuccess: () => {
      toast.success('Pedido de exclusão registrado', {
        description: 'Prazo de 15 dias. Nada foi apagado: a decisão é do responsável.',
      });
      void invalidate();
    },
    onError: (error: Error) => {
      toast.error('Falha ao registrar o pedido', { description: error.message });
    },
  });

  const decideMutation = useMutation<DecisionResult, Error, { requestId: string; decision: 'completed' | 'rejected' }>({
    mutationFn: ({ requestId, decision }) => decideDataSubjectRequest(requestId, decision),
    onSuccess: (result) => {
      toast.success(
        result.status === 'completed' ? 'Contato anonimizado' : 'Pedido recusado',
        {
          description: result.status === 'completed'
            ? `${result.messages_anonymized} mensagens anonimizadas, ${result.notes_deleted} notas removidas.`
            : 'O titular precisa ser informado da justificativa.',
        },
      );
      void invalidate();
    },
    onError: (error: Error) => {
      toast.error('Falha ao decidir o pedido', { description: error.message });
    },
  });

  return {
    requests: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    exportData: exportMutation.mutateAsync,
    isExporting: exportMutation.isPending,
    requestErasure: requestErasureMutation.mutateAsync,
    isRequesting: requestErasureMutation.isPending,
    decide: decideMutation.mutateAsync,
    isDeciding: decideMutation.isPending,
  };
}
