import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { rpcHistorico } from '@/lib/historicoArquivos';
import { HISTORICO_PAGINA, mapHistoricoRow, type HistoricoRow } from '@/lib/historicoWhaticket';

export interface ConversaSemContato {
  id: string;
  nome: string | null;
  telefone: string;
  grupo: boolean;
  /** Em `outro-numero`, o titular do WhatsApp. */
  motivo: string | null;
  mensagens: number;
  ultima: string | null;
}

/** `outro-numero`: WhatsApp de outro titular, nunca misturado às conversas da empresa (migration 20270101190000). */
export type ListaDoHistorico = 'sem-contato' | 'outro-numero';

const RPC: Record<ListaDoHistorico, { lista: string; conversa: string }> = {
  'sem-contato': { lista: 'historico_sem_contato', conversa: 'historico_da_conversa_sem_contato' },
  'outro-numero': { lista: 'historico_outro_numero_lista', conversa: 'historico_outro_numero_conversa' },
};

type Cursor = Pick<HistoricoRow, 'criada_em' | 'ordem' | 'id'> | null;

/** Conversas do WhaTicket sem contato no Zapp: grupos e números que não identificam ninguém. */
export function useConversasSemContato(aberto: boolean, lista: ListaDoHistorico = 'sem-contato') {
  return useQuery({
    queryKey: ['historico-sem-contato', lista],
    enabled: aberto,
    queryFn: () => rpcHistorico<ConversaSemContato>(RPC[lista].lista, {}),
  });
}

export function useMensagensSemContato(conversaId: string | null, lista: ListaDoHistorico = 'sem-contato') {
  return useInfiniteQuery({
    queryKey: ['historico-sem-contato', lista, conversaId],
    enabled: !!conversaId,
    initialPageParam: null as Cursor,
    queryFn: ({ pageParam: antes }) => rpcHistorico<HistoricoRow>(RPC[lista].conversa, {
      p_conversa_id: conversaId, p_antes_de: antes?.criada_em ?? null, p_antes_ordem: antes?.ordem ?? null, p_antes_id: antes?.id ?? null, p_limite: HISTORICO_PAGINA,
    }),
    getNextPageParam: (pagina): Cursor | undefined => (pagina.length === HISTORICO_PAGINA ? pagina[pagina.length - 1] : undefined),
    select: (data) => data.pages.flat().map((row) => mapHistoricoRow(row, '')).reverse(),
    staleTime: Infinity, // o histórico não muda
    refetchOnWindowFocus: false,
  });
}
