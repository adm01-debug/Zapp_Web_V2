import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface EmailSignature {
  id: string;
  user_id: string;
  name: string;
  html: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmailSignatureInput {
  name: string;
  html: string;
}

/** Teto do HTML (CHECK email_signatures_html_len na migration 20261012115237). */
export const EMAIL_SIGNATURE_MAX_HTML = 20000;
/** Teto do nome (varchar(120) da migration). */
export const EMAIL_SIGNATURE_MAX_NAME = 120;

export const EMAIL_SIGNATURES_QUERY_KEY = ['email-signatures'] as const;

/** Tradução dos erros do banco para PT-BR (sem vazar mensagem técnica). */
export function emailSignatureErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === '23505') return 'Já existe outra assinatura padrão. Atualize a lista e tente novamente.';
  if (code === '23514') return 'Assinatura inválida: informe um nome e mantenha o conteúdo dentro do limite.';
  if (code === '42501') return 'Você não tem permissão para alterar esta assinatura.';
  return 'Não foi possível concluir a operação com a assinatura. Tente novamente.';
}

async function listSignatures(): Promise<EmailSignature[]> {
  const { data, error } = await supabase
    .from('email_signatures')
    .select('*')
    .order('is_default', { ascending: false })
    .order('name');
  if (error) throw error;
  return (data ?? []) as EmailSignature[];
}

/**
 * Assinaturas de e-mail do próprio usuário (tabela email_signatures; RLS "own").
 * Cada usuário tem várias assinaturas e no máximo uma padrão (índice único parcial).
 */
export function useEmailSignatures() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: EMAIL_SIGNATURES_QUERY_KEY });

  const query = useQuery({
    queryKey: EMAIL_SIGNATURES_QUERY_KEY,
    queryFn: listSignatures,
  });

  const create = useMutation({
    mutationFn: async (input: EmailSignatureInput) => {
      const { error } = await supabase
        .from('email_signatures')
        .insert({ name: input.name.trim(), html: input.html });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async ({ id, ...input }: EmailSignatureInput & { id: string }) => {
      const { error } = await supabase
        .from('email_signatures')
        .update({ name: input.name.trim(), html: input.html })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('email_signatures').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  // O índice único parcial barra duas padrões ao mesmo tempo: primeiro desmarca a
  // atual, depois marca a nova. Se a 2ª etapa falhar, tenta devolver a padrão anterior
  // para o usuário não ficar sem padrão por causa de um erro de rede.
  const setDefault = useMutation({
    mutationFn: async (id: string) => {
      const { data: previous, error: clearError } = await supabase
        .from('email_signatures')
        .update({ is_default: false })
        .eq('is_default', true)
        .neq('id', id)
        .select('id');
      if (clearError) throw clearError;

      const { error } = await supabase.from('email_signatures').update({ is_default: true }).eq('id', id);
      if (error) {
        const previousId = previous?.[0]?.id as string | undefined;
        if (previousId) {
          await supabase.from('email_signatures').update({ is_default: true }).eq('id', previousId);
        }
        throw error;
      }
    },
    onSettled: invalidate,
  });

  const signatures = query.data ?? [];
  return {
    signatures,
    defaultSignature: signatures.find((signature) => signature.is_default) ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    create,
    update,
    remove,
    setDefault,
  };
}
