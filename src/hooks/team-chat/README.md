# Team Chat — contratos do front (`src/hooks/team-chat`)

Este README é o contrato do módulo: o que cada hook assina no realtime, de onde
cada um lê os dados, quais chaves de cache existem e qual vocabulário a auditoria
usa. Ele é verificado por teste (`__tests__/contratosModulo.test.ts`) — todo nome
citado aqui tem de existir no código ou em `src/integrations/supabase/types.ts`.
Nome novo no README sem correspondente no código deixa o teste VERMELHO.

## Canais realtime

Cada canal é do canal de conversa: o nome carrega o id da conversa
(`<área>-<conversationId>`), então duas conversas nunca compartilham assinatura e
o `supabase.removeChannel(channel)` da desmontagem não derruba o canal de outra.
Os canais de dados (`postgres_changes`) só revalidam cache — nunca montam estado
a partir do payload. `useTeamTyping` fala por `broadcast` (`typing`) e
`useTeamPresence` por `presence` (chave = id do usuário).
A publicação realtime do banco tem `team_messages`, `team_message_reactions`,
`team_message_receipts` e `team_conversation_members`; `team_conversations` fica
fora (o `updated_at` é atualizado pelas mutações do próprio módulo).

## Fonte de dados por hook

Tipo: `tabela` = `.from('<nome>')`, `rpc` = `.rpc('<nome>')`,
`canal` = nome do canal do Supabase Realtime, `storage` = bucket do Supabase
Storage.

| Hook                               | Arquivo                      | Tipo    | Nome                                   |
| ---------------------------------- | ---------------------------- | ------- | -------------------------------------- |
| `useTeamConversations`             | `useTeamConversations.ts`    | rpc     | `get_team_inbox`                       |
| `useTeamConversations`             | `useTeamConversations.ts`    | tabela  | `team_conversation_members`            |
| `useTeamConversations`             | `useTeamConversations.ts`    | tabela  | `team_conversations`                   |
| `useTeamConversations`             | `useTeamConversations.ts`    | canal   | `team-chat-updates`                    |
| `useTeamUnreadTotal`               | `useTeamUnreadTotal.ts`      | rpc     | `get_team_inbox`                       |
| `useTeamMessages`                  | `useTeamMessages.ts`         | rpc     | `get_team_messages_page`               |
| `useTeamMessages`                  | `useTeamMessages.ts`         | rpc     | `mark_team_conversation_read`          |
| `useTeamMessages`                  | `useTeamMessages.ts`         | canal   | `team-messages-<conversationId>`       |
| `useTeamReadState`                 | `useTeamReadState.ts`        | tabela  | `team_message_read_state`              |
| `useTeamReadState`                 | `useTeamReadState.ts`        | canal   | `team-read-state-<conversationId>`     |
| `useTeamMessageReactions`          | `useTeamMessageReactions.ts` | tabela  | `team_message_reactions`               |
| `useTeamMessageReactions`          | `useTeamMessageReactions.ts` | rpc     | `toggle_team_reaction`                 |
| `useTeamMessageReactions`          | `useTeamMessageReactions.ts` | canal   | `team-reactions-<conversationId>`      |
| `useSendTeamMessage`               | `useTeamChatMutations.ts`    | tabela  | `team_messages`                        |
| `useSendTeamMessage`               | `useTeamChatMutations.ts`    | tabela  | `team_conversations`                   |
| `useDeleteTeamMessage`             | `useTeamChatMutations.ts`    | tabela  | `team_messages`                        |
| `useEditTeamMessage`               | `useTeamChatMutations.ts`    | tabela  | `team_messages`                        |
| `useCreateTeamConversation`        | `useTeamChatMutations.ts`    | tabela  | `team_conversations`                   |
| `useCreateTeamConversation`        | `useTeamChatMutations.ts`    | rpc     | `find_or_create_direct_conversation`   |
| `useCreateTeamConversation`        | `useTeamChatMutations.ts`    | rpc     | `create_team_group_conversation`       |
| `useToggleMuteConversation`        | `useTeamChatMutations.ts`    | rpc     | `set_team_member_pref`                 |
| `useRenameConversation`            | `useTeamChatMutations.ts`    | tabela  | `team_conversations`                   |
| `useRemoveConversationMember`      | `useTeamChatMutations.ts`    | rpc     | `remove_team_member`                   |
| `useLeaveConversation`             | `useTeamChatMutations.ts`    | rpc     | `leave_team_group`                     |
| `useTransferConversation`          | `useTeamChatMutations.ts`    | rpc     | `transfer_team_conversation_ownership` |
| `useTransferConversationDepartment` | `useTeamChatMutations.ts`   | rpc     | `transfer_team_conversation_department` |
| `useArchiveConversation`           | `useTeamChatMutations.ts`    | rpc     | `archive_team_conversation`            |
| `useAddConversationMembers`        | `useTeamChatMembers.ts`      | tabela  | `team_conversation_members`            |
| `useTeamMemberDetails`             | `useTeamMemberDetails.ts`    | rpc     | `get_team_birthdays`                   |
| `useTeamPerformance`               | `useTeamPerformance.ts`      | tabela  | `team_messages`                        |
| `useParticipantStats`              | `useParticipantStats.ts`     | tabela  | `team_messages`                        |
| `useActiveDepartments`             | `useActiveDepartments.ts`    | tabela  | `departments`                          |
| `useTeamTyping`                    | `useTeamTyping.ts`           | canal   | `team-typing-<conversationId>`         |
| `useTeamPresence`                  | `useTeamPresence.ts`         | canal   | `team-presence-<conversationId>`       |
| `useDepartmentProfiles`            | `useDepartmentManagement.ts` | rpc     | `get_team_profiles`                    |
| `useDepartmentAuditLogs`           | `useDepartmentManagement.ts` | tabela  | `department_audit_logs`                |
| `useDepartmentInvites`             | `useDepartmentManagement.ts` | tabela  | `department_invitations`               |
| `useCreateDepartmentInvite`        | `useDepartmentManagement.ts` | rpc     | `create_department_invite`             |
| `useDeleteDepartmentInvite`        | `useDepartmentManagement.ts` | rpc     | `revoke_department_invite`             |
| `useAddDepartmentMember`           | `useDepartmentManagement.ts` | rpc     | `add_department_member`                |
| `useRemoveDepartmentMember`        | `useDepartmentManagement.ts` | rpc     | `remove_department_member`             |
| `useDepartmentWhatsAppCredentials` | `useDepartmentManagement.ts` | rpc     | `get_department_whatsapp_config`       |
| `uploadTeamMedia`                  | `uploadTeamMedia.ts`         | storage | `team-chat-files`                      |

Eventos assinados nos canais de dados: `useTeamConversations` escuta `*` em
`team_messages` e em `team_conversation_members` e `UPDATE` em
`team_message_receipts` — o desenho é "qualquer coisa muda o inbox";
`useTeamMessages` escuta `*` em `team_messages` com
`filter: conversation_id=eq.<conversationId>`; `useTeamReadState` escuta `*` em
`team_message_receipts` (sem filtro, como `useTeamConversations`) e revalida só a
chave da conversa aberta — é o que faz o tick de "entregue/lido" mudar ao vivo;
`useTeamMessageReactions` escuta
`*` em `team_message_reactions` com o mesmo filtro. O badge de não lidas do
módulo (`useTeamUnreadTotal`) tem duas fontes: com o Team Chat aberto (a query do
inbox tem observer) soma o `unread_count` do inbox em cache, sem consulta nova;
com o módulo fechado usa a query própria `queryKeys.unreadTotal(profileId)`
(soma de `get_team_inbox`) e escuta, via `useSupabaseRealtime`, `INSERT`/`DELETE`
em `team_messages` (canal `team-unread-total-messages`) e `*` em
`team_conversation_members` (canal `team-unread-total-members`, pega o
`last_read_at` do mark-read), com debounce de 500 ms. Ao fechar o Team Chat a
chave própria recebe a soma do inbox e é invalidada (reconta pela RPC, sem
depender do `staleTime`). O mark-read de `useTeamMessages` também invalida essa chave.

## Fábricas de chave (`queryKeys.ts`)

Chave literal não entra neste módulo: toda `queryKey` e toda
`invalidateQueries` saem daqui, para que a chave que o hook registra e a chave
que a mutação revalida sejam a MESMA string. A invalidação é por prefixo, então
a fábrica sem argumento devolve a raiz (não um `undefined` no lugar do id):

- `queryKeys.inbox()` — raiz `['team-conversations']`, alcança o inbox de
  qualquer perfil; `queryKeys.inbox(profileId)` é a chave da query.
- `queryKeys.unreadTotal(profileId)` — total do badge "Teams" com o módulo
  fechado (`useTeamUnreadTotal`); separada do inbox de propósito.
- `queryKeys.messages(conversationId)`
- `queryKeys.mentions()` — raiz `['team-mentions']`; `queryKeys.mentions(profileId)` é a chave da
  query de `useTeamMentions` (menções ao próprio perfil, tabela `team_message_mentions`)
- `queryKeys.readState(conversationId, idsKey)` — estado de leitura das mensagens
  próprias (view `team_message_read_state`); a raiz (sem `idsKey`) é o prefixo
  que a revalidação do realtime usa.
- `queryKeys.reactions(conversationId)`
- `queryKeys.members(conversationId, memberIds)` — o último elemento é
  `memberIds.join(',')`, como na chave histórica.
- `queryKeys.memberProfile(profileId)`
- `queryKeys.mentions(profileId)` — menções ao próprio perfil
  (`team_message_mentions`, TC-79); a raiz `['team-mentions']` é o prefixo que a
  invalidação usa para alcançar qualquer perfil.
- `queryKeys.teamBirthdays()` — aniversários da equipe (RPC `get_team_birthdays`): a
  RPC devolve a lista inteira de perfis ativos com dia/mês (nunca o ano), então a
  conversa — direta ou grupo — filtra o que já veio em cache.
- `queryKeys.performance(conversationId)`
- `queryKeys.participantStats(conversationId)`
- `queryKeys.departments.list()`
- `queryKeys.departments.managers(departmentId)` — quem administra o departamento
  (tabela `department_managers`, TC-005/F47).
- `queryKeys.departments.members()` — mesma chave de `useDepartmentProfiles`
  (o id do departamento NÃO entra: a RPC `get_team_profiles` devolve a lista
  inteira e o cache é um só).
- `queryKeys.departments.invites(departmentId)`
- `queryKeys.departments.audit(departmentId)`
- `queryKeys.departments.whatsapp(departmentId)`
- `queryKeys.departments.whatsappConexao(instanceId)`
- `queryKeys.departments.managers(departmentId)` — TC-005/F47: quem administra o
  departamento (a RLS libera a linha do próprio gestor e todas ao admin global).

## Upload de mídia

Bucket privado `team-chat-files`. O caminho canônico é
`<profile_id>/<conversation_id>/<uuid>.<ext>` (uuid por
`createStorageObjectId`, extensão saneada por `sanitizeExtension`), montado
apenas por `buildTeamMediaPath`. Sem `getPublicUrl`: a mensagem persiste
`media_bucket`/`media_path` e o consumo passa por URL assinada
(`useResolvedStorageUrl`).

## Tipos derivados (`teamChatTypes.ts`)

Os tipos de linha saem de `types.ts` em vez de serem escritos à mão:
`TeamConversationRow`, `TeamConversationMemberRow`, `TeamMessageRow`,
`TeamMessageReactionRow`, `TeamInboxRow`, `TeamMessagePageRow`,
`TeamConversationType`, `TeamMemberRole`.

## Vocabulário de auditoria

`DEPARTMENT_AUDIT_ACTIONS` = verbos aceitos pelo CHECK
`department_audit_logs_action_check` no banco (última migration que o define):

`accept_invite`, `create_invite`, `join_department`, `leave_department`,
`remove_member`, `update_settings`, `delete_department`, `create_department`,
`update_role`, `kick_member`, `create_group`, `delete_group`,
`whatsapp_updated`, `access_requested`, `invite_created`, `invite_revoked`,
`invite_accepted`, `member_added`, `member_removed`, `department_transferred`,
`add_member`, `delete_invite`.

## Pendências conhecidas (não são convenção)

- `src/components/team-chat/TransferConversationDialog.tsx` ainda usa a chave
  literal `['transfer-dialog-members', ...]` — arquivo da área de componentes,
  fora deste módulo.
- Nenhuma gravação direta em `department_audit_logs` sobrou nos hooks: inclusão, remoção,
  criação e exclusão de convite e WhatsApp passam por RPC `security definer` que decide a
  permissão e grava a auditoria (`20261214120000_team_chat_membros_e_convite_rpc.sql`). O `INSERT`
  de `authenticated` segue revogado de propósito (20260928530000).
