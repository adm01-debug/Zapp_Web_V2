import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * IA-058 — incidentes de consumo anômalo e capacidades pausadas.
 *
 * Até aqui o mecanismo existia e o operador não via nada: o alerta nascia no
 * banco, o bloqueio recusava a chamada e a fatura era o único lugar onde o
 * problema aparecia. Esta leitura é o caminho de admin/supervisor (a RLS das
 * três tabelas já os autoriza; o resto do app não lê).
 */
export interface IncidenteIA {
  id: string;
  escopo: 'usuario' | 'departamento' | 'capacidade';
  alvo_id: string;
  sinal: 'gasto' | 'erros' | 'concorrencia';
  janela: string;
  modality: string | null;
  purpose: string | null;
  status: 'aberto' | 'reconhecido' | 'resolvido';
  severidade: 'aviso' | 'critico';
  valor: number;
  limiar: number;
  samples: number;
  ocorrencias: number;
  ultima_deteccao: string;
  reconhecido_em: string | null;
  resolvido_em: string | null;
}

export interface CapacidadeBloqueada {
  modality: string;
  purpose: string;
  status: 'bloqueada' | 'liberada';
  bloqueado_em: string;
  liberado_em: string | null;
  motivo: string | null;
  incident_id: string | null;
}

// O tipo gerado ainda não conhece as tabelas desta migration (types.ts é
// regenerado do banco): o cast some quando a regeneração rodar.
type Resultado = Promise<{ data: unknown; error: unknown }>;
const rpc = (supabase as unknown as { rpc: (
  fn: string,
  args?: Record<string, unknown>,
) => Resultado }).rpc.bind(supabase);
const tabela = supabase.from.bind(supabase) as unknown as (nome: string) => {
  select: (colunas: string) => { order: (col: string, opts: { ascending: boolean }) => { limit: (n: number) => Resultado } };
};

/** Rótulo da capacidade afetada: `(modality, purpose)` é o que o bloqueio pausa. */
export function rotuloCapacidade(i: Pick<IncidenteIA, 'modality' | 'purpose' | 'alvo_id'>): string {
  if (i.modality && i.purpose) return `${i.modality}/${i.purpose}`;
  return i.alvo_id;
}

export function textoDoSinal(i: Pick<IncidenteIA, 'sinal' | 'valor' | 'limiar'>): string {
  if (i.sinal === 'erros') {
    return `${(Number(i.valor) * 100).toFixed(1)}% de erro (limiar ${(Number(i.limiar) * 100).toFixed(0)}%)`;
  }
  if (i.sinal === 'gasto') {
    return `${Math.round(Number(i.valor)).toLocaleString('pt-BR')} tokens (limiar ${Math.round(Number(i.limiar)).toLocaleString('pt-BR')})`;
  }
  return `${i.valor} (limiar ${i.limiar})`;
}

export function useAIAnomalias() {
  const incidentes = useQuery({
    queryKey: ['ai-anomalias', 'incidentes'],
    queryFn: async () => {
      const { data, error } = await tabela('ai_usage_incidents')
        .select('id,escopo,alvo_id,sinal,janela,modality,purpose,status,severidade,valor,limiar,samples,ocorrencias,ultima_deteccao,reconhecido_em,resolvido_em')
        .order('ultima_deteccao', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as IncidenteIA[];
    },
    refetchInterval: 60_000,
  });

  const capacidades = useQuery({
    queryKey: ['ai-anomalias', 'capabilities'],
    queryFn: async () => {
      const { data, error } = await tabela('ai_capability_blocks')
        .select('modality,purpose,status,bloqueado_em,liberado_em,motivo,incident_id')
        .order('bloqueado_em', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as CapacidadeBloqueada[];
    },
    refetchInterval: 60_000,
  });

  return {
    incidentes: incidentes.data ?? [],
    capacidades: capacidades.data ?? [],
    isLoading: incidentes.isLoading || capacidades.isLoading,
    isError: incidentes.isError || capacidades.isError,
    error: incidentes.error ?? capacidades.error,
    refetch: () => {
      void incidentes.refetch();
      void capacidades.refetch();
    },
  };
}

export function useAIAnomaliaAcoes() {
  const qc = useQueryClient();
  const invalidar = () => qc.invalidateQueries({ queryKey: ['ai-anomalias'] });

  const reconhecer = useMutation({
    mutationFn: async (incidentId: string) => {
      const { error } = await rpc('ai_usage_incident_ack', { p_incident_id: incidentId });
      if (error) throw error;
    },
    onSuccess: invalidar,
  });

  const resolver = useMutation({
    mutationFn: async (incidentId: string) => {
      const { error } = await rpc('ai_usage_incident_resolve', { p_incident_id: incidentId });
      if (error) throw error;
    },
    onSuccess: invalidar,
  });

  // Retomada MANUAL: o motivo é obrigatório no servidor e fica gravado quem liberou.
  const liberar = useMutation({
    mutationFn: async (c: { modality: string; purpose: string; motivo: string }) => {
      const { error } = await rpc('ai_capability_unblock', {
        p_modality: c.modality,
        p_purpose: c.purpose,
        p_motivo: c.motivo,
      });
      if (error) throw error;
    },
    onSuccess: invalidar,
  });

  return { reconhecer, resolver, liberar, invalidar };
}
