# public.automation_tag_events

> [RLS-sem-policy: intencional] Etiqueta posta por pessoa a espera da automacao. So o gatilho de contacts e run_automation_tag_events.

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
| 2 | `contact_id` | `uuid` | não |  |  |  |
| 3 | `tag` | `text` | não |  |  |  |
| 4 | `requested_by` | `uuid` | sim |  |  |  |
| 5 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `processed_at` | `timestamp with time zone` | sim |  |  |  |
| 7 | `error` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| automation_tag_events_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| automation_tag_events_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| automation_tag_events_requested_by_fkey | FOREIGN KEY | `FOREIGN KEY (requested_by) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| automation_tag_events_contact_id_idx | btree | contact_id | não | sim |  | `CREATE INDEX automation_tag_events_contact_id_idx ON public.automation_tag_events USING btree (contact_id)` |
| automation_tag_events_pendentes_idx | btree | created_at | não | sim | `(processed_at IS NULL)` | `CREATE INDEX automation_tag_events_pendentes_idx ON public.automation_tag_events USING btree (created_at) WHERE (processed_at IS NULL)` |
| automation_tag_events_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX automation_tag_events_pkey ON public.automation_tag_events USING btree (id)` |
| automation_tag_events_requested_by_idx | btree | requested_by | não | sim |  | `CREATE INDEX automation_tag_events_requested_by_idx ON public.automation_tag_events USING btree (requested_by)` |


## Policies (RLS)

### `automation_tag_events_deny_clientes`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | anon, authenticated |
| USING | `false` |
| WITH CHECK | `false` |


## Triggers

_nenhum_


## Grants

_nenhum_
