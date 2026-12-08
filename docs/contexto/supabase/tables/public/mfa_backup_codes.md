# public.mfa_backup_codes

> L-39: codigos de backup do 2FA (bcrypt). Acesso somente pelas RPCs mfa_gerar_codigos_backup / mfa_consumir_codigo_backup / mfa_backup_restantes.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `user_id` | `uuid` | não |  |  |  |
| 3 | `code_hash` | `text` | não |  |  |  |
| 4 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 5 | `used_at` | `timestamp with time zone` | sim |  |  |  |
| 6 | `revoked_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| mfa_backup_codes_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| mfa_backup_codes_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_mfa_backup_codes_pendentes | btree | user_id | não | sim | `((used_at IS NULL) AND (revoked_at IS NULL))` | `CREATE INDEX idx_mfa_backup_codes_pendentes ON public.mfa_backup_codes USING btree (user_id) WHERE ((used_at IS NULL) AND (revoked_at IS NULL))` |
| mfa_backup_codes_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX mfa_backup_codes_pkey ON public.mfa_backup_codes USING btree (id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
