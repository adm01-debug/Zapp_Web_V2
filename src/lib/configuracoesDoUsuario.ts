import type { QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { queryClient } from '@/lib/queryClient';

export type LinhaDeConfiguracoes = Database['public']['Tables']['user_settings']['Row'];

/**
 * A linha de `user_settings` do próprio usuário, lida uma vez para o app inteiro.
 *
 * Tour, avisos sonoros e aparência consultavam a mesma linha cada um por si, e o painel da
 * conversa repetia a cada conversa aberta. A RPC do boot já a traz inteira e semeia esta chave
 * (`seedAppBootstrapCaches`). Quem grava chama `esquecerConfiguracoes`: a leitura seguinte vai
 * ao banco.
 */
export function configuracoesQuery(userId: string) {
  return {
    queryKey: ['user-settings-row', userId] as const,
    queryFn: async (): Promise<LinhaDeConfiguracoes | null> => {
      // Quem monta antes da tela (avisos sonoros) chega com o boot em voo: espera por ele.
      const boot = queryClient.getQueryState(['app-bootstrap', userId]);
      if (boot?.fetchStatus === 'fetching' && boot.dataUpdateCount === 0) {
        const dados = await queryClient.fetchQuery<{ user_settings?: LinhaDeConfiguracoes | null }>({ queryKey: ['app-bootstrap', userId] })
          .catch(() => null);
        if (dados?.user_settings !== undefined) return dados.user_settings;
      }
      const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
    staleTime: 5 * 60 * 1000,
    // Quem consome já tem a própria regra de nova tentativa.
    retry: false,
  };
}

/** Depois de gravar: descarta a leitura em voo e a guardada. */
export async function esquecerConfiguracoes(cliente: QueryClient, userId: string): Promise<void> {
  const { queryKey } = configuracoesQuery(userId);
  await cliente.cancelQueries({ queryKey });
  cliente.removeQueries({ queryKey });
}
