import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Saúde da fila de sincronização com o CRM, medida pelo banco.
 *
 * A RPC `get_crm_sync_health` existe no banco oficial e NENHUMA tela a chamava: a fila
 * `crm_sync_outbox` só era visível por consulta manual. Reconhecimento de 06/12/2026 em
 * produção (somente leitura): 474 pendentes, 6 falhas, 1 em carta morta, 0 concluídos nas
 * últimas 24h e o item pronto mais antigo esperando 6.101.544s (~70 dias) — ou seja, a
 * fila está parada e ninguém no sistema tinha como perceber.
 *
 * A função é `SECURITY DEFINER` e recusa quem não é admin/supervisor (`42501`), por isso a
 * recusa tem de aparecer como recusa: zero pendente é um dado, não um erro escondido.
 */
export interface CrmSyncHealth {
  /** Esperando a vez na fila. */
  pending: number;
  /** Em processamento neste instante. */
  processing: number;
  /** Falharam e serão retentadas. */
  failed: number;
  /** Desistiram depois das retentativas (carta morta). */
  deadLetter: number;
  /** Concluídas nas últimas 24h. */
  succeeded24h: number;
  /** Concluídas sem vínculo gravado em `crm_contact_links` — sucesso só na aparência. */
  succeededWithoutLink: number;
  /** Segundos de espera do item pronto mais antigo (`0` quando não há nenhum pronto). */
  oldestReadyAgeSeconds: number;
  /** Instante ISO em que o banco mediu. */
  generatedAt: string | null;
}

/** Linha crua da RPC: `jsonb` com contagens que podem chegar como número ou texto. */
interface CrmSyncHealthRaw {
  pending?: unknown;
  processing?: unknown;
  failed?: unknown;
  dead_letter?: unknown;
  succeeded_24h?: unknown;
  succeeded_without_link?: unknown;
  oldest_ready_age_seconds?: unknown;
  generated_at?: unknown;
}

/** Contagem finita e não negativa; o que não é número vira 0 (a RPC sempre conta). */
function contagem(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function mapCrmSyncHealth(raw: unknown): CrmSyncHealth {
  const r = (raw ?? {}) as CrmSyncHealthRaw;
  return {
    pending: contagem(r.pending),
    processing: contagem(r.processing),
    failed: contagem(r.failed),
    deadLetter: contagem(r.dead_letter),
    succeeded24h: contagem(r.succeeded_24h),
    succeededWithoutLink: contagem(r.succeeded_without_link),
    oldestReadyAgeSeconds: contagem(r.oldest_ready_age_seconds),
    generatedAt: typeof r.generated_at === 'string' ? r.generated_at : null,
  };
}

/** `true` quando a fila exige ação: item travado, falha, carta morta ou sucesso sem vínculo. */
export function crmSyncPrecisaDeAtencao(saude: CrmSyncHealth): boolean {
  return (
    saude.failed > 0 ||
    saude.deadLetter > 0 ||
    saude.succeededWithoutLink > 0 ||
    saude.oldestReadyAgeSeconds >= 3600
  );
}

async function fetchCrmSyncHealth(): Promise<CrmSyncHealth> {
  const { data, error } = await supabase.rpc('get_crm_sync_health');
  // A recusa não pode virar "fila vazia": vira erro com o texto único de acesso negado.
  if (error) throw new Error(describeAccessError(error));
  return mapCrmSyncHealth(data);
}

export function useCrmSyncHealth() {
  const query = useQuery({
    queryKey: ['crm-sync-health'],
    queryFn: fetchCrmSyncHealth,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  return {
    saude: query.data ?? null,
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
  };
}
