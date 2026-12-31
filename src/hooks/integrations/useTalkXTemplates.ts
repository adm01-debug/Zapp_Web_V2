import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fromTable } from '@/lib/supabaseHelpers';
import { supabase } from '@/integrations/supabase/client';
import { SUPABASE_URL } from '@/config/supabase';
import type { Database, Json } from '@/integrations/supabase/types';
import { useAuth } from '@/hooks/auth/useAuth';
import { edgeErrorText } from '@/lib/invokeEdge';
import { toast } from 'sonner';
import { fetchConversionRanking, type TalkXTemplateConversionState } from './useTalkXTemplatesConversion';

export interface TalkXTemplate {
  id: string;
  name: string;
  description: string | null;
  category: string;
  content: string;
  media_url: string | null;
  media_type: string | null;
  tags: string[];
  status: 'draft' | 'review' | 'approved';
  use_count: number;
  created_by: string | null;
  custom_variables: string[];
  created_at: string;
  updated_at: string;
  /**
   * V26 — versão (talkx_template_versions.id) correspondente ao conteúdo VIVO
   * do template. Ponteiro mantido por update_talkx_template_with_snapshot; a
   * listagem já traz a coluna via `select('*')`. Nulo quando o template ainda
   * não tem versão corrente (ex.: criado antes do backfill e nunca editado).
   */
  current_version_id?: string | null;
  /** X096: botoes/enquete anexados ao template (coluna `interactive` do banco). */
  interactive?: unknown;
  /** Arquivamento (N-127): sai da lista ativa sem apagar histórico/variantes. */
  archived_at?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  rejection_reason?: string | null;
  creator?: { name: string | null } | null;
}

export type TemplateInput = Pick<TalkXTemplate, 'name' | 'content'> & Partial<Pick<TalkXTemplate, 'description' | 'category' | 'media_url' | 'media_type' | 'tags' | 'status' | 'custom_variables'>> & {
  /** X096: NULL = mensagem simples; forma igual a `TalkxInteractive`. */
  interactive?: TalkXTemplate['interactive'];
};
type TemplateUpdateInput = TemplateInput & { id: string; expectedUpdatedAt: string; note?: string | null };
type GeneratedSnapshotArgs = Database['public']['Functions']['update_talkx_template_with_snapshot']['Args'];
type SnapshotArgs = Omit<GeneratedSnapshotArgs, 'p_description' | 'p_media_url' | 'p_media_type'> & {
  p_description: string | null;
  p_media_url: string | null;
  p_media_type: string | null;
};
type SaveTemplateArgs = Database['public']['Functions']['save_talkx_template']['Args'];

/** Texto do erro sem assumir a forma (Error, PostgrestError ou desconhecido). */
/**
 * RPC do Talk X que responde `{ ok, error? }` em jsonb (N-127): o erro de negócio
 * vem DENTRO do jsonb, não como `error` do PostgREST. Sem desembrulhar, a tela
 * diria "duplicado" mesmo quando o banco recusou.
 */
function unwrapTalkXRpc(data: unknown): Record<string, unknown> {
  const payload = (data ?? {}) as Record<string, unknown>;
  if (payload.ok !== true) {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'talkx_rpc_failed');
  }
  return payload;
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return '';
}

function templateUpdateErrorMessage(error: unknown): string {
  const message = errorText(error);
  if (message.includes('talkx_template_stale_version')) {
    return 'Este template foi alterado por outra pessoa. Recarregue a lista antes de salvar novamente.';
  }
  if (message.includes('talkx_template_not_authorized')) {
    return 'Você não tem permissão para alterar este template.';
  }
  if (message.includes('invalid_talkx_template')) {
    return 'O template contém dados inválidos. Revise os campos e tente novamente.';
  }
  return 'Não foi possível atualizar o template. Tente novamente.';
}

function templateDeleteErrorMessage(error: unknown): string {
  const message = errorText(error);
  // N-127: o trigger BEFORE DELETE e a RPC recusam apagar template vinculado a
  // campanha — sem traduzir, o usuario veria so o codigo cru do banco.
  if (message.includes('talkx_template_in_use')) {
    return 'Este template está em uso por uma campanha. Desvincule ou exclua a campanha antes de apagar o template.';
  }
  return `Erro ao excluir: ${message}`;
}

export type TemplateVariant = {
  id: string; template_id: string; label: 'A' | 'B' | 'C';
  content: string; media_url: string | null; media_type: string | null;
  weight: number; created_at: string;
};

/**
 * X085: payload do lote transacional (`save_talkx_template_variants`). `id` presente
 * = variante existente (UPDATE por id, id preservado); ausente = variante nova.
 */
export type TemplateVariantInput = Pick<
  TemplateVariant, 'label' | 'content' | 'media_url' | 'media_type' | 'weight'
> & { id?: string };

/**
 * X085: a RPC responde `{ ok, error }` em jsonb; sem traduzir, a tela mostraria o
 * codigo cru do banco para quem esta no editor de template.
 */
function variantSaveErrorMessage(message: string): string {
  if (message.includes('talkx_variant_in_use')) {
    return 'Uma variante que já recebeu envios não pode ser removida.';
  }
  if (message.includes('weights_must_sum_to_100')) {
    return 'Os pesos das variantes precisam somar 100%.';
  }
  if (message.includes('variant_content_required')) {
    return 'Todas as variantes precisam ter texto.';
  }
  if (message.includes('exactly_one_variant_must_have_content')) {
    return 'Uma variante do conjunto precisa ter conteúdo.';
  }
  if (message.includes('invalid_variant_count')) {
    return 'Um teste A/B precisa de 2 ou 3 variantes.';
  }
  if (message.includes('label_conflict') || message.includes('duplicate_label') || message.includes('invalid_label')) {
    return 'Os rótulos das variantes estão em conflito. Recarregue a lista e tente de novo.';
  }
  if (message.includes('stale_template')) {
    return 'Este template foi alterado por outra pessoa. Recarregue antes de mexer nas variantes.';
  }
  if (message.includes('not_authorized')) {
    return 'Você não tem permissão para alterar as variantes deste template.';
  }
  if (message.includes('template_not_found')) {
    return 'Template não encontrado. Recarregue a lista.';
  }
  if (message.includes('variant_not_found')) {
    return 'Uma das variantes não existe mais. Recarregue a lista.';
  }
  if (message.includes('not_authenticated')) {
    return 'Sessão expirada. Entre novamente para salvar as variantes.';
  }
  return message;
}

export function useTalkXTemplates() {
  const qc = useQueryClient();
  const { profile } = useAuth();

  const query = useQuery({
    queryKey: ['talkx-templates'],
    queryFn: async () => {
      const { data, error } = await fromTable('talkx_templates')
        // `*` já inclui current_version_id (o ponteiro do conteúdo VIVO, V26),
        // consumido pelo editor de campanha para gravar template_version_id.
        .select('*, creator:created_by(name)')
        .order('use_count', { ascending: false })
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as TalkXTemplate[];
    },
  });

  // X092/T04-039 — "Mais convertidos": ranking por taxa de resposta (base mínima A9).
  // Mesma chave de cache para todos os consumidores do hook: uma leitura por sessão.
  const conversionQuery = useQuery({
    queryKey: ['talkx-template-conversion-ranking'],
    queryFn: fetchConversionRanking,
  });
  const conversion: TalkXTemplateConversionState = {
    ranking: conversionQuery.data ?? null,
    isLoading: conversionQuery.isLoading,
    isError: conversionQuery.isError,
    error: conversionQuery.error as Error | null,
  };

  const invalidate = () => qc.invalidateQueries({ queryKey: ['talkx-templates'] });

  const createTemplate = useMutation({
    mutationFn: async (input: TemplateInput) => {
      const { data, error } = await fromTable('talkx_templates')
        .insert({ ...input, created_by: profile?.id ?? null })
        .select().single();
      if (error) throw error;
      return data as TalkXTemplate;
    },
    onSuccess: () => { invalidate(); toast.success('Template salvo'); },
    onError: (e: Error) => toast.error(`Erro ao salvar template: ${e.message}`),
  });

  const updateTemplate = useMutation({
    mutationFn: async ({ id, expectedUpdatedAt, note, ...updates }: TemplateUpdateInput) => {
      const current = query.data?.find((template) => template.id === id);
      if (!current) throw new Error('Template desatualizado; recarregue e tente novamente');
      const next = { ...current, ...updates };
      // X084 — com nota, o salvamento vai pela RPC `save_talkx_template`: ela grava o
      // histórico (estado anterior) e a nota na MESMA instrução, e é a única que
      // conhece `talkx_template_versions.note`. Sem nota, o caminho canônico
      // (`update_talkx_template_with_snapshot`) continua sendo usado.
      if (note && note.trim()) {
        // PostgreSQL aceita NULL nesses parâmetros text (a função não é STRICT), mas o
        // typegen não representa nulabilidade de argumentos sem default.
        const args = {
          p_template_id: id,
          p_expected_updated_at: expectedUpdatedAt,
          p_name: next.name,
          p_content: next.content,
          p_category: next.category,
          p_status: next.status,
          p_media_url: next.media_url ?? null,
          p_media_type: next.media_type ?? null,
          p_tags: next.tags ?? [],
          p_custom_variables: next.custom_variables ?? [],
          p_note: note.trim(),
          p_interactive: (next.interactive ?? null) as SaveTemplateArgs['p_interactive'],
        };
        const { data, error } = await supabase.rpc('save_talkx_template', args as unknown as SaveTemplateArgs);
        if (error) throw error;
        const versionId = data as string | null;
        if (!versionId) throw new Error('Atualização não confirmada pelo banco');
        const saved = await query.refetch();
        const persisted = saved.data?.find((template) => template.id === id);
        return { ...next, updated_at: persisted?.updated_at ?? current.updated_at };
      }
      const snapshotArgs = {
        p_template_id: id,
        p_expected_updated_at: expectedUpdatedAt,
        p_name: next.name,
        p_description: next.description,
        p_category: next.category,
        p_content: next.content,
        p_media_url: next.media_url,
        p_media_type: next.media_type,
        p_tags: next.tags,
        p_status: next.status,
        p_custom_variables: next.custom_variables ?? [],
        p_interactive: (next.interactive ?? null) as SnapshotArgs['p_interactive'],
      } satisfies SnapshotArgs;
      // PostgreSQL aceita NULL nesses parametros text (a funcao nao e STRICT),
      // mas o typegen nao representa nulabilidade de argumentos sem default.
      const { data, error } = await supabase.rpc(
        'update_talkx_template_with_snapshot',
        snapshotArgs as unknown as GeneratedSnapshotArgs,
      );
      if (error) throw error;
      const persisted = data?.[0];
      if (!persisted) throw new Error('Atualização não confirmada pelo banco');
      return { ...next, updated_at: persisted.updated_at };
    },
    onSuccess: (updated) => {
      qc.setQueryData<TalkXTemplate[]>(['talkx-templates'], (templates) =>
        templates?.map((template) => template.id === updated.id ? updated : template)
      );
      invalidate();
      toast.success('Template atualizado');
    },
    onError: (error: unknown) => toast.error(templateUpdateErrorMessage(error)),
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      // N-127: a exclusão passa pela RPC (trava FOR UPDATE + guarda de campanha). O
      // DELETE direto na tabela batia no trigger `talkx_template_in_use` sem tradução.
      const { data, error } = await supabase.rpc('delete_talkx_template', { p_template_id: id });
      if (error) throw error;
      unwrapTalkXRpc(data);
    },
    onSuccess: () => { invalidate(); toast.success('Template movido para Arquivados'); },
    onError: (e: Error) => toast.error(templateDeleteErrorMessage(e)),
  });

  const archiveTemplate = useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { data, error } = await supabase.rpc('archive_talkx_template', { p_template_id: id, p_archived: archived });
      if (error) throw error;
      unwrapTalkXRpc(data);
    },
    onSuccess: (_payload, { archived }) => {
      invalidate();
      toast.success(archived ? 'Template arquivado' : 'Template desarquivado');
    },
    onError: (e: Error) => toast.error(`Erro ao arquivar: ${errorText(e)}`),
  });

  // X090 — aprovar/devolver/enviar para revisão: só pela RPC, que guarda o papel.
  const setTemplateStatus = useMutation({
    mutationFn: async ({ id, status, reason }: { id: string; status: 'draft' | 'review' | 'approved'; reason?: string | null }) => {
      const { data, error } = await supabase.rpc('talkx_set_template_status', {
        p_template_id: id,
        p_status: status,
        p_reason: reason ?? undefined,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_payload, { status }) => {
      invalidate();
      toast.success(
        status === 'review' ? 'Enviado para revisão'
          : status === 'approved' ? 'Template aprovado'
            : 'Devolvido ao autor',
      );
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const duplicateTemplate = useMutation({
    mutationFn: async (t: TalkXTemplate) => {
      // N-127: a RPC copia content/variáveis E as variantes A/B na mesma transação.
      // O INSERT daqui copiava só a linha e deixava as variantes para trás.
      const { data, error } = await supabase.rpc('duplicate_talkx_template', { p_template_id: t.id });
      if (error) throw error;
      const payload = unwrapTalkXRpc(data);
      const copyId = typeof payload.template_id === 'string' ? payload.template_id : null;
      if (!copyId) return null;
      const { data: row } = await fromTable('talkx_templates').select('*, creator:created_by(name)').eq('id', copyId).maybeSingle();
      return (row as TalkXTemplate | null) ?? null;
    },
    onSuccess: () => { invalidate(); toast.success('Template duplicado'); },
    onError: (e: Error) => toast.error(`Erro ao duplicar: ${errorText(e)}`),
  });

  /** Incrementa o contador de uso quando um template vira campanha (best-effort). */
  // V15: removido — o trigger E86 (trg_talkx_increment_template_use_count) já conta
  // o uso exatamente 1 vez ao lançar a campanha; a RPC no front causava dobro (P2-4).



  const fetchVersionHistory = async (templateId: string) => {
    const { data } = await supabase
      .from('talkx_template_versions')
      .select('id,template_id,version_number,name,description,content,category,status,media_url,media_type,tags,custom_variables,created_at,note')
      .eq('template_id', templateId)
      .order('version_number', { ascending: false })
      .limit(10);
    return data ?? [];
  };

  const testTemplate = async ({ templateContent, mediaUrl, mediaType, phone, connectionId, customVariables }: {
    templateContent: string; mediaUrl?: string | null; mediaType?: string | null; phone: string; connectionId: string; customVariables?: string[];
  }) => {
    const { data: { session } } = await supabase.auth.getSession();
    // SEC-FE-01: a URL vem de @/config/supabase (a mesma fonte do client.ts). NÃO usar
    // VITE_SUPABASE_URL: a hospedagem a injeta apontando para outro projeto, e o JWT da
    // sessão não pode sair para outra origem.
    const res = await fetch(`${SUPABASE_URL}/functions/v1/talkx-send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ action: 'test', templateContent, mediaUrl, mediaType, phone, connectionId, customVariables }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) throw new Error(edgeErrorText(json) || `Erro ${res.status}`);
    return json;
  };


  // E49: busca variantes A/B de um template
  const fetchVariants = async (templateId: string): Promise<TemplateVariant[]> => {
    const { data, error: varErr } = await supabase
      .from('talkx_template_variants')
      .select('id,template_id,label,content,media_url,media_type,weight,created_at')
      .eq('template_id', templateId).order('label', { ascending: true });
    if (varErr) throw new Error(`Erro ao buscar variantes: ${varErr.message}`);
    return (data ?? []) as TemplateVariant[];
  };

  const saveVariant = async (templateId: string, variant: Omit<TemplateVariant, 'id' | 'created_at'> & { id?: string }) => {
    const { id, ...payload } = variant;
    if (id) {
      const { error } = await supabase.from('talkx_template_variants').update(payload).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('talkx_template_variants').insert({ ...payload, template_id: templateId });
      if (error) throw error;
    }
    invalidate();
  };

  const deleteVariant = async (variantId: string) => {
    const { error } = await supabase.from('talkx_template_variants').delete().eq('id', variantId);
    if (error) throw error;
    invalidate();
  };

  /**
   * X085: grava o conjunto A/B/C inteiro numa transacao no banco. A ordem antiga
   * (N updates + 1 insert) deixava o conjunto invalido quando uma chamada falhava
   * no meio — A e B com peso 40 e nenhum somando 100, por exemplo.
   */
  const saveVariantsBatch = async (
    templateId: string,
    variants: TemplateVariantInput[],
    expectedUpdatedAt?: string | null,
  ) => {
    const payload = variants.map((variant) => ({
      ...(variant.id ? { id: variant.id } : {}),
      label: variant.label,
      content: variant.content,
      media_url: variant.media_url ?? null,
      media_type: variant.media_type ?? null,
      weight: variant.weight,
    }));
    // PostgreSQL aceita NULL em `p_expected_updated_at` (a função não é STRICT), mas o
    // typegen não representa nulabilidade de argumentos sem default.
    const args = {
      p_template_id: templateId,
      p_expected_updated_at: expectedUpdatedAt ?? null,
      p_variants: payload,
    };
    const { data, error } = await supabase.rpc(
      'save_talkx_template_variants',
      args as unknown as { p_template_id: string; p_expected_updated_at: string; p_variants: Json },
    );
    if (error) throw new Error(`Erro ao salvar variantes: ${error.message}`);
    let result: Record<string, unknown>;
    try {
      result = unwrapTalkXRpc(data);
    } catch (rpcError) {
      throw new Error(variantSaveErrorMessage(errorText(rpcError)));
    }
    invalidate();
    return result as { saved_count?: number; removed_count?: number };
  };

  const countVariantRecipients = async (variantId: string): Promise<number> => {
    const { count } = await supabase
      .from('talkx_recipients')
      .select('id', { count: 'exact', head: true })
      .eq('variant_id', variantId);
    return count ?? 0;
  };

  return {
    templates: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error as Error | null,
    refetch: query.refetch,
    createTemplate, updateTemplate, deleteTemplate, duplicateTemplate, archiveTemplate, setTemplateStatus,
    testTemplate,
    conversion,
    fetchVersionHistory,
    fetchVariants, saveVariant, deleteVariant, saveVariantsBatch, countVariantRecipients,
  };
}
