# public.tarefa_config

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
| 1 | `chave` | `text` | não |  |  |  |
| 2 | `valor` | `jsonb` | não |  |  |  |
| 3 | `descricao` | `text` | sim |  |  |  |
| 4 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_config_chave_check | CHECK | `CHECK (chave ~ '^[a-z0-9_]+$'::text)` |  |  | sim |
| tarefa_config_pkey | PRIMARY KEY | `PRIMARY KEY (chave)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_config_pkey | btree | chave | sim | sim |  | `CREATE UNIQUE INDEX tarefa_config_pkey ON public.tarefa_config USING btree (chave)` |


## Policies (RLS)

### `tarefa_config_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(tarefas_meu_colaborador_id() IS NOT NULL)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
