# public.tarefa_times_dp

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
| 1 | `dp_departamento` | `text` | não |  |  |  |
| 2 | `time_id` | `text` | não |  |  |  |
| 3 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_times_dp_dp_departamento_check | CHECK | `CHECK (length(btrim(dp_departamento)) > 0)` |  |  | sim |
| tarefa_times_dp_pkey | PRIMARY KEY | `PRIMARY KEY (dp_departamento)` |  |  | sim |
| tarefa_times_dp_time_id_check | CHECK | `CHECK (length(btrim(time_id)) > 0)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_times_dp_pkey | btree | dp_departamento | sim | sim |  | `CREATE UNIQUE INDEX tarefa_times_dp_pkey ON public.tarefa_times_dp USING btree (dp_departamento)` |


## Policies (RLS)

### `tarefa_times_dp_ler`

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
