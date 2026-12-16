# public.acesso_usuario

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
| 1 | `colaborador_id` | `uuid` | não |  |  |  |
| 2 | `auth_user_id` | `uuid` | sim |  |  |  |
| 3 | `email` | `text` | não |  |  |  |
| 4 | `ativo` | `boolean` | não | `true` |  |  |
| 5 | `valido_ate` | `timestamp with time zone` | sim |  |  |  |
| 6 | `departamento_id` | `text` | sim |  |  |  |
| 7 | `chefe_id` | `uuid` | sim |  |  |  |
| 8 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 9 | `cargo_id` | `text` | sim |  |  |  |
| 10 | `situacao` | `text` | sim |  |  |  |
| 11 | `dp_atualizado_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| acesso_usuario_auth_user_id_key | UNIQUE | `UNIQUE (auth_user_id)` |  |  | sim |
| acesso_usuario_pkey | PRIMARY KEY | `PRIMARY KEY (colaborador_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| acesso_usuario_auth_user_id_key | btree | auth_user_id | sim | sim |  | `CREATE UNIQUE INDEX acesso_usuario_auth_user_id_key ON public.acesso_usuario USING btree (auth_user_id)` |
| acesso_usuario_chefe_idx | btree | chefe_id | não | sim |  | `CREATE INDEX acesso_usuario_chefe_idx ON public.acesso_usuario USING btree (chefe_id)` |
| acesso_usuario_departamento_idx | btree | departamento_id | não | sim |  | `CREATE INDEX acesso_usuario_departamento_idx ON public.acesso_usuario USING btree (departamento_id)` |
| acesso_usuario_pkey | btree | colaborador_id | sim | sim |  | `CREATE UNIQUE INDEX acesso_usuario_pkey ON public.acesso_usuario USING btree (colaborador_id)` |


## Policies (RLS)

### `acesso_usuario_ler_proprio`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(auth_user_id = auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
