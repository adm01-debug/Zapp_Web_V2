# public.external_collaborators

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
| 3 | `email` | `text` | não |  |  |  |
| 4 | `full_name` | `text` | sim |  |  |  |
| 5 | `phone_e164` | `text` | sim |  |  |  |
| 6 | `wa_jid` | `text` | sim |  |  |  |
| 7 | `instance_id` | `text` | sim |  |  |  |
| 8 | `active` | `boolean` | não | `true` |  |  |
| 9 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 10 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| external_collaborators_phone_e164_check | CHECK | `CHECK (phone_e164 IS NULL OR phone_e164 ~ '^[0-9]{12,15}$'::text)` |  |  | sim |
| external_collaborators_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| external_collaborators_project_check | CHECK | `CHECK (project = ANY (ARRAY['promo_gifts'::text, 'promo_champions'::text, 'promo_zapp'::text, 'promo_supply'::text]))` |  |  | sim |
| external_collaborators_project_email_key | UNIQUE | `UNIQUE (project, email)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| external_collaborators_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX external_collaborators_pkey ON public.external_collaborators USING btree (id)` |
| external_collaborators_project_email_key | btree | project, email | sim | sim |  | `CREATE UNIQUE INDEX external_collaborators_project_email_key ON public.external_collaborators USING btree (project, email)` |


## Policies (RLS)

### `external_collaborators_admin_all`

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
