import { supabase } from '@/integrations/supabase/client';

/**
 * RPC criada pela migration de ZAPP-11 e ainda fora de `types.ts` (gerado).
 * Mesmo padrao de `supabaseHelpers.fromTable`: cliente dinamico sem `any` solto.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DynamicClient = { rpc: (fn: string, args: Record<string, unknown>) => any };

/**
 * ZAPP-11 — limiar de leitura em lote, espelho de `public.zapp_bulk_read_limite()`.
 * Leitura acima disso entra em `rls_leituras_bulk` via `registrar_leitura_em_lote`.
 */
export const ZAPP_BULK_READ_LIMIT = 50;

/** Teto real de linhas por chamada (ZAPP-08/09). A RPC recusa volume acima. */
export const ZAPP_BULK_READ_HARD_CAP = 100;

export type TabelaTrilha = 'contacts' | 'messages' | 'profiles';

/**
 * Registra na trilha append-only uma leitura acima do limiar. Nao lanca: a
 * trilha nunca derruba a tela. Devolve o id do registro, ou null quando a
 * chamada foi ignorada (volume abaixo do limiar) ou falhou.
 */
export async function registrarLeituraEmLote(
  tabela: TabelaTrilha,
  linhas: number,
): Promise<number | null> {
  if (!Number.isFinite(linhas) || linhas <= ZAPP_BULK_READ_LIMIT) return null;
  if (linhas > ZAPP_BULK_READ_HARD_CAP) {
    // Acima do teto real de leitura por chamada: registra como teto e deixa o
    // chamador corrigir a paginacao. Nunca silencia a leitura.
    linhas = ZAPP_BULK_READ_HARD_CAP;
  }
  try {
    const { data, error } = await (supabase as unknown as DynamicClient).rpc('registrar_leitura_em_lote', {
      p_tabela: tabela,
      p_linhas: linhas,
      p_origem: 'rest',
    });
    if (error) {
      console.warn('[ZAPP-11] trilha de leitura nao registrada', error.message);
      return null;
    }
    return typeof data === 'number' ? data : null;
  } catch (lancado) {
    console.warn('[ZAPP-11] trilha de leitura nao registrada', lancado);
    return null;
  }
}
