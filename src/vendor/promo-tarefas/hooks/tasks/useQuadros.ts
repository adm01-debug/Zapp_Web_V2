/**
 * Quadros e colunas que a pessoa vê (plano 200, etapa A-03), pela fonte do
 * sistema (`FonteDeTarefas.listarQuadros`). A RLS do banco já recorta por time,
 * cargo e departamento (`tarefas_pode_ver_quadro`); aqui só ordena.
 *
 * Fonte sem `listarQuadros` (o Zapp, com `conversation_tasks`) devolve listas
 * vazias e nenhuma leitura: o modo Quadro segue com as 5 colunas padrão.
 */
import { useQuery } from '@tanstack/react-query';
import { obterAdaptadorTarefas } from '../../adapter';
import { quadrosVisiveis, type ColunaConfig, type QuadroConfig } from './colunasPorTime';

export const quadrosKey = (usuarioId: string) => ['promo-tarefas', 'quadros', usuarioId] as const;

export interface QuadrosDoUsuario {
  quadros: QuadroConfig[];
  colunas: ColunaConfig[];
  carregando: boolean;
  erro: boolean;
}

const VAZIO: never[] = [];

export function useQuadros(): QuadrosDoUsuario {
  const adaptador = obterAdaptadorTarefas();
  const usuarioId = adaptador.useUsuarioId();
  const listar = adaptador.fonte.listarQuadros;
  const { data, isLoading, isError } = useQuery({
    queryKey: quadrosKey(usuarioId),
    queryFn: async () => {
      const config = await listar!.call(adaptador.fonte);
      return { quadros: quadrosVisiveis(config.quadros), colunas: config.colunas };
    },
    enabled: !!usuarioId && typeof listar === 'function',
    // Configuração muda pouco: não refaz a leitura a cada troca de modo.
    staleTime: 5 * 60_000,
  });
  return {
    quadros: data?.quadros ?? VAZIO,
    colunas: data?.colunas ?? VAZIO,
    carregando: typeof listar === 'function' && !!usuarioId && isLoading,
    erro: isError,
  };
}
