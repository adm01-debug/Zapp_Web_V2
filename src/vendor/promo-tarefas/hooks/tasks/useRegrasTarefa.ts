/**
 * RG-01 — as regras que transformam evento em tarefa.
 *
 * Por que esta tela existe: sem nenhuma linha em `regras_tarefa`, a edge
 * `tarefas-inbox` grava o evento em `tarefa_inbox` e `tarefas_processar_evento`
 * não acha regra para casar — nenhuma tarefa nasce. Até aqui a única via de
 * escrita era `service_role` (TI), então o motor ficava inerte esperando alguém
 * rodar SQL à mão.
 *
 * Capacidade opcional: hospedeiro que não registra `regras` no adaptador não
 * mostra a aba, igual a `motivosCancelamento`.
 */
import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { obterAdaptadorTarefas } from '../../adapter';
import {
  mensagemDoMotivo,
  type LinhaRegra,
  type RascunhoRegra,
  type ResultadoRegra,
} from '../../adapters/supabaseRegrasTarefa';

export const regrasKey = (timeId: string | null) => ['tarefas-regras', timeId ?? 'todos'] as const;
export const podeConfigurarKey = (timeId: string | null) =>
  ['tarefas-pode-configurar', timeId ?? 'nenhum'] as const;

/** Esta instalação sabe configurar regra pela tela? */
export function useTemRegras(): boolean {
  return typeof obterAdaptadorTarefas().regras?.listar === 'function';
}

/** Se o usuário de agora configura regras deste time. `false` enquanto carrega. */
export function usePodeConfigurarRegras(timeId: string | null): boolean {
  const { regras } = obterAdaptadorTarefas();
  const { data } = useQuery({
    queryKey: podeConfigurarKey(timeId),
    queryFn: () => regras!.podeConfigurar(timeId!),
    enabled: !!timeId && typeof regras?.podeConfigurar === 'function',
    staleTime: 5 * 60_000,
  });
  return data === true;
}

export interface EstadoRegras {
  regras: LinhaRegra[];
  carregando: boolean;
  erro: boolean;
  salvar(rascunho: RascunhoRegra): Promise<ResultadoRegra>;
  desligar(id: string): Promise<ResultadoRegra>;
  apagar(id: string): Promise<ResultadoRegra>;
  salvando: boolean;
  removendo: boolean;
  /** Texto pronto do último erro de negócio, ou null. */
  ultimoErro: string | null;
}

export function useRegrasTarefa(timeId: string | null, somenteAtivas = false): EstadoRegras {
  const { regras: fonte } = obterAdaptadorTarefas();
  const qc = useQueryClient();
  const habilitado = typeof fonte?.listar === 'function';

  const { data, isLoading, isError } = useQuery({
    queryKey: [...regrasKey(timeId), somenteAtivas],
    queryFn: () => fonte!.listar({ timeId: timeId ?? undefined, somenteAtivas }),
    enabled: habilitado,
    staleTime: 60_000,
  });

  const invalidar = useCallback(() => {
    void qc.invalidateQueries({ queryKey: regrasKey(timeId) });
  }, [qc, timeId]);

  const mutSalvar = useMutation({
    mutationFn: (rascunho: RascunhoRegra) => fonte!.salvar(rascunho),
    // Invalida mesmo quando `ok` é false: a lista pode ter mudado por outra aba,
    // e um "regra_nao_encontrada" é justamente o sinal de que a cópia local envelheceu.
    onSettled: invalidar,
  });

  const mutRemover = useMutation({
    mutationFn: ({ id, apagar }: { id: string; apagar: boolean }) => fonte!.remover(id, apagar),
    onSettled: invalidar,
  });

  const ultimoErro = useMemo(() => {
    const r = (mutSalvar.data ?? mutRemover.data) as ResultadoRegra | undefined;
    if (r && r.ok === false) return mensagemDoMotivo(r.error);
    if (mutSalvar.isError || mutRemover.isError) return mensagemDoMotivo(undefined);
    return null;
  }, [mutSalvar.data, mutSalvar.isError, mutRemover.data, mutRemover.isError]);

  return {
    regras: data ?? [],
    carregando: habilitado && isLoading,
    erro: isError,
    salvar: (rascunho) => mutSalvar.mutateAsync(rascunho),
    desligar: (id) => mutRemover.mutateAsync({ id, apagar: false }),
    apagar: (id) => mutRemover.mutateAsync({ id, apagar: true }),
    salvando: mutSalvar.isPending,
    removendo: mutRemover.isPending,
    ultimoErro,
  };
}
