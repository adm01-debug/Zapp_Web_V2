import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabaseHelpers';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/**
 * Linha da agenda do banco exibida na aba "Tarefas agendadas".
 *
 * Os campos vêm da RPC `admin_list_cron_jobs()`. O texto do COMANDO SQL do job
 * (`cron.job.command`) não existe aqui de propósito: a RPC não o devolve e a tela
 * não pode mostrá-lo.
 *
 * `permitido` vem da própria RPC: a agenda devolve TODOS os jobs do pg_cron, mas só
 * os que estão na allow-list aceitam ligar/desligar (`admin_toggle_cron_job`). Os
 * demais aparecem como leitura — sem isso, um job que falha todo dia (o caso do
 * `copilot-retention-daily`, 7 falhas em 7 dias em 26/11/2026) não aparecia em tela.
 */
export interface TarefaAgendada {
  jobname: string;
  schedule: string;
  active: boolean;
  last_status: string | null;
  last_run_at: string | null;
  last_return_message: string | null;
  permitido: boolean;
  /**
   * Histórico da janela que o pg_cron retém (7 dias). Sem isto a tela mostrava
   * "Sucesso" para `run_queue_rebalance`, que falhou 1.534 vezes entre 29/11 e
   * 05/12/2026 e só acertou na última execução. RPC aplicada = números reais;
   * RPC antiga ainda no banco = campos ausentes, tratados como desconhecidos
   * (`null`), nunca como zero — zero afirmaria "nenhuma falha".
   */
  runs_24h: number | null;
  failures_24h: number | null;
  failures_7d: number | null;
  last_failure_at: string | null;
  last_failure_message: string | null;
}

// A RPC devolve o texto cru do `RAISE EXCEPTION` (ex.: "admin_list_cron_jobs:
// acesso restrito a administradores"). Nada disso vai para a tela: negação de
// acesso vira a mensagem fixa do helper (sem nome de função, tabela ou policy) e
// o resto vira um texto genérico.
function mensagemDeErro(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  return 'Não foi possível falar com a agenda do banco. Tente novamente.';
}

// Contagem ausente (RPC antiga ainda no banco) fica `null`: a tela diz "sem
// histórico" em vez de "0 falhas", que seria uma afirmação falsa.
function numeroOuNulo(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

// A mesma chave para a aba toda: cada troca de aba remonta o componente, e o
// cache do react-query evita reconsultar o banco a cada clique (staleTime).
export const CHAVE_TAREFAS_AGENDADAS = ['admin-cron-jobs'] as const;

export function useTarefasAgendadas() {
  const [alterando, setAlterando] = useState<string | null>(null);
  // Trava de reentrada: sem ela, dois cliques no interruptor disparariam duas
  // chamadas de `admin_toggle_cron_job` para o mesmo job.
  const emAndamento = useRef(false);

  const { data, error, isLoading, refetch } = useQuery({
    queryKey: CHAVE_TAREFAS_AGENDADAS,
    queryFn: async (): Promise<TarefaAgendada[]> => {
      const { data: linhas, error: erroConsulta } = await (supabase.rpc as unknown as (fn: string) => Promise<{ data: TarefaAgendada[] | null; error: Error | null }>)('admin_list_cron_jobs');
      // O erro cru (com nome de função/policy) NUNCA é exibido: ele sobe e é
      // traduzido por `mensagemDeErro` antes de chegar à tela.
      if (erroConsulta) throw erroConsulta;

      return (linhas ?? []).map((linha: TarefaAgendada) => ({
        jobname: linha.jobname,
        schedule: linha.schedule,
        active: linha.active,
        last_status: linha.last_status ?? null,
        last_run_at: linha.last_run_at ?? null,
        last_return_message: linha.last_return_message ?? null,
        permitido: linha.permitido === true,
        runs_24h: numeroOuNulo(linha.runs_24h),
        failures_24h: numeroOuNulo(linha.failures_24h),
        failures_7d: numeroOuNulo(linha.failures_7d),
        last_failure_at: linha.last_failure_at ?? null,
        last_failure_message: linha.last_failure_message ?? null,
      }));
    },
    staleTime: 30_000,
  });

  const recarregar = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const alternar = useCallback(
    async (jobname: string, ativo: boolean) => {
      if (emAndamento.current) return false;
      emAndamento.current = true;
      setAlterando(jobname);

      const { error: erroAlteracao } = await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: Error | null }>)('admin_toggle_cron_job', {
        p_jobname: jobname,
        p_ativo: ativo,
      });

      emAndamento.current = false;
      setAlterando(null);

      if (erroAlteracao) {
        toast.error(mensagemDeErro(erroAlteracao));
        return false;
      }

      toast.success(ativo ? `Tarefa "${jobname}" ativada.` : `Tarefa "${jobname}" pausada.`);
      // Recarrega em silêncio: a lista já está na tela e o interruptor acabou de
      // mudar — não faz sentido trocá-la por um esqueleto.
      await refetch();
      return true;
    },
    [refetch],
  );

  return {
    tarefas: data ?? [],
    carregando: isLoading,
    erro: error ? mensagemDeErro(error) : null,
    alterando,
    recarregar,
    alternar,
  };
}
