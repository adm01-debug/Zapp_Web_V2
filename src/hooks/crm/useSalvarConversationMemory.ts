/**
 * useSalvarConversationMemory — escrita da memória da conversa.
 *
 * Resgate de `hermes/telefonia-fase8-motion-a11y-responsivo-2610031530007c`
 * (`ConversationMemoryPanel.tsx`): a `main` tinha só a metade de LEITURA, e
 * nenhum código do produto escrevia em `conversation_memory` — o atendente via
 * o que o app lembra do contato e não conseguia corrigir um fato, registrar uma
 * promessa ou fechar uma pendência.
 *
 * A produção já estava provisionada para isto: as políticas
 * `Agents can insert memory for their contacts` (INSERT) e
 * `Agents can update memory for their contacts` (UPDATE) existem para
 * `authenticated`, as duas restritas a `is_contact_visible_to_user(contact_id,
 * auth.uid())`. Nenhum DDL foi necessário.
 *
 * As duas guardas de escrita vêm do painel original e são o motivo deste hook
 * existir separado:
 *
 *  1. o UPDATE filtra por `id` E por `contact_id`. Só por `id`, uma linha lida
 *     de outro contato (resposta atrasada ao trocar de conversa) seria o alvo;
 *  2. sem `rowId` próprio, grava INSERT em vez de UPDATE. `useConversationMemory`
 *     só devolve `rowId` quando o `contact_id` da linha é o contato atual, então
 *     "não sei de quem é a linha" nunca vira UPDATE em contato alheio.
 */
import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import type { ConversationMemoryData, MemoryItem } from '@/hooks/crm/useConversationMemory';

export type EstadoSalvamento = 'parado' | 'salvando' | 'erro';

/** Campos editáveis — `updatedAt` é do banco e não vem da tela. */
export type MemoriaEditavel = Omit<ConversationMemoryData, 'updatedAt'>;

/**
 * IA-091 — cada item vai ao jsonb com a origem. Item acrescentado nesta edição
 * (`novo`) é carimbado com o autor e a hora; item que não foi mexido mantém os
 * metadados que já tinha — um salvamento não reescreve a autoria dos outros.
 */
function itensParaBanco(itens: MemoryItem[], autor: string | null, agora: string) {
  return itens.map((item) => ({
    texto: item.texto,
    origem: item.novo ? 'humano' : item.origem,
    natureza: item.natureza,
    autor_profile_id: item.novo ? autor : item.autorProfileId,
    em: item.novo ? agora : item.em,
  }));
}

function paraBanco(contactId: string, dados: MemoriaEditavel, autor: string | null) {
  const agora = new Date().toISOString();
  return {
    contact_id: contactId,
    facts: itensParaBanco(dados.facts, autor, agora),
    objections_handled: itensParaBanco(dados.objectionsHandled, autor, agora),
    promises_made: itensParaBanco(dados.promisesMade, autor, agora),
    pending_items: itensParaBanco(dados.pendingItems, autor, agora),
    commercial_summary: dados.commercialSummary,
    cumulative_summary: dados.cumulativeSummary,
    updated_by: autor,
    updated_at: agora,
  };
}

export function useSalvarConversationMemory() {
  const [estado, setEstado] = useState<EstadoSalvamento>('parado');

  const salvar = useCallback(
    async (contactId: string, rowId: string | null, dados: MemoriaEditavel): Promise<boolean> => {
      if (!contactId) return false;
      setEstado('salvando');

      // Autor da edição. `updated_by` referencia `profiles(id)` — NÃO o id de
      // auth (IA-091: gravar `auth.uid()` violava a FK e todo salvamento caía
      // com 23503). `current_profile_id()` devolve o perfil do usuário logado.
      // `updated_by` é opcional, então falha ao resolver o autor não impede o
      // registro do conteúdo.
      let autor: string | null = null;
      try {
        const { data, error } = await supabase.rpc('current_profile_id');
        if (error) log.error('Nao foi possivel identificar o autor da edicao da memoria:', error);
        else autor = typeof data === 'string' ? data : null;
      } catch (e) {
        log.error('Nao foi possivel identificar o autor da edicao da memoria:', e);
      }

      const payload = paraBanco(contactId, dados, autor);

      const { error } = rowId
        ? await supabase
            .from('conversation_memory')
            .update(payload)
            .eq('id', rowId)
            .eq('contact_id', contactId)
        : await supabase.from('conversation_memory').insert(payload);

      if (error) {
        log.error('Error saving conversation memory:', error);
        setEstado('erro');
        return false;
      }

      setEstado('parado');
      return true;
    },
    [],
  );

  return { salvar, salvando: estado === 'salvando', erroAoSalvar: estado === 'erro' };
}
