import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { rpcHistorico } from '@/lib/historicoArquivos';
import { HISTORICO_PAGINA, mapHistoricoRow, type HistoricoRow } from '@/lib/historicoWhaticket';

export interface ConversaSemContato {
  id: string;
  nome: string | null;
  telefone: string;
  grupo: boolean;
  motivo: string | null;
  mensagens: number;
  ultima: string | null;
}

type Cursor = Pick<HistoricoRow, 'criada_em' | 'ordem' | 'id'> | null;

/** Conversas do WhaTicket sem contato no Zapp: grupos e números que não identificam ninguém. */
export function useConversasSemContato(aberto: boolean) {
  return useQuery({
    queryKey: ['historico-sem-contato'],
    enabled: aberto,
    queryFn: () => rpcHistorico<ConversaSemContato>('historico_sem_contato', {}),
  });
}

export function useMensagensSemContato(conversaId: string | null) {
  return useInfiniteQuery({
    queryKey: ['historico-sem-contato', conversaId],
    enabled: !!conversaId,
    initialPageParam: null as Cursor,
    queryFn: ({ pageParam: antes }) => rpcHistorico<HistoricoRow>('historico_da_conversa_sem_contato', {
      p_conversa_id: conversaId, p_antes_de: antes?.criada_em ?? null, p_antes_ordem: antes?.ordem ?? null, p_antes_id: antes?.id ?? null, p_limite: HISTORICO_PAGINA,
    }),
    getNextPageParam: (pagina): Cursor | undefined => (pagina.length === HISTORICO_PAGINA ? pagina[pagina.length - 1] : undefined),
    select: (data) => data.pages.flat().map((row) => mapHistoricoRow(row, '')).reverse(),
    staleTime: Infinity, // o histórico não muda
    refetchOnWindowFocus: false,
  });
}
