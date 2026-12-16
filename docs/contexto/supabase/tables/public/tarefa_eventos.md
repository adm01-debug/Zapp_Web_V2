# public.tarefa_eventos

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
| 1 | `seq` | `bigint` | não |  | a |  |
| 2 | `tarefa_id` | `uuid` | não |  |  |  |
| 3 | `tipo` | `text` | não |  |  |  |
| 4 | `versao` | `bigint` | não |  |  |  |
| 5 | `autor_id` | `uuid` | sim |  |  |  |
| 6 | `dados` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 7 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_eventos_pkey | PRIMARY KEY | `PRIMARY KEY (seq)` |  |  | sim |
| tarefa_eventos_tarefa_id_fkey | FOREIGN KEY | `FOREIGN KEY (tarefa_id) REFERENCES tarefas(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_eventos_pkey | btree | seq | sim | sim |  | `CREATE UNIQUE INDEX tarefa_eventos_pkey ON public.tarefa_eventos USING btree (seq)` |
| tarefa_eventos_tarefa_idx | btree | tarefa_id, seq | não | sim |  | `CREATE INDEX tarefa_eventos_tarefa_idx ON public.tarefa_eventos USING btree (tarefa_id, seq)` |


## Policies (RLS)

### `tarefa_eventos_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `tarefas_pode_na_tarefa('ler'::text, tarefa_id)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
