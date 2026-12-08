import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  mapSuppressionLedger,
  type LedgerPayload,
  type LedgerStatus,
} from '@/components/talkx/suppression/talkxSuppressionLedger';

/**
 * Histórico da supressão medido NO SERVIDOR (`public.talkx_suppression_list`).
 *
 * A RPC existe no banco (admin/supervisor, `authentication_required` para anônimo) e
 * não tinha nenhum chamador: a tela lê `talkx_blacklist` direto com
 * `removed_at IS NULL`, então quem saiu da lista era invisível no painel. Aqui o
 * recorte (status, busca e página) vai para o banco, que devolve a fatia e o total.
 */
export interface UseTalkXSuppressionListParams {
  /** `suprimido` | `expirado` | `removido` | `todos` — o mesmo vocabulário da RPC. */
  status: LedgerStatus;
  /** Busca por nome, e-mail ou telefone; o banco ignora texto vazio. */
  busca?: string;
  /** Página 1-based (a RPC recebe `p_offset`). */
  page?: number;
  /** Linhas por página; a RPC recusa fora de 1..200. */
  pageSize?: number;
  enabled?: boolean;
}

export const TALKX_SUPPRESSION_LIST_PAGE_SIZE = 25;

async function fetchSuppressionList(
  status: LedgerStatus,
  busca: string,
  limite: number,
  offset: number,
): Promise<LedgerPayload> {
  const { data, error } = await supabase.rpc('talkx_suppression_list', {
    p_status: status,
    p_busca: busca === '' ? undefined : busca,
    p_limite: limite,
    p_offset: offset,
  });

  // O erro sobe cru: é o `TalkXQueryBoundary` que separa recusa de papel (`42501`,
  // que não se resolve tentando de novo) de falha de leitura, pelo `code` do
  // PostgREST. Traduzir aqui apagaria essa distinção.
  if (error) throw error;
  return mapSuppressionLedger(data);
}

export function useTalkXSuppressionList({
  status,
  busca = '',
  page = 1,
  pageSize = TALKX_SUPPRESSION_LIST_PAGE_SIZE,
  enabled = true,
}: UseTalkXSuppressionListParams) {
  const termo = busca.trim();
  const offset = Math.max(0, (page - 1) * pageSize);

  return useQuery<LedgerPayload, Error>({
    queryKey: ['talkx-suppression-list', status, termo, pageSize, offset],
    queryFn: () => fetchSuppressionList(status, termo, pageSize, offset),
    enabled,
    staleTime: 60 * 1000,
  });
}
