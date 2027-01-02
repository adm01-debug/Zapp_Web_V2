/**
 * LGPD-2 — portabilidade e exclusão a pedido do titular.
 *
 * As RPCs nascem na migration `20261212180000_lgpd2_portabilidade_e_exclusao_a_pedido.sql`,
 * que ainda não foi aplicada em produção — por isso `src/integrations/supabase/types.ts`
 * (gerado) não conhece nem a tabela nem as funções. O cast fica confinado neste arquivo,
 * com tipo explícito na saída: quando o `types-sync` rodar, basta apagar o cast.
 */
import { supabase } from '@/integrations/supabase/client';

type RpcResult = { data: unknown; error: { message: string } | null };

const rpc = supabase.rpc as unknown as (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<RpcResult>;

export type DataSubjectRequestKind = 'export' | 'erasure';
export type DataSubjectRequestStatus = 'pending' | 'completed' | 'rejected';

export interface DataSubjectRequest {
  id: string;
  contact_id: string;
  kind: DataSubjectRequestKind;
  status: DataSubjectRequestStatus;
  reason: string | null;
  requested_at: string;
  due_at: string;
  decided_at: string | null;
  decision_notes: string | null;
}

export interface ExportResult {
  generated_at?: string;
  legal_basis?: string;
  contact?: Record<string, unknown>;
  contact_notes?: unknown[];
  messages?: unknown[];
  messages_limited_to?: number;
}

export interface DecisionResult {
  request_id: string;
  status: DataSubjectRequestStatus;
  messages_anonymized: number;
  notes_deleted: number;
}

function toMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}

/** Portabilidade (art. 18, II): devolve o JSON dos dados pessoais do contato. */
export async function exportContactData(contactId: string): Promise<ExportResult> {
  const { data, error } = await rpc('export_contact_data', { p_contact_id: contactId });
  if (error) throw new Error(toMessage(error, 'Não foi possível exportar os dados do contato.'));
  return (data ?? {}) as ExportResult;
}

/** Registra o pedido de exclusão (art. 18, VI). Não apaga nada — o gestor decide. */
export async function requestContactErasure(contactId: string, reason?: string): Promise<string> {
  const { data, error } = await rpc('request_contact_erasure', {
    p_contact_id: contactId,
    p_reason: reason ?? null,
  });
  if (error) throw new Error(toMessage(error, 'Não foi possível registrar o pedido de exclusão.'));
  return String(data);
}

/** Decisão do gestor: 'completed' anonimiza; 'rejected' só encerra o pedido. */
export async function decideDataSubjectRequest(
  requestId: string,
  decision: Extract<DataSubjectRequestStatus, 'completed' | 'rejected'>,
  notes?: string,
): Promise<DecisionResult> {
  const { data, error } = await rpc('process_contact_data_subject_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_decision_notes: notes ?? null,
  });
  if (error) throw new Error(toMessage(error, 'Não foi possível registrar a decisão.'));
  return (data ?? {}) as DecisionResult;
}

export async function listDataSubjectRequests(contactId: string): Promise<DataSubjectRequest[]> {
  const { data, error } = await supabase
    .from('contact_data_subject_requests' as never)
    .select('id, contact_id, kind, status, reason, requested_at, due_at, decided_at, decision_notes')
    .eq('contact_id', contactId)
    .order('requested_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(toMessage(error, 'Não foi possível ler os pedidos do titular.'));
  return (data ?? []) as unknown as DataSubjectRequest[];
}

/** Baixa o JSON exportado como arquivo, sem passar por servidor nenhum. */
export function downloadExportFile(contactId: string, payload: ExportResult): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `lgpd-portabilidade-${contactId}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
