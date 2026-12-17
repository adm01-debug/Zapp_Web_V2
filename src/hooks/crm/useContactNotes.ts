import { useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/hooks/ui/use-toast';
import { ContactService } from '@/services/contact.service';
import { AuthService } from '@/services/auth.service';
import { useAuth } from '@/hooks/auth/useAuth';
import { log } from '@/lib/logger';
import { conversationTabCountsKey } from '@/hooks/chat/useConversationTabCounts';

export type ContactNoteCategory = 'note' | 'fact' | 'objection' | 'promise';

/**
 * IA-093 — ciclo de vida do compromisso. `is_done` continua sendo a verdade de
 * "cumprida"; o estado descreve a negociacao (cancelada nunca esta cumprida).
 */
export type PromiseStatus = 'proposta' | 'confirmada' | 'alterada' | 'cancelada' | 'cumprida';

export const PROMISE_STATUS_LABEL: Record<PromiseStatus, string> = {
  proposta: 'Proposta',
  confirmada: 'Confirmada',
  alterada: 'Alterada',
  cancelada: 'Cancelada',
  cumprida: 'Cumprida',
};

/** Ordem de navegacao do seletor de estado (as 4 transicoes da regra de negocio). */
export const PROMISE_STATUS_FLOW: PromiseStatus[] = ['proposta', 'confirmada', 'alterada', 'cancelada'];

/** Estado de uma nota lida do banco. Ausencia (coluna nova) = proposta. */
export function promiseStatusOf(note: { promise_status?: string | null; is_done: boolean }): PromiseStatus {
  if (note.is_done) return 'cumprida';
  const st = note.promise_status as PromiseStatus | null | undefined;
  return st && st in PROMISE_STATUS_LABEL ? st : 'proposta';
}

/** Campos de compromisso aceitos na gravacao. */
export interface PromiseFields {
  promise_status?: PromiseStatus;
  promise_condition?: string | null;
  promise_owner_id?: string | null;
}

export type ContactNoteUpdate = Partial<{ content: string; is_done: boolean; is_pinned: boolean; due_date: string | null }> & PromiseFields;

export interface ContactNote {
  id: string;
  contact_id: string;
  author_id: string;
  content: string;
  category: ContactNoteCategory;
  is_done: boolean;
  /**
   * Nota fixada (aparece no topo da lista do contato). Opcional de propósito:
   * as notas antigas lidas antes da coluna existir chegam sem a marca e valem
   * como NÃO fixadas (`is_pinned === true` é a única leitura que fixa).
   */
  is_pinned?: boolean;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  /** IA-093 — condicao do compromisso; null quando incondicional. */
  promise_condition?: string | null;
  /** IA-093 — quem assumiu; null = quem registrou a nota. */
  promise_owner_id?: string | null;
  /** IA-093 — ciclo de vida; ausente nas linhas lidas antes da coluna existir. */
  promise_status?: PromiseStatus;
  owner?: {
    id: string;
    name: string | null;
  } | null;
  author?: {
    id: string;
    name: string;
    avatar_url: string | null;
  };
}

export const contactNotesKey = (contactId: string, userId?: string | null) => ['contact-notes', userId ?? null, contactId] as const;

/**
 * Ordem da lista: fixadas primeiro, depois `created_at` desc e, no empate exato
 * de instante, `id` desc como desempate final — a MESMA ordem que o servidor usa
 * na paginação (`created_at desc, id desc`). Sem isso, uma nota fixada podia cair
 * no meio de duas notas do mesmo instante e a página seguinte parecia fora de ordem.
 * O servidor NÃO ordena por `is_pinned` (o índice parcial é só de leitura barata);
 * a verdade sobre a nota completa segue no select e aqui só reordenamos a cópia do cache.
 */
function compareContactNotes(a: ContactNote, b: ContactNote): number {
  const pinnedDiff = Number(b.is_pinned === true) - Number(a.is_pinned === true);
  if (pinnedDiff !== 0) return pinnedDiff;
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
  if (a.id !== b.id) return a.id < b.id ? 1 : -1;
  return 0;
}

export function useContactNotes(contactId: string, options?: { category?: ContactNoteCategory }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

   const { profile } = useAuth();

   const { data: allNotes = [], isLoading, error, refetch } = useQuery({
     queryKey: contactNotesKey(contactId, user?.id),
     queryFn: () => ContactService.fetchNotes(contactId) as Promise<ContactNote[]>,
     enabled: !!contactId,
   });

  // Cópia ordenada: fixadas primeiro. A ordenação roda sobre a página já lida
  // (o hook não busca de novo); o desempate por `id` mantém a ordem determinística.
  const sortedNotes = useMemo(() => [...allNotes].sort(compareContactNotes), [allNotes]);

  // A coluna `is_pinned` pode ainda não existir em produção (o front é publicado antes do
  // `db-migrate`). Só oferecemos fixar quando alguma nota carregada expõe a marca booleana
  // (`select('*')` só devolve a chave se a coluna existe). Sem notas não há o que fixar.
  const pinSupported = useMemo(
    () => allNotes.some((n) => typeof n.is_pinned === 'boolean'),
    [allNotes],
  );

  const categoryFilter = options?.category;
  const notes = useMemo(
    () => (categoryFilter ? sortedNotes.filter((n) => n.category === categoryFilter) : sortedNotes),
    [sortedNotes, categoryFilter],
  );

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: contactNotesKey(contactId, user?.id) });
    queryClient.invalidateQueries({ queryKey: conversationTabCountsKey(contactId) });
  };

   const addNoteMutation = useMutation({
     mutationFn: ({ content, category, dueDate, isPinned, promise }: { content: string; category?: ContactNoteCategory; dueDate?: string | null; isPinned?: boolean; promise?: PromiseFields }) => {
       if (!profile?.id) throw new Error('Perfil não encontrado');
       return ContactService.addNote(contactId, profile.id, content, { category, dueDate, isPinned, ...promise });
     },
    onSuccess: () => {
      invalidate();
      toast({
        title: 'Nota adicionada',
        description: 'A nota foi salva com sucesso.',
      });
    },
    onError: (error) => {
      log.error('Error adding note:', error);
      toast({
        title: 'Erro ao adicionar nota',
        description: 'Não foi possível salvar a nota.',
        variant: 'destructive',
      });
    },
  });

   const deleteNoteMutation = useMutation({
     // Audit ZAPP-18: excluir arquiva a nota; o autor vai como `deleted_by`.
     mutationFn: (noteId: string) => ContactService.deleteNote(noteId, profile?.id ?? null),
    onSuccess: () => {
      invalidate();
      toast({
        title: 'Nota removida',
        description: 'A nota foi removida com sucesso.',
      });
    },
    onError: (error) => {
      log.error('Error deleting note:', error);
      toast({
        title: 'Erro ao remover nota',
        description: 'Não foi possível remover a nota.',
        variant: 'destructive',
      });
    },
  });

  const updateNoteMutation = useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: ContactNoteUpdate }) =>
      ContactService.updateNote(id, updates),
    onSuccess: (updated) => {
      // Aplica a linha confirmada pelo banco no cache já: a tela mostra o texto novo / a nota
      // fixada sem esperar o refetch (que segue abaixo e é a verdade final).
      if (updated?.id) {
        queryClient.setQueryData<ContactNote[]>(
          contactNotesKey(contactId, user?.id),
          (prev) => prev?.map((n) => (n.id === updated.id
            ? {
              ...n,
              content: updated.content,
              is_done: updated.is_done,
              // Só copia a marca se o banco a devolveu (coluna existe): evita criar a chave
              // `is_pinned: undefined` e sinalizar suporte onde ele não há.
              ...(typeof (updated as { is_pinned?: boolean }).is_pinned === 'boolean' ? { is_pinned: (updated as { is_pinned?: boolean }).is_pinned as boolean } : {}),
              due_date: updated.due_date,
              updated_at: updated.updated_at,
              ...(('promise_status' in (updated as object)) ? { promise_status: (updated as { promise_status?: PromiseStatus }).promise_status } : {}),
              ...(('promise_condition' in (updated as object)) ? { promise_condition: (updated as { promise_condition?: string | null }).promise_condition } : {}),
              ...(('promise_owner_id' in (updated as object)) ? { promise_owner_id: (updated as { promise_owner_id?: string | null }).promise_owner_id } : {}),
            }
            : n)),
        );
      }
      invalidate();
    },
    onError: (error) => {
      log.error('Error updating note:', error);
      toast({
        title: 'Erro ao atualizar nota',
        description: 'Não foi possível salvar a alteração.',
        variant: 'destructive',
      });
    },
  });

  const addNote = useCallback((content: string, category?: ContactNoteCategory, dueDate?: string | null, isPinned?: boolean, promise?: PromiseFields) => {
    return addNoteMutation.mutateAsync({ content, category, dueDate, isPinned, promise });
  }, [addNoteMutation]);

  const deleteNote = useCallback((noteId: string) => {
    return deleteNoteMutation.mutateAsync(noteId);
  }, [deleteNoteMutation]);

  const updateNote = useCallback((id: string, updates: ContactNoteUpdate) => {
    return updateNoteMutation.mutateAsync({ id, updates });
  }, [updateNoteMutation]);

  /** Concluir uma promessa grava `cumprida` junto; desmarcar volta para `confirmada`,
   *  que e o estado natural de um compromisso que ainda vale. */
  const toggleNoteDone = useCallback((note: ContactNote) => {
    const done = !note.is_done;
    return updateNoteMutation.mutateAsync({
      id: note.id,
      updates: note.category === 'promise'
        ? { is_done: done, promise_status: done ? 'cumprida' : 'confirmada' }
        : { is_done: done },
    });
  }, [updateNoteMutation]);

  /** Move o compromisso no ciclo de vida. Cancelar tambem encerra o `is_done`
   *  (cancelada nao e cumprida) para o banco nao recusar pela constraint. */
  const setPromiseStatus = useCallback((id: string, status: PromiseStatus) => {
    return updateNoteMutation.mutateAsync({
      id,
      updates: status === 'cancelada'
        ? { promise_status: status, is_done: false }
        : { promise_status: status },
    });
  }, [updateNoteMutation]);

  /** Grava condicao e responsavel do compromisso (string vazia vira null). */
  const setPromiseDetails = useCallback((id: string, details: { promise_condition?: string | null; promise_owner_id?: string | null }) => {
    return updateNoteMutation.mutateAsync({
      id,
      updates: {
        ...(details.promise_condition !== undefined ? { promise_condition: details.promise_condition?.trim() ? details.promise_condition.trim() : null } : {}),
        ...(details.promise_owner_id !== undefined ? { promise_owner_id: details.promise_owner_id } : {}),
      },
    });
  }, [updateNoteMutation]);

  /** Edita SÓ o texto da nota (conteúdo); o autor é quem manda a requisição e a RLS
   * de UPDATE do banco é a barreira de quem pode editar. */
  const editNote = useCallback((id: string, content: string) => {
    return updateNoteMutation.mutateAsync({ id, updates: { content } });
  }, [updateNoteMutation]);

  /** Fixa/desfixa pelo id: o estado atual vem da lista já carregada. Nota fora da
   * lista carregada NÃO é fixada às cegas — lança erro claro para o chamador. */
  const togglePin = useCallback((id: string) => {
    const note = sortedNotes.find((n) => n.id === id);
    if (!note) throw new Error('Nota não encontrada na lista carregada');
    if (!pinSupported) {
      // Coluna `is_pinned` ausente (migration ainda não aplicada): não tenta gravar, avisa
      // e rejeita sem tocar no cache nem no banco.
      toast({
        title: 'Fixar notas indisponível',
        description: 'Este recurso ainda não está ativo neste ambiente.',
        variant: 'destructive',
      });
      throw new Error('Fixar notas indisponível: coluna is_pinned ausente');
    }
    return updateNoteMutation.mutateAsync({ id, updates: { is_pinned: note.is_pinned !== true } });
  }, [sortedNotes, pinSupported, updateNoteMutation]);

  return {
    notes,
    allNotes: sortedNotes,
    isLoading,
    error,
    refetch,
    addNote,
    deleteNote,
    updateNote,
    editNote,
    toggleNoteDone,
    togglePin,
    setPromiseStatus,
    setPromiseDetails,
    /** true quando as notas carregadas expõem `is_pinned` (coluna existe no banco). */
    pinSupported,
    isAdding: addNoteMutation.isPending,
    isDeleting: deleteNoteMutation.isPending,
    isUpdating: updateNoteMutation.isPending,
    currentProfileId: profile?.id,
  };
}
