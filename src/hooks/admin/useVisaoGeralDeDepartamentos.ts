/**
 * Visão geral dos departamentos — `public.departments_overview()`.
 *
 * A RPC existia no banco oficial e NENHUMA tela a chamava. O app só mostra um
 * departamento por vez (o `DepartmentManagementDialog`, aberto a partir de um
 * departamento já escolhido) e em nenhum lugar respondia "quantas pessoas, quantas
 * filas e quantas conversas cada departamento tem" — nem "este departamento está
 * ativo e não tem ninguém dentro". A RPC já conta isso no banco, com `count(*)` em
 * `profiles`, `queue_members` (filas distintas, só membros ativos) e
 * `team_conversations`.
 *
 * Visibilidade: quem barra é a própria RPC — `is_admin(auth.uid())`, senão 42501.
 * O hook não acrescenta nem contorna recorte de papel.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

export interface DepartamentoVisaoGeral {
  department_id: string;
  name: string | null;
  is_active: boolean | null;
  /** Pessoas com `profiles.department_id` neste departamento. */
  member_count: number;
  /** Filas distintas em que essas pessoas são membros ativos. */
  queue_count: number;
  /** Conversas de equipe do departamento. */
  conversation_count: number;
}

export interface ResumoDeDepartamentos {
  total: number;
  ativos: number;
  inativos: number;
  /** Ativos sem ninguém dentro: ninguém recebe o que cair ali. */
  ativosSemMembro: number;
  /** Ativos com gente, mas sem nenhuma fila: a equipe não entra em distribuição. */
  ativosSemFila: number;
  membros: number;
  conversas: number;
}

export const CHAVE_VISAO_GERAL_DE_DEPARTAMENTOS = ['admin-departments-overview'] as const;

/**
 * `count(*)` do Postgres é `bigint`: dependendo do driver chega como número ou como
 * texto. A tela soma esses valores, então o que não for número finito vira 0 em vez
 * de propagar `NaN` para os indicadores.
 */
function inteiro(valor: unknown): number {
  if (typeof valor === 'number' && Number.isFinite(valor)) return Math.trunc(valor);
  if (typeof valor === 'string' && valor.trim() !== '') {
    const n = Number(valor);
    if (Number.isFinite(n)) return Math.trunc(n);
  }
  return 0;
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

/** Linhas da RPC → formato da tela. Linha sem `department_id` é descartada. */
export function mapDepartamentos(raw: unknown): DepartamentoVisaoGeral[] {
  if (!Array.isArray(raw)) return [];
  const linhas: DepartamentoVisaoGeral[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = texto(r.department_id);
    if (!id) continue;
    linhas.push({
      department_id: id,
      name: texto(r.name),
      is_active: typeof r.is_active === 'boolean' ? r.is_active : null,
      member_count: inteiro(r.member_count),
      queue_count: inteiro(r.queue_count),
      conversation_count: inteiro(r.conversation_count),
    });
  }
  return linhas;
}

/** `true` quando a linha pede ação do administrador. */
export function departamentoPrecisaDeAtencao(dep: DepartamentoVisaoGeral): boolean {
  if (dep.is_active !== true) return false;
  return dep.member_count === 0 || dep.queue_count === 0;
}

export function resumirDepartamentos(deps: DepartamentoVisaoGeral[]): ResumoDeDepartamentos {
  const ativos = deps.filter((d) => d.is_active === true);
  return {
    total: deps.length,
    ativos: ativos.length,
    inativos: deps.length - ativos.length,
    ativosSemMembro: ativos.filter((d) => d.member_count === 0).length,
    ativosSemFila: ativos.filter((d) => d.member_count > 0 && d.queue_count === 0).length,
    membros: deps.reduce((soma, d) => soma + d.member_count, 0),
    conversas: deps.reduce((soma, d) => soma + d.conversation_count, 0),
  };
}

export function useVisaoGeralDeDepartamentos(habilitado: boolean) {
  const consulta = useQuery({
    queryKey: CHAVE_VISAO_GERAL_DE_DEPARTAMENTOS,
    queryFn: async (): Promise<DepartamentoVisaoGeral[]> => {
      const { data, error } = await supabase.rpc('departments_overview');
      if (error) throw error;
      return mapDepartamentos(data);
    },
    enabled: habilitado,
    staleTime: 60_000,
  });

  const departamentos = consulta.data ?? [];

  return {
    departamentos,
    resumo: resumirDepartamentos(departamentos),
    carregando: consulta.isLoading,
    erro: consulta.error ? describeAccessError(consulta.error) : null,
    recarregar: async () => {
      if (!habilitado) return;
      await consulta.refetch();
    },
  };
}
