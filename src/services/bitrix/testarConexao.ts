import { supabase } from '@/integrations/supabase/client';
import { parseEdgeError } from '@/lib/invokeEdge';

/**
 * Testa a conexao com o Bitrix chamando a edge `bitrix-api` com uma listagem
 * minima de lead. Devolve a mensagem de falha pronta para a tela, porque com
 * status nao-2xx o SDK devolve data=null e o texto real da edge (ex.: segredo
 * nao configurado) so vem lendo o corpo do erro.
 */
export async function testarConexaoBitrix(padrao: string): Promise<{ ok: boolean; mensagem?: string }> {
  const { data, error } = await supabase.functions.invoke('bitrix-api', {
    body: { action: 'list', entityType: 'lead', filters: { LIMIT: 1 } },
  });

  if (error) {
    const parsed = await parseEdgeError(error, padrao);
    return { ok: false, mensagem: parsed.message || padrao };
  }
  if (data?.error) {
    return { ok: false, mensagem: typeof data.error === 'string' ? data.error : padrao };
  }
  return { ok: true };
}