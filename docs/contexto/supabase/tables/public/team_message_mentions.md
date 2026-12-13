# public.team_message_mentions

> TC-79/F-86: quem foi mencionado em cada mensagem do Team Chat (append-only; a cascata leva consigo a mensagem excluída).

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 1 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `message_id` | `uuid` | não |  |  |  |
| 3 | `conversation_id` | `uuid` | não |  |  |  |
| 4 | `mentioned_profile_id` | `uuid` | não |  |  |  |
| 5 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| team_message_mentions_conversation_id_fkey | FOREIGN KEY | `FOREIGN KEY (conversation_id) REFERENCES team_conversations(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| team_message_mentions_mentioned_profile_id_fkey | FOREIGN KEY | `FOREIGN KEY (mentioned_profile_id) REFERENCES profiles(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| team_message_mentions_message_id_fkey | FOREIGN KEY | `FOREIGN KEY (message_id) REFERENCES team_messages(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| team_message_mentions_message_id_mentioned_profile_id_key | UNIQUE | `UNIQUE (message_id, mentioned_profile_id)` |  |  | sim |
| team_message_mentions_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| team_message_mentions_message_id_mentioned_profile_id_key | btree | message_id, mentioned_profile_id | sim | sim |  | `CREATE UNIQUE INDEX team_message_mentions_message_id_mentioned_profile_id_key ON public.team_message_mentions USING btree (message_id, mentioned_profile_id)` |
| team_message_mentions_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX team_message_mentions_pkey ON public.team_message_mentions USING btree (id)` |
| team_message_mentions_profile_idx | btree | mentioned_profile_id, created_at | não | sim |  | `CREATE INDEX team_message_mentions_profile_idx ON public.team_message_mentions USING btree (mentioned_profile_id, created_at DESC)` |


## Policies (RLS)

### `team_message_mentions_membro_ou_mencionado`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((EXISTS ( SELECT 1    FROM (team_conversation_members m      JOIN profiles p ON ((p.id = m.profile_id)))   WHERE ((m.conversation_id = team_message_mentions.conversation_id) AND (p.user_id = auth.uid())))) OR (EXISTS ( SELECT 1    FROM profiles p2   WHERE ((p2.id = team_message_mentions.mentioned_profile_id) AND (p2.user_id = auth.uid())))) OR is_admin_or_supervisor(auth.uid()))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
