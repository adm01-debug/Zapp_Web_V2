import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * Tags de UM contato — leitura E escrita.
 *
 * A ficha do contato só DESENHAVA `contacts.tags` (`ContactDetailPanel.tsx`, bloco "Tags"):
 * não havia como incluir nem remover uma tag pela interface, e o bloco nem aparecia quando
 * o contato ainda não tinha nenhuma. As duas RPCs que fazem isso já existiam no banco e
 * nenhuma tela chamava:
 *   `add_contact_tag(p_contact_id, p_tag)` ..... SECURITY DEFINER; recusa anon e quem não pode
 *                                               editar o contato (`require_contact_edit_permission`,
 *                                               erro 42501), rejeita tag vazia e acima de 40
 *                                               caracteres (22023), é idempotente por
 *                                               comparação sem distinguir maiúsculas e grava
 *                                               `audit_logs` ('contact_tag_added');
 *   `remove_contact_tag(p_contact_id, p_tag)` .. o par simétrico ('contact_tag_removed').
 *
 * As duas devolvem o array COMPLETO de tags já gravado, então o estado desta tela é sempre
 * o que o banco confirmou — nada otimista. Nenhuma coluna, migration ou Edge Function nova.
 */

/** Limite do banco (as duas RPCs levantam 22023 acima disso). */
export const CONTACT_TAG_MAX_LENGTH = 40;

export interface UseContactTagsResult {
  tags: string[];
  /** Alguma escrita em voo (o formulário e os botões ficam desabilitados). */
  isSaving: boolean;
  /** Mensagem do último erro de escrita, em PT-BR, ou `null`. */
  error: string | null;
  addTag: (tag: string) => Promise<void>;
  removeTag: (tag: string) => Promise<void>;
}

/** Traduz os erros que as RPCs levantam; qualquer outro vira mensagem genérica. */
function mensagemDeErro(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  const message = (error as { message?: string } | null)?.message ?? '';

  if (code === '42501' || message.includes('permission denied')) {
    return 'Você não tem permissão para editar as tags deste contato.';
  }
  if (message.includes('contact_tag_empty')) return 'Digite uma tag.';
  if (message.includes('contact_tag_too_long')) {
    return `A tag precisa ter no máximo ${CONTACT_TAG_MAX_LENGTH} caracteres.`;
  }
  return 'Não foi possível salvar a tag. Tente de novo.';
}

export function useContactTags(
  contactId: string | null | undefined,
  tagsIniciais: readonly string[] | null | undefined,
): UseContactTagsResult {
  const [tags, setTags] = useState<string[]>(() => [...(tagsIniciais ?? [])]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Trocar de contato reinicia o estado pelas tags da linha. Ajuste durante o render (padrão
  // do React para estado derivado de prop), não em efeito: em efeito o reset chegaria depois
  // da primeira pintura e um `tags` recriado a cada render apagaria a tag recém-incluída.
  const [contatoNoEstado, setContatoNoEstado] = useState(contactId);
  if (contatoNoEstado !== contactId) {
    setContatoNoEstado(contactId);
    setTags([...(tagsIniciais ?? [])]);
    setError(null);
  }

  const chamar = useCallback(
    async (rpc: 'add_contact_tag' | 'remove_contact_tag', tag: string) => {
      if (!contactId) return;

      setIsSaving(true);
      setError(null);
      try {
        const { data, error: rpcError } = await supabase.rpc(rpc, {
          p_contact_id: contactId,
          p_tag: tag,
        });
        if (rpcError) throw rpcError;
        // A RPC devolve o array completo já gravado — é essa a verdade exibida.
        setTags((data ?? []) as unknown as string[]);
      } catch (err) {
        log.error(`Error on ${rpc}:`, err);
        setError(mensagemDeErro(err));
      } finally {
        setIsSaving(false);
      }
    },
    [contactId],
  );

  const addTag = useCallback(
    async (tag: string) => {
      const limpa = tag.trim();
      if (limpa === '') {
        setError('Digite uma tag.');
        return;
      }
      if (limpa.length > CONTACT_TAG_MAX_LENGTH) {
        setError(`A tag precisa ter no máximo ${CONTACT_TAG_MAX_LENGTH} caracteres.`);
        return;
      }
      await chamar('add_contact_tag', limpa);
    },
    [chamar],
  );

  const removeTag = useCallback(async (tag: string) => chamar('remove_contact_tag', tag), [chamar]);

  return { tags, isSaving, error, addTag, removeTag };
}
