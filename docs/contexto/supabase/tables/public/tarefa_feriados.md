# public.tarefa_feriados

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
| 1 | `data` | `date` | não |  |  |  |
| 2 | `nome` | `text` | sim |  |  |  |
| 3 | `origem` | `text` | sim |  |  |  |
| 4 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 5 | `uf` | `text` | sim |  |  |  |
| 6 | `cidade` | `text` | sim |  |  |  |
| 7 | `dp_feriado_id` | `text` | sim |  |  |  |
| 8 | `removido_em` | `timestamp with time zone` | sim |  |  |  |
| 9 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_feriados_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_feriados_data_ativos_idx | btree | data | não | sim | `(removido_em IS NULL)` | `CREATE INDEX tarefa_feriados_data_ativos_idx ON public.tarefa_feriados USING btree (data) WHERE (removido_em IS NULL)` |
| tarefa_feriados_dp_feriado_id_uk | btree | dp_feriado_id | sim | sim | `(dp_feriado_id IS NOT NULL)` | `CREATE UNIQUE INDEX tarefa_feriados_dp_feriado_id_uk ON public.tarefa_feriados USING btree (dp_feriado_id) WHERE (dp_feriado_id IS NOT NULL)` |
| tarefa_feriados_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_feriados_pkey ON public.tarefa_feriados USING btree (id)` |
| tarefa_feriados_sem_id_uk | btree | data | sim | sim | `(dp_feriado_id IS NULL)` | `CREATE UNIQUE INDEX tarefa_feriados_sem_id_uk ON public.tarefa_feriados USING btree (data, COALESCE(lower(btrim(uf)), ''::text), COALESCE(lower(btrim(cidade)), ''::text)) WHERE (dp_feriado_id IS NULL)` |


## Policies (RLS)

### `tarefa_feriados_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(removido_em IS NULL)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
