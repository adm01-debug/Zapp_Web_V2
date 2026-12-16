# public.external_project_keys

> Chave por sistema para o canal externo do Zapp; so o hash sha256 fica guardado.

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
| 1 | `project` | `text` | não |  |  |  |
| 2 | `api_key_hash` | `text` | não |  |  | sha256 hex da chave enviada em x-cron-secret; a chave em claro nao existe no banco. |
| 3 | `active` | `boolean` | não | `true` |  |  |
| 4 | `note` | `text` | sim |  |  |  |
| 5 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| external_project_keys_api_key_hash_check | CHECK | `CHECK (api_key_hash ~ '^[0-9a-f]{64}$'::text)` |  |  | sim |
| external_project_keys_pkey | PRIMARY KEY | `PRIMARY KEY (project)` |  |  | sim |
| external_project_keys_project_fkey | FOREIGN KEY | `FOREIGN KEY (project) REFERENCES external_projects(slug) ON UPDATE CASCADE ON DELETE CASCADE` | CASCADE | CASCADE | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| external_project_keys_hash_key | btree | api_key_hash | sim | sim |  | `CREATE UNIQUE INDEX external_project_keys_hash_key ON public.external_project_keys USING btree (api_key_hash)` |
| external_project_keys_pkey | btree | project | sim | sim |  | `CREATE UNIQUE INDEX external_project_keys_pkey ON public.external_project_keys USING btree (project)` |


## Policies (RLS)

### `external_project_keys_admin_read`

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
