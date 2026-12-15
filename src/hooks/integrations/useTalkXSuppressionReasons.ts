import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fromTable } from '@/lib/supabaseHelpers';

/**
 * X070 — catálogo de motivos de supressão (`talkx_suppression_reasons`).
 *
 * O banco já tem a tabela, o seed dos 6 motivos do sistema, a guarda (motivo do
 * sistema não muda rótulo nem é desativado) e a RLS: todo `authenticated` lê,
 * só admin/supervisor cria e edita. `talkx_blacklist.reason_code` aponta para
 * `code` por FK, e o gatilho recusa gravar um motivo desativado.
 */
export type SuppressionReasonTone = 'informativo' | 'alerta' | 'crítico';

export interface SuppressionReason {
  code: string;
  label: string;
  tone: SuppressionReasonTone;
  active: boolean;
  is_system: boolean;
  sort_order: number;
}

export const SUPPRESSION_REASONS_QUERY_KEY = ['talkx-suppression-reasons'] as const;

/**
 * Motivos do sistema com os rótulos que a tela sempre usou. Valem enquanto o
 * catálogo não chega (carregando, erro ou resposta vazia): o seletor do
 * "Adicionar" continua funcionando e o `reason_code` gravado existe no banco.
 */
export const SYSTEM_REASONS_FALLBACK: SuppressionReason[] = [
  { code: 'opt_out', label: 'Opt-out solicitado', tone: 'informativo', active: true, is_system: true, sort_order: 10 },
  { code: 'invalid_number', label: 'Número inválido / bounce', tone: 'alerta', active: true, is_system: true, sort_order: 20 },
  { code: 'manual', label: 'Bloqueio manual', tone: 'alerta', active: true, is_system: true, sort_order: 30 },
  { code: 'lgpd', label: 'LGPD / revogação de consentimento', tone: 'crítico', active: true, is_system: true, sort_order: 40 },
  { code: 'no_commercial_permission', label: 'Sem permissão comercial', tone: 'alerta', active: true, is_system: true, sort_order: 50 },
  { code: 'bounce', label: 'Bounce do provedor', tone: 'alerta', active: true, is_system: true, sort_order: 60 },
];

const TONES: readonly SuppressionReasonTone[] = ['informativo', 'alerta', 'crítico'];

function parseReason(row: unknown): SuppressionReason | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  if (typeof r.code !== 'string' || !r.code || typeof r.label !== 'string' || !r.label.trim()) return null;
  return {
    code: r.code,
    label: r.label,
    tone: TONES.includes(r.tone as SuppressionReasonTone) ? (r.tone as SuppressionReasonTone) : 'informativo',
    active: r.active !== false,
    is_system: r.is_system === true,
    sort_order: typeof r.sort_order === 'number' ? r.sort_order : 100,
  };
}

/**
 * Código do motivo a partir do rótulo, no formato que a CHECK do banco aceita
 * (`^[a-z_]+$`): sem acento, minúsculo, o resto vira `_`. Vazio = rótulo sem
 * nenhuma letra (o cliente recusa antes de enviar).
 */
export function reasonCodeFromLabel(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Erro do banco → frase para o toast. */
export function suppressionReasonErrorMessage(e: unknown): string {
  const err = (e ?? {}) as { code?: string; message?: string; details?: string };
  const text = `${err.message ?? ''} ${err.details ?? ''}`;
  if (err.code === '23505') {
    return text.includes('label_lower_key') ? 'Já existe um motivo com esse nome.' : 'Código já usado por outro motivo; mude o nome.';
  }
  if (err.code === '42501') {
    return /sistema/i.test(text) ? 'Motivo do sistema não pode ser alterado.' : 'Sem permissão para alterar os motivos.';
  }
  if (err.code === '23514') return 'Nome inválido para o motivo.';
  return err.message ? `Erro: ${err.message}` : 'Não foi possível salvar o motivo.';
}

export function useTalkXSuppressionReasons() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: SUPPRESSION_REASONS_QUERY_KEY,
    queryFn: async (): Promise<SuppressionReason[]> => {
      const { data, error } = await fromTable('talkx_suppression_reasons')
        .select('code,label,tone,active,is_system,sort_order')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return (Array.isArray(data) ? data : []).map(parseReason).filter((r): r is SuppressionReason => r !== null);
    },
    staleTime: 5 * 60 * 1000,
  });

  const loaded = query.data ?? [];
  const isFallback = loaded.length === 0;
  const reasons = isFallback ? SYSTEM_REASONS_FALLBACK : loaded;

  const invalidate = () => qc.invalidateQueries({ queryKey: SUPPRESSION_REASONS_QUERY_KEY });

  const create = useMutation({
    mutationFn: async (input: { label: string; tone: SuppressionReasonTone }) => {
      const label = input.label.trim();
      const code = reasonCodeFromLabel(label);
      if (!label || !code) throw new Error('Use ao menos uma letra no nome do motivo.');
      const sortOrder = Math.max(0, ...reasons.map((r) => r.sort_order)) + 10;
      // `created_by` não vai: a guarda do banco grava quem está logado.
      const { error } = await fromTable('talkx_suppression_reasons').insert({
        code, label, tone: input.tone, sort_order: sortOrder,
      });
      if (error) throw error;
      return code;
    },
    onSettled: () => { void invalidate(); },
  });

  const update = useMutation({
    mutationFn: async (input: { code: string; patch: Partial<Pick<SuppressionReason, 'label' | 'tone' | 'active' | 'sort_order'>> }) => {
      const patch = input.patch.label !== undefined ? { ...input.patch, label: input.patch.label.trim() } : input.patch;
      if (patch.label !== undefined && !patch.label) throw new Error('O nome do motivo não pode ficar vazio.');
      const { data, error } = await fromTable('talkx_suppression_reasons')
        .update(patch)
        .eq('code', input.code)
        .select('code');
      if (error) throw error;
      // A RLS filtra o UPDATE em silêncio: 0 linhas = sem permissão.
      if (!Array.isArray(data) || data.length === 0) {
        throw Object.assign(new Error('Sem permissão para alterar os motivos.'), { code: '42501' });
      }
    },
    onSettled: () => { void invalidate(); },
  });

  return {
    reasons,
    activeReasons: reasons.filter((r) => r.active),
    isLoading: query.isLoading,
    isError: query.isError,
    isFallback,
    refetch: query.refetch,
    create,
    update,
  };
}
