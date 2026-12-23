/**
 * RG-04 — os modelos de aviso que o robô manda.
 *
 * Por que esta tela existe: `tarefa_modelos_aviso` só tem policy e GRANT de
 * SELECT, então a única via de cadastro era `service_role` e a tabela está
 * vazia. Com ela vazia, a ação `avisar` do robô é inalcançável — o formulário
 * do robô desabilita "+ avisar" quando não há modelo aprovado, que é sempre.
 *
 * Capacidade opcional: hospedeiro que não registra `avisos` no adaptador não
 * mostra o botão, igual a `regras` e `robos`.
 */
import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { obterAdaptadorTarefas } from '../../adapter';
import {
  mensagemDoMotivoAviso,
  type LinhaModeloAviso,
  type RascunhoModeloAviso,
  type ResultadoAviso,
} from '../../adapters/supabaseModelosAviso';

export const avisosKey = (sistema: string | null) => ['tarefas-avisos', sistema ?? 'todos'] as const;
export const podeConfigurarAvisosKey = ['tarefas-pode-configurar-avisos'] as const;
export const podeAprovarAvisoKey = ['tarefas-pode-aprovar-aviso'] as const;

/** Esta instalação sabe cadastrar modelo de aviso pela tela? */
export function useTemAvisos(): boolean {
  return typeof obterAdaptadorTarefas().avisos?.listar === 'function';
}

/** Se o usuário de agora cria e altera modelo. `false` enquanto carrega. */
export function usePodeConfigurarAvisos(): boolean {
  const { avisos } = obterAdaptadorTarefas();
  const { data } = useQuery({
    queryKey: podeConfigurarAvisosKey,
    queryFn: () => avisos!.podeConfigurar(),
    enabled: typeof avisos?.podeConfigurar === 'function',
    staleTime: 5 * 60_000,
  });
  return data === true;
}

/** Se o usuário de agora APROVA. Quase sempre `false`: é decisão do dono. */
export function usePodeAprovarAviso(): boolean {
  const { avisos } = obterAdaptadorTarefas();
  const { data } = useQuery({
    queryKey: podeAprovarAvisoKey,
    queryFn: () => avisos!.podeAprovar(),
    enabled: typeof avisos?.podeAprovar === 'function',
    staleTime: 5 * 60_000,
  });
  return data === true;
}

export interface EstadoAvisos {
  modelos: LinhaModeloAviso[];
  carregando: boolean;
  erro: boolean;
  salvar(rascunho: RascunhoModeloAviso): Promise<ResultadoAviso>;
  aprovar(id: string, aprovar: boolean): Promise<ResultadoAviso>;
  ligar(id: string, ativo: boolean): Promise<ResultadoAviso>;
  salvando: boolean;
  /** Texto pronto do último erro de negócio, ou null. */
  ultimoErro: string | null;
  /** `true` quando o último salvar derrubou a aprovação que existia. */
  aprovacaoCaiu: boolean;
}

export function useAvisosTarefa(sistema: string | null): EstadoAvisos {
  const { avisos: fonte } = obterAdaptadorTarefas();
  const qc = useQueryClient();
  const habilitado = typeof fonte?.listar === 'function';

  const { data, isLoading, isError } = useQuery({
    queryKey: avisosKey(sistema),
    queryFn: () => fonte!.listar({ sistema: sistema ?? undefined }),
    enabled: habilitado,
    staleTime: 60_000,
  });

  const invalidar = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['tarefas-avisos'] });
    // A lista de ESCOLHA do robô (só ativos e aprovados) muda junto.
    void qc.invalidateQueries({ queryKey: ['tarefas-modelos-aviso'] });
  }, [qc]);

  const mutSalvar = useMutation({
    mutationFn: (rascunho: RascunhoModeloAviso) => fonte!.salvar(rascunho),
    onSettled: invalidar,
  });
  const mutAprovar = useMutation({
    mutationFn: ({ id, aprovar }: { id: string; aprovar: boolean }) => fonte!.aprovar(id, aprovar),
    onSettled: invalidar,
  });
  const mutLigar = useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) => fonte!.ligar(id, ativo),
    onSettled: invalidar,
  });

  const ultimoErro = useMemo(() => {
    const r = (mutSalvar.data ?? mutAprovar.data ?? mutLigar.data) as ResultadoAviso | undefined;
    if (r && r.ok === false) return mensagemDoMotivoAviso(r.error);
    if (mutSalvar.isError || mutAprovar.isError || mutLigar.isError) {
      return mensagemDoMotivoAviso(undefined);
    }
    return null;
  }, [mutSalvar.data, mutSalvar.isError, mutAprovar.data, mutAprovar.isError, mutLigar.data, mutLigar.isError]);

  return {
    modelos: data ?? [],
    carregando: habilitado && isLoading,
    erro: isError,
    salvar: (rascunho) => mutSalvar.mutateAsync(rascunho),
    aprovar: (id, aprovar) => mutAprovar.mutateAsync({ id, aprovar }),
    ligar: (id, ativo) => mutLigar.mutateAsync({ id, ativo }),
    salvando: mutSalvar.isPending,
    ultimoErro,
    aprovacaoCaiu: (mutSalvar.data as ResultadoAviso | undefined)?.aprovacao_caiu === true,
  };
}
