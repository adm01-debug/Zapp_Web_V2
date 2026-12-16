# public.tarefa_robo_passos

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
| 1 | `id` | `bigint` | não |  | a |  |
| 2 | `execucao_id` | `uuid` | não |  |  |  |
| 3 | `tentativa` | `integer` | não |  |  |  |
| 4 | `ordem` | `integer` | não |  |  |  |
| 5 | `acao` | `text` | sim |  |  |  |
| 6 | `status` | `text` | não |  |  |  |
| 7 | `detalhe` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 8 | `erro` | `text` | sim |  |  |  |
| 9 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_robo_passos_execucao_id_fkey | FOREIGN KEY | `FOREIGN KEY (execucao_id) REFERENCES tarefa_robo_execucoes(id)` | NO ACTION | NO ACTION | sim |
| tarefa_robo_passos_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_robo_passos_status_check | CHECK | `CHECK (status = ANY (ARRAY['ok'::text, 'pulado'::text, 'sem_destino'::text, 'erro'::text, 'desfeito'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_robo_passos_execucao_idx | btree | execucao_id, tentativa, ordem | não | sim |  | `CREATE INDEX tarefa_robo_passos_execucao_idx ON public.tarefa_robo_passos USING btree (execucao_id, tentativa, ordem)` |
| tarefa_robo_passos_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_robo_passos_pkey ON public.tarefa_robo_passos USING btree (id)` |


## Policies (RLS)

### `tarefa_robo_passos_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM tarefa_robo_execucoes e   WHERE (e.id = tarefa_robo_passos.execucao_id)))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
