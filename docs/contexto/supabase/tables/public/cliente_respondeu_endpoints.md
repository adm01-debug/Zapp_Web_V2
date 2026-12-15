# public.cliente_respondeu_endpoints

> Consumidores de cliente.respondeu v1. Cada linha = um sistema (champions, gifts, ...). O segredo e o NOME de um item do Vault, nunca o valor. Ativar = inserir a linha.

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
| 2 | `sistema` | `text` | não |  |  |  |
| 3 | `url` | `text` | não |  |  |  |
| 4 | `segredo_vault_nome` | `text` | não |  |  |  |
| 5 | `ativo` | `boolean` | não | `true` |  |  |
| 6 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| cliente_respondeu_endpoints_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| cliente_respondeu_endpoints_sistema_check | CHECK | `CHECK (sistema ~ '^[a-z][a-z0-9_-]{1,40}$'::text)` |  |  | sim |
| cliente_respondeu_endpoints_sistema_key | UNIQUE | `UNIQUE (sistema)` |  |  | sim |
| cliente_respondeu_endpoints_url_check | CHECK | `CHECK (url ~ '^https://'::text)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| cliente_respondeu_endpoints_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX cliente_respondeu_endpoints_pkey ON public.cliente_respondeu_endpoints USING btree (id)` |
| cliente_respondeu_endpoints_sistema_key | btree | sistema | sim | sim |  | `CREATE UNIQUE INDEX cliente_respondeu_endpoints_sistema_key ON public.cliente_respondeu_endpoints USING btree (sistema)` |


## Policies (RLS)

### `cliente_respondeu_endpoints_service_role`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |


## Triggers

_nenhum_


## Grants

_nenhum_
