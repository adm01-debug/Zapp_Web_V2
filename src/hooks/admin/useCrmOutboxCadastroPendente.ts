import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Fila de TRIAGEM de cadastro do CRM: interações que não saem porque o telefone ainda não
 * existe como contato no CRM.
 *
 * A view `v_crm_outbox_cadastro_pendente` nasceu na migration 20261218090000 com
 * `GRANT SELECT ... TO authenticated` — ou seja, foi feita para gente olhar — e NENHUMA tela
 * a chamava. Medido em produção em 20/12/2026, logo depois de a migration ser aplicada: 588
 * interações retidas, nenhuma visível em lugar nenhum do sistema.
 *
 * Quem resolve não é o sistema: é a pessoa que cadastra o contato no CRM. Por isso a tela
 * mostra o telefone (o dado que ela precisa procurar lá) e há quanto tempo cada item espera.
 * Nada aqui reprocessa: devolver à fila é `requeue_crm_sync_outbox`, que é `service_role` e
 * roda sozinha quando o cadastro nasce.
 *
 * A view é `security_invoker = true`: quem lê passa pela policy "Admins inspect CRM sync
 * outbox" da tabela `crm_sync_outbox`. Agente comum vê zero linhas — e zero linha de recusa
 * não pode virar "fila vazia", por isso a recusa sobe como erro.
 */

/** Uma interação retida esperando cadastro no CRM. */
export interface CrmCadastroPendente {
  id: string;
  /** `pending` (vai ser tentada de novo) ou `failed` (em triagem humana). */
  status: string;
  /** Telefone normalizado só com dígitos — é por ele que se procura o contato no CRM. */
  telefone: string | null;
  /** Quantas esperas de cadastro já aconteceram (6h → 12h → … → 168h). */
  esperas: number;
  /** Tentativas de envio consumidas. */
  tentativas: number;
  /** `CRM_CONTACT_NOT_FOUND` ou `CRM_CONTACT_PENDING`. */
  motivo: string | null;
  /** Quando a fila volta a tentar (ISO). */
  proximaTentativaEm: string | null;
  /** Quando a interação entrou na fila (ISO). */
  criadoEm: string | null;
}

/** Linha crua da view; números podem chegar como texto pelo PostgREST. */
interface CrmCadastroPendenteRaw {
  id?: unknown;
  status?: unknown;
  normalized_phone?: unknown;
  cadastro_waits?: unknown;
  attempt_count?: unknown;
  last_error_code?: unknown;
  available_at?: unknown;
  created_at?: unknown;
}

/**
 * `v_crm_outbox_cadastro_pendente` ainda não está em `types.ts` (o arquivo é gerado contra o
 * banco e a view é de 20/12/2026). Mesmo recurso que `useContactCrmAttributes` usa para RPC
 * nova: tipo nomeado no lugar do tipo gerado, só na borda.
 */
type LeitorDaView = (relacao: string) => {
  select: (colunas: string) => {
    order: (coluna: string, opcoes: { ascending: boolean }) => {
      limit: (n: number) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
  };
};

/** Número finito e não negativo; qualquer outra coisa vira 0. */
function contagem(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Texto não vazio ou `null`. */
function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

export function mapCrmCadastroPendente(raw: unknown): CrmCadastroPendente | null {
  const r = (raw ?? {}) as CrmCadastroPendenteRaw;
  const id = texto(r.id);
  // Sem id a linha não serve nem de chave de lista: descarta em vez de inventar.
  if (!id) return null;
  return {
    id,
    status: texto(r.status) ?? 'pending',
    telefone: texto(r.normalized_phone),
    esperas: contagem(r.cadastro_waits),
    tentativas: contagem(r.attempt_count),
    motivo: texto(r.last_error_code),
    proximaTentativaEm: texto(r.available_at),
    criadoEm: texto(r.created_at),
  };
}

export function mapCrmCadastroPendenteLista(raw: unknown): CrmCadastroPendente[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(mapCrmCadastroPendente)
    .filter((item): item is CrmCadastroPendente => item !== null);
}

/**
 * Telefone normalizado (só dígitos, com DDI) em formato legível. Não inventa dígito: o que
 * não casar com 12–13 dígitos brasileiros sai como veio.
 */
export function formatarTelefone(telefone: string | null): string {
  if (!telefone) return 'sem telefone';
  const d = telefone.replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('55')) {
    return `+55 (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  }
  if (d.length === 12 && d.startsWith('55')) {
    return `+55 (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`;
  }
  return telefone;
}

/** Teto de linhas trazidas: a fila pode ter centenas e a tela é de triagem, não de relatório. */
export const LIMITE_TRIAGEM = 200;

async function fetchCadastroPendente(): Promise<CrmCadastroPendente[]> {
  const ler = supabase.from.bind(supabase) as unknown as LeitorDaView;
  const { data, error } = await ler('v_crm_outbox_cadastro_pendente')
    .select('id, status, normalized_phone, cadastro_waits, attempt_count, last_error_code, available_at, created_at')
    .order('cadastro_waits', { ascending: false })
    .limit(LIMITE_TRIAGEM);
  // Recusa de RLS não pode virar "nada esperando": sobe como erro com o texto único de acesso.
  if (error) throw new Error(describeAccessError(error));
  return mapCrmCadastroPendenteLista(data);
}

export function useCrmOutboxCadastroPendente() {
  const query = useQuery({
    queryKey: ['crm-outbox-cadastro-pendente'],
    queryFn: fetchCadastroPendente,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });

  return {
    itens: query.data ?? [],
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
  };
}
