import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * De-para de departamentos do DP (`tarefa_times_dp`): para cada departamento que chega
 * do Departamento Pessoal (`dp_departamento`), qual departamento do Zapp usar (`time_id`).
 *
 * `public.tarefas_aplicar_colaborador` consulta este de-para ao aplicar um evento de
 * colaborador e, quando nao acha a linha, cai no `coalesce` e grava o departamento cru
 * do DP em `acesso_usuario.departamento_id`, devolvendo `'aviso': 'departamento_sem_de_para'`.
 *
 * A tabela nunca teve tela: medido em producao em 27/12/2026, 0 linhas no de-para contra
 * 7 departamentos de origem ja em uso por 12 dos 15 colaboradores. Cadastrar era
 * operacao de banco, e ate a migration `20261225220000` nem havia policy de escrita.
 *
 * `time_id` e texto livre (so `CHECK (length(btrim(time_id)) > 0)`, sem FK), entao o
 * formulario aceita o identificador que o DP e o Zapp combinarem — a tela nao inventa
 * um dominio de valores que o banco nao tem.
 */

export const DEPARA_QUERY_KEY = ['admin', 'tarefa-times-dp'] as const;

/** Teto de linhas lidas. O de-para tem uma linha por departamento; serve de freio. */
export const LIMITE_DE_LINHAS = 200;

/** Uma linha do de-para. */
export interface DeParaDeDepartamento {
  /** Departamento como o DP manda: id ou nome em minusculas. E a chave primaria. */
  origem: string;
  /** Departamento do Zapp que passa a valer. */
  destino: string;
  atualizadoEm: string | null;
}

/** Um departamento de origem que ja chegou do DP, com quantos colaboradores dependem dele. */
export interface OrigemEmUso {
  origem: string;
  colaboradores: number;
  /** true quando ja existe linha de de-para para esta origem. */
  mapeada: boolean;
}

/** O que o formulario envia. */
export interface EntradaDeDePara {
  origem: string;
  destino: string;
}

export interface DeParaDeDepartamentos {
  linhas: DeParaDeDepartamento[];
  origens: OrigemEmUso[];
}

/** Converte as linhas do banco, descartando o que nao serve para a tela. */
export function montarDePara(linhas: unknown, colaboradores: unknown): DeParaDeDepartamentos {
  const linhasDoBanco = Array.isArray(linhas) ? linhas : [];
  const linhasDeColaborador = Array.isArray(colaboradores) ? colaboradores : [];

  const mapeadas = linhasDoBanco.flatMap((linha): DeParaDeDepartamento[] => {
    if (typeof linha !== 'object' || linha === null) return [];
    const registro = linha as Record<string, unknown>;
    const origem = registro.dp_departamento;
    const destino = registro.time_id;
    if (typeof origem !== 'string' || typeof destino !== 'string') return [];
    return [{
      origem,
      destino,
      atualizadoEm: typeof registro.atualizado_em === 'string' ? registro.atualizado_em : null,
    }];
  });

  const jaMapeadas = new Set(mapeadas.map((linha) => linha.origem));

  // Quantos colaboradores dependem de cada departamento de origem: e o que diz ao
  // operador qual de-para falta cadastrar primeiro.
  const contagem = new Map<string, number>();
  for (const linha of linhasDeColaborador) {
    if (typeof linha !== 'object' || linha === null) continue;
    const departamento = (linha as Record<string, unknown>).departamento_id;
    if (typeof departamento !== 'string' || departamento.trim() === '') continue;
    contagem.set(departamento, (contagem.get(departamento) ?? 0) + 1);
  }

  return {
    linhas: mapeadas,
    origens: [...contagem.entries()]
      .map(([origem, colaboradores]) => ({ origem, colaboradores, mapeada: jaMapeadas.has(origem) }))
      // Sem de-para primeiro, e entre iguais o que afeta mais gente.
      .sort((a, b) => Number(a.mapeada) - Number(b.mapeada) || b.colaboradores - a.colaboradores || a.origem.localeCompare(b.origem)),
  };
}

async function buscarDePara(): Promise<DeParaDeDepartamentos> {
  const [linhas, colaboradores] = await Promise.all([
    supabase
      .from('tarefa_times_dp')
      .select('dp_departamento, time_id, atualizado_em')
      .order('dp_departamento', { ascending: true })
      .limit(LIMITE_DE_LINHAS),
    supabase
      .from('acesso_usuario')
      .select('departamento_id')
      .not('departamento_id', 'is', null)
      .limit(LIMITE_DE_LINHAS),
  ]);

  // Sem a lista de origens o operador nao sabe o que falta mapear; recusa de leitura
  // derruba a tela inteira em vez de mostrar um de-para pela metade.
  const recusa = [linhas, colaboradores].find((resposta) => resposta.error !== null);
  if (recusa?.error) throw new Error(describeAccessError(recusa.error));

  return montarDePara(linhas.data, colaboradores.data);
}

export function useTarefaTimesDp() {
  const clienteDeConsultas = useQueryClient();

  const query = useQuery({
    queryKey: DEPARA_QUERY_KEY,
    queryFn: buscarDePara,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const invalidar = () => clienteDeConsultas.invalidateQueries({ queryKey: DEPARA_QUERY_KEY });

  /**
   * Cria ou troca o destino de um departamento. `dp_departamento` e a chave primaria,
   * entao salvar de novo a mesma origem e edicao, nunca uma segunda linha.
   */
  const salvar = useMutation({
    mutationFn: async (entrada: EntradaDeDePara) => {
      const origem = entrada.origem.trim();
      const destino = entrada.destino.trim();
      if (!origem) throw new Error('Informe o departamento que vem do DP.');
      if (!destino) throw new Error('Informe o departamento do Zapp que passa a valer.');
      const { error } = await supabase
        .from('tarefa_times_dp')
        .upsert(
          { dp_departamento: origem, time_id: destino, atualizado_em: new Date().toISOString() },
          { onConflict: 'dp_departamento' },
        );
      if (error) throw new Error(describeAccessError(error));
    },
    onSuccess: invalidar,
  });

  /** Remove o de-para: o departamento volta a cair no cru do DP. */
  const remover = useMutation({
    mutationFn: async (origem: string) => {
      // Sem permissão de ver a linha, o banco apaga zero linhas e não dá erro: pedir de volta o
      // que saiu é o que diferencia "removido" de "nada aconteceu".
      const { data, error } = await supabase
        .from('tarefa_times_dp').delete().eq('dp_departamento', origem).select('dp_departamento');
      if (error) throw new Error(describeAccessError(error));
      if (!data?.length) throw new Error('Nada foi removido: o de-para não existe mais ou você não tem acesso a ele.');
    },
    onSuccess: invalidar,
  });

  return {
    linhas: query.data?.linhas ?? [],
    origens: query.data?.origens ?? [],
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
    salvarDePara: salvar.mutateAsync,
    salvando: salvar.isPending,
    removerDePara: remover.mutateAsync,
    removendo: remover.isPending,
  };
}
