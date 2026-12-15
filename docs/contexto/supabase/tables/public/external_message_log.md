# public.external_message_log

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
| 2 | `request_id` | `text` | não |  |  |  |
| 3 | `project` | `text` | não |  |  |  |
| 4 | `audience` | `text` | não |  |  |  |
| 5 | `channel` | `text` | não | `'whatsapp'::text` |  |  |
| 6 | `recipient_ref` | `text` | não |  |  |  |
| 7 | `instance_id` | `text` | sim |  |  |  |
| 8 | `status` | `text` | não |  |  |  |
| 9 | `provider_message_id` | `text` | sim |  |  |  |
| 10 | `error_code` | `text` | sim |  |  |  |
| 11 | `metadata` | `jsonb` | sim |  |  |  |
| 12 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 13 | `completed_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| external_message_log_audience_check | CHECK | `CHECK (audience = ANY (ARRAY['collaborator'::text, 'group'::text]))` |  |  | sim |
| external_message_log_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| external_message_log_project_check | CHECK | `CHECK (project = ANY (ARRAY['promo_gifts'::text, 'promo_champions'::text, 'promo_zapp'::text, 'promo_supply'::text]))` |  |  | sim |
| external_message_log_request_recipient_key | UNIQUE | `UNIQUE (request_id, recipient_ref)` |  |  | sim |
| external_message_log_status_check | CHECK | `CHECK (status = ANY (ARRAY['sending'::text, 'sent'::text, 'failed'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| external_message_log_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX external_message_log_pkey ON public.external_message_log USING btree (id)` |
| external_message_log_project_created_idx | btree | project, created_at | não | sim |  | `CREATE INDEX external_message_log_project_created_idx ON public.external_message_log USING btree (project, created_at DESC)` |
| external_message_log_request_recipient_key | btree | request_id, recipient_ref | sim | sim |  | `CREATE UNIQUE INDEX external_message_log_request_recipient_key ON public.external_message_log USING btree (request_id, recipient_ref)` |
| external_message_log_status_idx | btree | status, created_at | não | sim | `(status <> 'sent'::text)` | `CREATE INDEX external_message_log_status_idx ON public.external_message_log USING btree (status, created_at DESC) WHERE (status <> 'sent'::text)` |


## Policies (RLS)

### `external_message_log_admin_read`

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
