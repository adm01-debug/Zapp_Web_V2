# public.acesso_papeis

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
| 2 | `colaborador_id` | `uuid` | não |  |  |  |
| 3 | `sistema` | `text` | não |  |  |  |
| 4 | `papel` | `text` | não |  |  |  |
| 5 | `ativo` | `boolean` | não | `true` |  |  |
| 6 | `desde` | `timestamp with time zone` | sim |  |  |  |
| 7 | `valido_ate` | `timestamp with time zone` | sim |  |  |  |
| 8 | `origem_evento_id` | `uuid` | sim |  |  |  |
| 9 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| acesso_papeis_colaborador_id_sistema_papel_key | UNIQUE | `UNIQUE (colaborador_id, sistema, papel)` |  |  | sim |
| acesso_papeis_papel_check | CHECK | `CHECK (length(btrim(papel)) >= 1 AND length(btrim(papel)) <= 120)` |  |  | sim |
| acesso_papeis_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| acesso_papeis_colaborador_id_sistema_papel_key | btree | colaborador_id, sistema, papel | sim | sim |  | `CREATE UNIQUE INDEX acesso_papeis_colaborador_id_sistema_papel_key ON public.acesso_papeis USING btree (colaborador_id, sistema, papel)` |
| acesso_papeis_papel_idx | btree | papel | não | sim | `ativo` | `CREATE INDEX acesso_papeis_papel_idx ON public.acesso_papeis USING btree (papel) WHERE ativo` |
| acesso_papeis_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX acesso_papeis_pkey ON public.acesso_papeis USING btree (id)` |


## Policies (RLS)

### `acesso_papeis_ler_proprio`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(colaborador_id = tarefas_meu_colaborador_id())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
