# public.external_channel_routing

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `project` | `text` | não |  |  |  |
| 3 | `audience` | `text` | não |  |  |  |
| 4 | `instance_id` | `text` | não |  |  |  |
| 5 | `enabled` | `boolean` | não | `true` |  |  |
| 6 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| external_channel_routing_audience_check | CHECK | `CHECK (audience = ANY (ARRAY['collaborator'::text, 'group'::text]))` |  |  | sim |
| external_channel_routing_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| external_channel_routing_project_audience_key | UNIQUE | `UNIQUE (project, audience)` |  |  | sim |
| external_channel_routing_project_fk | FOREIGN KEY | `FOREIGN KEY (project) REFERENCES external_projects(slug) ON UPDATE CASCADE ON DELETE RESTRICT` | RESTRICT | CASCADE | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| external_channel_routing_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX external_channel_routing_pkey ON public.external_channel_routing USING btree (id)` |
| external_channel_routing_project_audience_key | btree | project, audience | sim | sim |  | `CREATE UNIQUE INDEX external_channel_routing_project_audience_key ON public.external_channel_routing USING btree (project, audience)` |


## Policies (RLS)

### `external_channel_routing_admin_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_admin_or_supervisor(auth.uid())` |

### `external_channel_routing_admin_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK |  |

### `external_channel_routing_admin_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK | `is_admin_or_supervisor(auth.uid())` |


## Triggers

_nenhum_


## Grants

_nenhum_
