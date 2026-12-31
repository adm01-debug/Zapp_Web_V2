import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { toast } from '@/hooks/ui/use-toast';
import { log } from '@/lib/logger';
import { queryKeys } from './queryKeys';
import type { TeamMemberRole } from './teamChatTypes';

export function useSendTeamMessage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ conversationId, content, replyToId, mediaUrl, mediaType, mediaBucket, mediaPath, mentionedProfileIds }: {
      conversationId: string;
      content: string;
      replyToId?: string;
      mediaUrl?: string;
      mediaType?: string;
      mediaBucket?: string;
      mediaPath?: string;
      /** F-86/TC-79: ids escolhidos no autocomplete de mencao. */
      mentionedProfileIds?: string[];
    }) => {
      if (!profile) throw new Error('Not authenticated');
      const mencoes = mentionedProfileIds && mentionedProfileIds.length > 0
        ? { mentioned_profile_ids: Array.from(new Set(mentionedProfileIds)) }
        : null;
      const { data, error } = await supabase.from('team_messages').insert({
        conversation_id: conversationId,
        sender_id: profile.id,
        content,
        reply_to_id: replyToId || null,
        media_url: mediaUrl || null,
        media_type: mediaType || null,
        media_bucket: mediaBucket || null,
        media_path: mediaPath || null,
        metadata: mencoes,
      }).select().single();
      if (error) throw error;
      if (data && mencoes) {
        // A mensagem ja foi enviada: falha ao avisar nao pode derrubar o envio nem sumir em silencio.
        const { error: erroAviso } = await supabase.rpc('notify_team_mentions', { p_message_id: data.id });
        if (erroAviso) log.error('Falha ao notificar mencoes do Team Chat', erroAviso);
      }
      await supabase.from('team_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId);
      return data;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.messages(vars.conversationId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
    },
    onError: () => { toast({ title: 'Erro ao enviar mensagem', variant: 'destructive' }); },
  });
}

export function useDeleteTeamMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ messageId, conversationId }: { messageId: string; conversationId: string }) => {
      // Nada se apaga: a função guarda o original e deixa "Mensagem apagada" na conversa.
      const { error } = await supabase.rpc('soft_delete_team_message', { p_message_id: messageId });
      if (error) throw error;
      return { conversationId };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.messages(data.conversationId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
    },
    onError: () => { toast({ title: 'Erro ao apagar mensagem', variant: 'destructive' }); },
  });
}

export function useEditTeamMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ messageId, content, conversationId }: { messageId: string; content: string; conversationId: string }) => {
      const { error } = await supabase.from('team_messages').update({ content, is_edited: true, updated_at: new Date().toISOString() }).eq('id', messageId);
      if (error) throw error;
      return { conversationId };
    },
    onSuccess: (data) => { queryClient.invalidateQueries({ queryKey: queryKeys.messages(data.conversationId) }); },
    onError: () => { toast({ title: 'Erro ao editar mensagem', variant: 'destructive' }); },
  });
}

export function useCreateTeamConversation() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      type,
      name,
      memberIds = [],
      departmentId,
    }: {
      type: 'direct' | 'group' | 'department';
      name?: string;
      memberIds?: string[];
      departmentId?: string;
    }) => {
      if (!profile) throw new Error('Not authenticated');

      if (type === 'direct' && memberIds.length === 1) {
        const { data: convId, error: rpcErr } = await supabase.rpc('find_or_create_direct_conversation', {
          other_profile_id: memberIds[0],
        });
        if (rpcErr) throw rpcErr;
        const { data: conv, error: convErr } = await supabase
          .from('team_conversations')
          .select('*')
          .eq('id', convId as string)
          .single();
        if (convErr) throw convErr;
        return conv;
      }

      // Grupo/departamento nasce numa operacao atomica no banco: conversa + membership
      // (criador vira owner). Antes eram duas requests e a policy de INSERT exigia membro
      // previo, entao agente nao-admin deixava a conversa orfa (TC-003).
      const { data: convId, error: rpcErr } = await supabase.rpc('create_team_group_conversation', {
        p_name: name || undefined,
        p_member_ids: memberIds.filter(id => id !== profile.id),
        p_department_id: type === 'department' ? departmentId : undefined,
      });
      if (rpcErr) throw rpcErr;
      const { data: conv, error: convErr } = await supabase
        .from('team_conversations')
        .select('*')
        .eq('id', convId as string)
        .single();
      if (convErr) throw convErr;
      return conv;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: queryKeys.inbox() }); },
    onError: () => { toast({ title: 'Erro ao criar conversa', variant: 'destructive' }); },
  });
}

export function useToggleMuteConversation() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, muted }: { conversationId: string; muted: boolean }) => {
      if (!profile) throw new Error('Not authenticated');
      // TC-007 + SL-016 (F44): a preferência é escrita pela RPC
      // `set_team_member_pref`, na MESMA membership que o painel lê
      // (`team_conversation_members.is_muted`). O UPDATE direto anterior não
      // distinguia "silenciado" de "0 linhas afetadas": sem membership o RLS
      // filtrava sem erro e a tela mostrava um mute que não existia no banco. A
      // RPC levanta `not_member` nesse caso, então o erro aparece.
      const { error } = await supabase.rpc('set_team_member_pref', {
        p_conversation_id: conversationId,
        p_is_muted: muted,
      });
      if (error) throw error;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: queryKeys.inbox() }); },
    onError: () => { toast({ title: 'Erro ao alterar silenciar', variant: 'destructive' }); },
  });
}

export function useRenameConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, name }: { conversationId: string; name: string }) => {
      const { error } = await supabase
        .from('team_conversations')
        .update({ name })
        .eq('id', conversationId);
      if (error) throw error;
      return { conversationId };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      toast({ title: 'Grupo renomeado com sucesso' });
    },
    onError: () => { toast({ title: 'Erro ao renomear grupo', variant: 'destructive' }); },
  });
}

/**
 * Exceções da RPC `remove_team_member` (versão viva = 20261006170426) → toast PT-BR.
 * Chave ausente cai na mensagem genérica.
 */
export const REMOVE_MEMBER_ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sua sessão expirou. Entre de novo para remover membros.',
  cannot_remove_self: 'Você não pode remover a si mesmo. Use "Sair do grupo".',
  conversation_not_found: 'Este grupo não existe mais.',
  not_a_group_conversation: 'Só é possível remover membros de grupos.',
  actor_not_a_member: 'Você não faz mais parte deste grupo.',
  not_authorized: 'Só o dono ou o criador do grupo pode remover membros.',
  target_not_a_member: 'Esta pessoa já não faz parte do grupo.',
  cannot_remove_owner: 'Só um dono do grupo pode remover outro dono.',
};

export function removeMemberErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : (error as { message?: string } | null)?.message;
  return (code && REMOVE_MEMBER_ERROR_MESSAGES[code]) || 'Erro ao remover membro';
}

export function useRemoveConversationMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, profileId }: { conversationId: string; profileId: string }) => {
      // DELETE direto esbarra na policy tcm_delete_own_or_admin (só a própria linha ou
      // admin/supervisor): o criador comum nunca removia ninguém. A RPC SECURITY DEFINER
      // aplica a regra de dono/criador e levanta exceção nomeada em cada recusa.
      const { error } = await supabase.rpc('remove_team_member', {
        p_conversation_id: conversationId,
        p_profile_id: profileId,
      });
      if (error) throw error;
      return { conversationId };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      toast({ title: 'Membro removido' });
    },
    onError: (error: unknown) => {
      toast({ title: removeMemberErrorMessage(error), variant: 'destructive' });
    },
  });
}

/**
 * Exceções da RPC `set_team_member_role` → toast PT-BR. A RPC levanta mensagem
 * crua (sem ERRCODE próprio), então a chave é o texto que ela lança.
 */
export const SET_MEMBER_ROLE_ERROR_MESSAGES: Record<string, string> = {
  'permission denied': 'Só o dono do grupo (ou um supervisor) pode mudar o papel de um membro.',
  last_owner_must_transfer_ownership:
    'Este é o último dono do grupo. Promova outro dono antes de rebaixá-lo.',
};

export function setMemberRoleErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : (error as { message?: string } | null)?.message;
  if (code && SET_MEMBER_ROLE_ERROR_MESSAGES[code]) return SET_MEMBER_ROLE_ERROR_MESSAGES[code];
  if (code?.startsWith('invalid role')) return 'Papel inválido.';
  return 'Erro ao mudar o papel do membro';
}

export function useSetTeamMemberRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, profileId, role }: {
      conversationId: string;
      profileId: string;
      role: TeamMemberRole;
    }) => {
      // UPDATE direto esbarra na policy de `team_conversation_members`. A RPC
      // SECURITY DEFINER aplica a regra (dono do grupo ou admin/supervisor) e
      // recusa rebaixar o último dono, em vez de deixar o grupo sem dono.
      const { error } = await supabase.rpc('set_team_member_role', {
        p_conversation_id: conversationId,
        p_profile_id: profileId,
        p_new_role: role,
      });
      if (error) throw error;
      return { conversationId };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      toast({ title: 'Papel do membro atualizado' });
    },
    onError: (error: unknown) => {
      toast({ title: setMemberRoleErrorMessage(error), variant: 'destructive' });
    },
  });
}

/**
 * Exceções da RPC `leave_team_group` (versão viva = 20261006170426) → toast PT-BR.
 * Chave ausente cai na mensagem genérica.
 */
export const LEAVE_GROUP_ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sua sessão expirou. Entre de novo para sair do grupo.',
  conversation_not_found: 'Este grupo não existe mais.',
  not_a_group_conversation: 'Só é possível sair de grupos.',
  not_a_member: 'Você já não faz parte deste grupo.',
};

export function leaveGroupErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : (error as { message?: string } | null)?.message;
  return (code && LEAVE_GROUP_ERROR_MESSAGES[code]) || 'Erro ao sair do grupo';
}

/** Retorno jsonb da RPC `leave_team_group`. */
export interface LeaveGroupResult {
  group_deleted: boolean;
  new_owner: string | null;
}

export function useLeaveConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId }: { conversationId: string }): Promise<LeaveGroupResult> => {
      // DELETE direto esbarra na policy tcm_delete_own_or_admin, que barra o último
      // owner (0 linhas, QA5-10). A RPC SECURITY DEFINER promove o membro mais antigo
      // quando sai o último owner e exclui o grupo quando sai o único membro.
      const { data, error } = await supabase.rpc('leave_team_group', {
        p_conversation_id: conversationId,
      });
      if (error) throw error;
      const result = (data ?? {}) as { group_deleted?: boolean; new_owner?: string | null };
      return { group_deleted: result.group_deleted === true, new_owner: result.new_owner ?? null };
    },
    onSuccess: (result?: LeaveGroupResult) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      if (result?.group_deleted) {
        toast({ title: 'Grupo excluído', description: 'Você era o único membro.' });
      } else if (result?.new_owner) {
        toast({ title: 'Você saiu do grupo', description: 'A propriedade passou para outro membro.' });
      } else {
        toast({ title: 'Você saiu do grupo' });
      }
    },
    onError: (error: unknown) => {
      toast({ title: leaveGroupErrorMessage(error), variant: 'destructive' });
    },
  });
}

/**
 * Fixar/arquivar são preferências da PRÓPRIA membership (policy
 * tcm_update_own_prefs + GRANT UPDATE (is_pinned, is_archived)). Só vai no
 * UPDATE o campo enviado; 0 linhas (RLS) vira erro, como no leave.
 */
export function useSetTeamMemberFlags() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, is_pinned, is_archived }: {
      conversationId: string;
      is_pinned?: boolean;
      is_archived?: boolean;
    }) => {
      if (!profile) throw new Error('Not authenticated');
      const patch: { is_pinned?: boolean; is_archived?: boolean } = {};
      if (is_pinned !== undefined) patch.is_pinned = is_pinned;
      if (is_archived !== undefined) patch.is_archived = is_archived;
      const { data, error } = await supabase
        .from('team_conversation_members')
        .update(patch)
        .eq('conversation_id', conversationId)
        .eq('profile_id', profile.id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error('membership_update_blocked');
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: queryKeys.inbox() }); },
    onError: () => { toast({ title: 'Erro ao atualizar a conversa', variant: 'destructive' }); },
  });
}

export function useTransferConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, newOwnerId }: { conversationId: string; newOwnerId: string }) => {
      // created_by nao e mais gravavel por DML (grant por coluna); a transferencia
      // canonica e a RPC, que exige owner/admin e alvo membro (TC-003).
      const { error } = await supabase.rpc('transfer_team_conversation_ownership', {
        p_conversation_id: conversationId,
        p_new_owner_id: newOwnerId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      toast({ title: 'Propriedade do grupo transferida com sucesso' });
    },
    onError: () => { toast({ title: 'Erro ao transferir grupo', variant: 'destructive' }); },
  });
}

/**
 * Códigos que a RPC `transfer_team_conversation_department` levanta no banco
 * (migration `20260929400000_team_chat_e45_transfer_conversation_department_rpc`).
 * Cada um tem a SUA mensagem: erro de permissão e erro de tipo de conversa são
 * coisas diferentes para quem está na tela — um só texto genérico esconde qual
 * deles aconteceu.
 */
const TRANSFER_DEPARTMENT_ERROR_TOASTS: Record<string, string> = {
  not_authenticated: 'Sessão expirada. Entre novamente para transferir o departamento',
  not_authorized: 'Sem permissão para transferir o departamento desta conversa',
  not_a_department_conversation: 'Esta conversa não é de departamento',
  conversation_not_found: 'Conversa não encontrada',
};

const TRANSFER_DEPARTMENT_FALLBACK_TOAST = 'Erro ao transferir o departamento da conversa';

export function useTransferConversationDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      conversationId,
      toDepartmentId,
    }: {
      conversationId: string;
      toDepartmentId: string;
    }) => {
      // Só a RPC muda o departamento: `department_id` não é gravável por DML e
      // quem autoriza (admin/supervisor + conversa de tipo `department`) é o banco.
      const { error } = await supabase.rpc('transfer_team_conversation_department', {
        p_conversation_id: conversationId,
        p_to_department_id: toDepartmentId,
      });
      if (error) throw error;
      return { conversationId, toDepartmentId };
    },
    onSuccess: () => {
      // `queryKeys.inbox()` é a raiz `['team-conversations']` — o inbox do Team
      // Chat É a lista de conversas da equipe (fonte única, ver README do módulo),
      // então uma invalidação cobre as duas.
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      toast({ title: 'Departamento da conversa alterado' });
    },
    onError: (error) => {
      const code = (error as { message?: string } | null)?.message ?? '';
      toast({
        title: TRANSFER_DEPARTMENT_ERROR_TOASTS[code] ?? TRANSFER_DEPARTMENT_FALLBACK_TOAST,
        variant: 'destructive',
      });
    },
  });
}

/**
 * Arquiva o grupo em vez de apagar: o DELETE em team_conversations levava, por
 * ON DELETE CASCADE, todas as mensagens, membros e reações — nenhuma interação
 * some. A RPC grava na trilha de auditoria e responde not_authorized para quem
 * não é criador nem admin/supervisor.
 */
export function useArchiveConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId }: { conversationId: string }) => {
      // O DELETE levava junto as mensagens de todos. Arquivar tira o grupo da lista e guarda o histórico.
      const { error } = await supabase.rpc('archive_team_conversation', { p_conversation_id: conversationId });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      toast({ title: 'Grupo arquivado', description: 'As mensagens continuam guardadas.' });
    },
    onError: (error: unknown) => {
      const semPermissao = (error as { message?: string } | null)?.message?.includes('not_authorized');
      toast({
        title: semPermissao ? 'Só quem criou o grupo, o dono dele ou um administrador pode arquivá-lo.' : 'Erro ao arquivar grupo',
        variant: 'destructive',
      });
    },
  });
}

/** Desfazer do arquivamento: a mesma RPC com `p_archived = false`. */
export function useUnarchiveConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId }: { conversationId: string }) => {
      const { error } = await supabase.rpc('archive_team_conversation', {
        p_conversation_id: conversationId,
        p_archived: false,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox() });
      toast({ title: 'Grupo desarquivado' });
    },
    onError: (error: unknown) => {
      const code = error instanceof Error ? error.message : (error as { message?: string } | null)?.message;
      const msg = code === 'not_authorized'
        ? 'Só quem criou o grupo ou um administrador pode desarquivá-lo.'
        : 'Erro ao desarquivar grupo';
      toast({ title: msg, variant: 'destructive' });
    },
  });
}

/**
 * Compat: o manifesto de contratos (`contratosModulo.test.ts`) exige este export.
 * O fluxo de exclusão de conversa passou a arquivar em vez de apagar.
 */
export const useDeleteConversation = useArchiveConversation;
