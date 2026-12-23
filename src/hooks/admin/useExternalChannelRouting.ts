import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Rota de canal do ecossistema externo (`external_channel_routing`): por qual instância
 * da Evolution cada sistema da casa manda mensagem para pessoa e para grupo.
 *
 * A edge `external-send-message` resolve a instância nesta ordem
 * (`supabase/functions/external-send-message/index.ts:307-327`): instância da própria
 * linha do destinatário, rota explícita desta tabela, instância padrão do ambiente.
 * Sem nenhuma das três ela **falha fechada** — e a tabela nunca teve tela: medido em
 * produção em 21/12/2026, `external_channel_routing` tem 0 linhas, ou seja, hoje todo
 * sistema externo depende do fallback do ambiente. Trocar a instância de um projeto
 * era operação de banco.
 *
 * A policy de admin dá SELECT, INSERT e UPDATE (nunca DELETE), então a tela cria,
 * edita e **desliga** uma rota, sem apagar: `enabled = false` é o desligamento, e a
 * edge já só considera `enabled = true`.
 */

/** Público da rota, exatamente como a constraint `external_channel_routing_audience_check` aceita. */
export type PublicoDeRota = 'collaborator' | 'group';

/** Rótulo em pt-BR de cada público — a tela nunca mostra o valor cru do banco. */
export const ROTULO_DO_PUBLICO: Record<PublicoDeRota, string> = {
  collaborator: 'Pessoa',
  group: 'Grupo',
};

export const ROTAS_QUERY_KEY = ['admin', 'external-channel-routing'] as const;

/** Teto de linhas. `UNIQUE (project, audience)` limita a dois por projeto; serve de freio. */
export const LIMITE_DE_ROTAS = 200;

/** Uma rota cadastrada. */
export interface RotaDeCanal {
  id: string;
  projeto: string;
  publico: PublicoDeRota;
  /** Nome da instância na Evolution (`whatsapp_connections.instance_id`). */
  instancia: string;
  ativo: boolean;
  atualizadoEm: string | null;
}

/** Projeto que pode receber rota (a FK exige `external_projects.slug`). */
export interface ProjetoDeRota {
  slug: string;
  nome: string;
  ativo: boolean;
}

/** O que o formulário envia. */
export interface EntradaDeRota {
  projeto: string;
  publico: PublicoDeRota;
  instancia: string;
}

export interface RoteamentoExterno {
  rotas: RotaDeCanal[];
  projetos: ProjetoDeRota[];
}

function publicoValido(valor: unknown): valor is PublicoDeRota {
  return valor === 'collaborator' || valor === 'group';
}

/** Converte as linhas do banco, descartando o que não serve para a tela. */
export function montarRoteamento(rotas: unknown, projetos: unknown): RoteamentoExterno {
  const linhasDeRota = Array.isArray(rotas) ? rotas : [];
  const linhasDeProjeto = Array.isArray(projetos) ? projetos : [];

  return {
    rotas: linhasDeRota.flatMap((linha): RotaDeCanal[] => {
      if (typeof linha !== 'object' || linha === null) return [];
      const registro = linha as Record<string, unknown>;
      const id = registro.id;
      const projeto = registro.project;
      const instancia = registro.instance_id;
      if (typeof id !== 'string' || typeof projeto !== 'string' || typeof instancia !== 'string') return [];
      if (!publicoValido(registro.audience)) return [];
      return [{
        id,
        projeto,
        publico: registro.audience,
        instancia,
        ativo: registro.enabled === true,
        atualizadoEm: typeof registro.updated_at === 'string' ? registro.updated_at : null,
      }];
    }),
    projetos: linhasDeProjeto.flatMap((linha): ProjetoDeRota[] => {
      if (typeof linha !== 'object' || linha === null) return [];
      const registro = linha as Record<string, unknown>;
      if (typeof registro.slug !== 'string') return [];
      return [{
        slug: registro.slug,
        nome: typeof registro.nome === 'string' ? registro.nome : registro.slug,
        ativo: registro.ativo === true,
      }];
    }),
  };
}

async function buscarRoteamento(): Promise<RoteamentoExterno> {
  const [rotas, projetos] = await Promise.all([
    supabase
      .from('external_channel_routing')
      .select('id, project, audience, instance_id, enabled, updated_at')
      .order('project', { ascending: true })
      .limit(LIMITE_DE_ROTAS),
    supabase
      .from('external_projects')
      .select('slug, nome, ativo')
      .order('nome', { ascending: true })
      .limit(LIMITE_DE_ROTAS),
  ]);

  // Sem a lista de projetos o formulário ofereceria um select vazio e o operador
  // concluiria que não há projeto cadastrado; recusa de leitura derruba a tela inteira.
  const recusa = [rotas, projetos].find((resposta) => resposta.error !== null);
  if (recusa?.error) throw new Error(describeAccessError(recusa.error));

  return montarRoteamento(rotas.data, projetos.data);
}

export function useExternalChannelRouting() {
  const clienteDeConsultas = useQueryClient();

  const query = useQuery({
    queryKey: ROTAS_QUERY_KEY,
    queryFn: buscarRoteamento,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const invalidar = () => clienteDeConsultas.invalidateQueries({ queryKey: ROTAS_QUERY_KEY });

  /**
   * Cria ou troca a rota do par (projeto, público). `UNIQUE (project, audience)` torna o
   * upsert a operação natural: salvar de novo o mesmo par é edição, não uma segunda rota.
   * Salvar sempre religa a rota — quem salva quer que ela valha.
   */
  const salvar = useMutation({
    mutationFn: async (entrada: EntradaDeRota) => {
      const instancia = entrada.instancia.trim();
      if (!entrada.projeto) throw new Error('Escolha o sistema.');
      if (!instancia) throw new Error('Escolha a conexão que vai enviar.');
      const { error } = await supabase
        .from('external_channel_routing')
        .upsert(
          { project: entrada.projeto, audience: entrada.publico, instance_id: instancia, enabled: true, updated_at: new Date().toISOString() },
          { onConflict: 'project,audience' },
        );
      if (error) throw new Error(describeAccessError(error));
    },
    onSuccess: invalidar,
  });

  /** Liga/desliga uma rota existente. Desligada, a edge volta ao padrão do ambiente. */
  const alternar = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase
        .from('external_channel_routing')
        .update({ enabled: ativo, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw new Error(describeAccessError(error));
    },
    onSuccess: invalidar,
  });

  return {
    rotas: query.data?.rotas ?? [],
    projetos: query.data?.projetos ?? [],
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
    salvarRota: salvar.mutateAsync,
    salvando: salvar.isPending,
    alternarRota: alternar.mutateAsync,
    alternando: alternar.isPending,
  };
}
