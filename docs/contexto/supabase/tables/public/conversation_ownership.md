# public.conversation_ownership

> IA-108: quem responde a conversa (atendente ou bot) e até quando. Posse vencida = livre.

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
| 1 | `contact_id` | `uuid` | não |  |  |  |
| 2 | `whatsapp_connection_id` | `uuid` | não |  |  |  |
| 3 | `owner_kind` | `text` | não |  |  |  |
| 4 | `owner_user_id` | `uuid` | sim |  |  |  |
| 5 | `held_until` | `timestamp with time zone` | não |  |  |  |
| 6 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| conversation_ownership_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| conversation_ownership_owner_kind_check | CHECK | `CHECK (owner_kind = ANY (ARRAY['agent'::text, 'bot'::text]))` |  |  | sim |
| conversation_ownership_owner_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (owner_user_id) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| conversation_ownership_pkey | PRIMARY KEY | `PRIMARY KEY (contact_id, whatsapp_connection_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| conversation_ownership_pkey | btree | contact_id, whatsapp_connection_id | sim | sim |  | `CREATE UNIQUE INDEX conversation_ownership_pkey ON public.conversation_ownership USING btree (contact_id, whatsapp_connection_id)` |


## Policies (RLS)

### `conversation_ownership_select_staff`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
