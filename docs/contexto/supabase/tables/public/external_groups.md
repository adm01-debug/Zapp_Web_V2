# public.external_groups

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
| 2 | `project` | `text` | não |  |  |  |
| 3 | `group_key` | `text` | não |  |  |  |
| 4 | `display_name` | `text` | não |  |  |  |
| 5 | `wa_jid` | `text` | não |  |  |  |
| 6 | `instance_id` | `text` | sim |  |  |  |
| 7 | `active` | `boolean` | não | `true` |  |  |
| 8 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 9 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| external_groups_jid_is_group | CHECK | `CHECK (wa_jid ~~ '%@g.us'::text)` |  |  | sim |
| external_groups_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| external_groups_project_check | CHECK | `CHECK (project = ANY (ARRAY['promo_gifts'::text, 'promo_champions'::text, 'promo_zapp'::text, 'promo_supply'::text]))` |  |  | sim |
| external_groups_project_key_key | UNIQUE | `UNIQUE (project, group_key)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| external_groups_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX external_groups_pkey ON public.external_groups USING btree (id)` |
| external_groups_project_key_key | btree | project, group_key | sim | sim |  | `CREATE UNIQUE INDEX external_groups_project_key_key ON public.external_groups USING btree (project, group_key)` |


## Policies (RLS)

### `external_groups_admin_all`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK | `is_admin_or_supervisor(auth.uid())` |


## Triggers

_nenhum_


## Grants

_nenhum_
