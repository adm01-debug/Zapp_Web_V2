/**
 * RG-02 — os robôs que agem sozinhos sobre a tarefa.
 *
 * Por que esta tela existe: `tarefa_robos` tem dois gatilhos próprios
 * (`tarefas_robo_antes_de_gravar` e `tarefas_robo_guardar_versao`) que só
 * existem para validar e versionar escrita que nunca chega, e o pg_cron roda
 * `tarefas_robos_rodar()` de minuto em minuto sobre tabela vazia. A tabela só
 * tem policy de SELECT: até aqui a única via de cadastro era `service_role`.
 *
 * Capacidade opcional: hospedeiro que não registra `robos` no adaptador não
 * mostra a aba, igual a `regras` e a `motivosCancelamento`.
 */
import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { obterAdaptadorTarefas } from '../../adapter';
import {
  mensagemDoMotivoRobo,
  type LinhaExecucao,
  type LinhaPasso,
  type LinhaRobo,
  type ModeloAviso,
  type RascunhoRobo,
  type ResultadoRobo,
} from '../../adapters/supabaseRobosTarefa';

export const robosKey = (quadroId: string | null) => ['tarefas-robos', quadroId ?? 'todos'] as const;
export const execucoesKey = (roboId: string) => ['tarefas-robo-execucoes', roboId] as const;
export const passosKey = (execucaoId: string) => ['tarefas-robo-passos', execucaoId] as const;
export const modelosAvisoKey = ['tarefas-modelos-aviso'] as const;
export const podeConfigurarRobosKey = (timeId: string | null) =>
  ['tarefas-pode-configurar-robos', timeId ?? 'nenhum'] as const;

/** Esta instalação sabe configurar robô pela tela? */
export function useTemRobos(): boolean {
  return typeof obterAdaptadorTarefas().robos?.listar === 'function';
}

/** Se o usuário de agora configura robôs deste time. `false` enquanto carrega. */
export function usePodeConfigurarRobos(timeId: string | null): boolean {
  const { robos } = obterAdaptadorTarefas();
  const { data } = useQuery({
    queryKey: podeConfigurarRobosKey(timeId),
    queryFn: () => robos!.podeConfigurar(timeId!),
    enabled: !!timeId && typeof robos?.podeConfigurar === 'function',
    staleTime: 5 * 60_000,
  });
  return data === true;
}

/** Modelos de aviso aprovados; lista vazia é o estado normal hoje. */
export function useModelosAviso(): { modelos: ModeloAviso[]; carregando: boolean } {
  const { robos } = obterAdaptadorTarefas();
  const { data, isLoading } = useQuery({
    queryKey: modelosAvisoKey,
    queryFn: () => robos!.modelosAviso(),
    enabled: typeof robos?.modelosAviso === 'function',
    staleTime: 5 * 60_000,
  });
  return { modelos: data ?? [], carregando: isLoading };
}

/** Histórico de um robô: as últimas execuções e, sob demanda, os passos de uma. */
export function useExecucoesRobo(roboId: string | null): {
  execucoes: LinhaExecucao[];
  carregando: boolean;
  erro: boolean;
} {
  const { robos } = obterAdaptadorTarefas();
  const { data, isLoading, isError } = useQuery({
    queryKey: execucoesKey(roboId ?? 'nenhum'),
    queryFn: () => robos!.execucoes(roboId!),
    enabled: !!roboId && typeof robos?.execucoes === 'function',
    staleTime: 30_000,
  });
  return { execucoes: data ?? [], carregando: !!roboId && isLoading, erro: isError };
}

export function usePassosExecucao(execucaoId: string | null): {
  passos: LinhaPasso[];
  carregando: boolean;
} {
  const { robos } = obterAdaptadorTarefas();
  const { data, isLoading } = useQuery({
    queryKey: passosKey(execucaoId ?? 'nenhuma'),
    queryFn: () => robos!.passos(execucaoId!),
    enabled: !!execucaoId && typeof robos?.passos === 'function',
    staleTime: 30_000,
  });
  return { passos: data ?? [], carregando: !!execucaoId && isLoading };
}

export interface EstadoRobos {
  robos: LinhaRobo[];
  carregando: boolean;
  erro: boolean;
  salvar(rascunho: RascunhoRobo): Promise<ResultadoRobo>;
  ligar(id: string, ativo: boolean): Promise<ResultadoRobo>;
  salvando: boolean;
  alternando: boolean;
  /** Texto pronto do último erro de negócio, ou null. */
  ultimoErro: string | null;
}

export function useRobosTarefa(quadroId: string | null, somenteAtivos = false): EstadoRobos {
  const { robos: fonte } = obterAdaptadorTarefas();
  const qc = useQueryClient();
  const habilitado = typeof fonte?.listar === 'function';

  const { data, isLoading, isError } = useQuery({
    queryKey: [...robosKey(quadroId), somenteAtivos],
    queryFn: () => fonte!.listar({ quadroId: quadroId ?? undefined, somenteAtivos }),
    enabled: habilitado,
    staleTime: 60_000,
  });

  const invalidar = useCallback(() => {
    void qc.invalidateQueries({ queryKey: robosKey(quadroId) });
  }, [qc, quadroId]);

  const mutSalvar = useMutation({
    mutationFn: (rascunho: RascunhoRobo) => fonte!.salvar(rascunho),
    // Invalida mesmo com `ok` false: um `robo_nao_encontrado` é justamente o
    // sinal de que a cópia local envelheceu.
    onSettled: invalidar,
  });

  const mutLigar = useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) => fonte!.ligar(id, ativo),
    onSettled: invalidar,
  });

  const ultimoErro = useMemo(() => {
    const r = (mutSalvar.data ?? mutLigar.data) as ResultadoRobo | undefined;
    if (r && r.ok === false) return mensagemDoMotivoRobo(r.error);
    if (mutSalvar.isError || mutLigar.isError) return mensagemDoMotivoRobo(undefined);
    return null;
  }, [mutSalvar.data, mutSalvar.isError, mutLigar.data, mutLigar.isError]);

  return {
    robos: data ?? [],
    carregando: habilitado && isLoading,
    erro: isError,
    salvar: (rascunho) => mutSalvar.mutateAsync(rascunho),
    ligar: (id, ativo) => mutLigar.mutateAsync({ id, ativo }),
    salvando: mutSalvar.isPending,
    alternando: mutLigar.isPending,
    ultimoErro,
  };
}
