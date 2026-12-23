import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Religamento automático das conexões WhatsApp (`reconnection_logs`).
 *
 * Quando a conexão cai, o backend tenta religar sozinho e grava cada tentativa aqui
 * (`attempt`, `result`, `reason`). A tabela tem `GRANT SELECT ... TO authenticated` e
 * nunca teve tela: medido em produção em 21/12/2026 ela guarda 7 tentativas reais — três
 * falhas seguidas em 11/12 (`HTTP 500: client disconnected`) e três sucessos em 14/12 —
 * e nenhuma delas aparecia em lugar nenhum do sistema. O painel de saúde mostra o
 * heartbeat (`connection_health_logs`), que é outra coisa: ele diz se a conexão responde
 * agora, não quantas vezes ela caiu e voltou sozinha.
 *
 * Por que importa: queda que se resolve sozinha some do radar, mas três tentativas
 * falhas seguidas é aviso de que a próxima queda não vai voltar.
 */

/** Teto de linhas lidas. A tabela cresce só quando a conexão cai. */
export const LIMITE_DE_RELIGAMENTOS = 50;

export interface Religamento {
  id: string;
  /** Nome da conexão; o identificador cru só aparece se a conexão sumiu do cadastro. */
  conexao: string;
  /** Número da tentativa dentro da rodada de religamento. */
  tentativa: number;
  sucesso: boolean;
  /** Motivo da falha, como o backend registrou. `null` quando deu certo. */
  motivo: string | null;
  quando: string | null;
}

export interface ResumoDeReligamentos {
  religamentos: Religamento[];
  /** Falhas na lista — quantas tentativas não conseguiram religar. */
  falhas: number;
}

/** Converte as linhas do banco, descartando o que não serve para a tela. */
export function montarReligamentos(
  linhas: unknown,
  nomePorConexao: Map<string, string>,
): ResumoDeReligamentos {
  const registros = Array.isArray(linhas) ? linhas : [];
  const religamentos = registros.flatMap((linha): Religamento[] => {
    if (typeof linha !== 'object' || linha === null) return [];
    const registro = linha as Record<string, unknown>;
    if (typeof registro.id !== 'string') return [];
    const conexao = typeof registro.connection_id === 'string' ? registro.connection_id : null;
    return [{
      id: registro.id,
      conexao: (conexao && nomePorConexao.get(conexao)) || conexao || 'conexão removida',
      tentativa: typeof registro.attempt === 'number' ? registro.attempt : 0,
      sucesso: registro.result === 'success',
      motivo: typeof registro.reason === 'string' && registro.reason.length > 0 ? registro.reason : null,
      quando: typeof registro.created_at === 'string' ? registro.created_at : null,
    }];
  });

  return { religamentos, falhas: religamentos.filter((item) => !item.sucesso).length };
}

async function buscarReligamentos(): Promise<ResumoDeReligamentos> {
  const [logs, conexoes] = await Promise.all([
    supabase
      .from('reconnection_logs')
      .select('id, connection_id, attempt, result, reason, created_at')
      .order('created_at', { ascending: false })
      .limit(LIMITE_DE_RELIGAMENTOS),
    supabase.from('whatsapp_connections').select('id, name'),
  ]);

  if (logs.error) throw new Error(describeAccessError(logs.error));

  // A lista de conexões é só para trocar o id pelo nome: se ela for recusada, a tela
  // ainda vale (mostra o id), em vez de esconder a queda que de fato aconteceu.
  const nomePorConexao = new Map<string, string>();
  for (const linha of Array.isArray(conexoes.data) ? conexoes.data : []) {
    if (linha && typeof linha === 'object') {
      const registro = linha as Record<string, unknown>;
      if (typeof registro.id === 'string' && typeof registro.name === 'string') {
        nomePorConexao.set(registro.id, registro.name);
      }
    }
  }

  return montarReligamentos(logs.data, nomePorConexao);
}

export function useReconnectionLogs() {
  const query = useQuery({
    queryKey: ['connections', 'reconnection-logs'],
    queryFn: buscarReligamentos,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  return {
    religamentos: query.data?.religamentos ?? [],
    falhas: query.data?.falhas ?? 0,
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
  };
}
