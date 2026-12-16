# public.tarefa_robo_versoes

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
| 1 | `robo_id` | `uuid` | não |  |  |  |
| 2 | `versao` | `integer` | não |  |  |  |
| 3 | `dados` | `jsonb` | não |  |  |  |
| 4 | `gravado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_robo_versoes_pkey | PRIMARY KEY | `PRIMARY KEY (robo_id, versao)` |  |  | sim |
| tarefa_robo_versoes_robo_id_fkey | FOREIGN KEY | `FOREIGN KEY (robo_id) REFERENCES tarefa_robos(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_robo_versoes_pkey | btree | robo_id, versao | sim | sim |  | `CREATE UNIQUE INDEX tarefa_robo_versoes_pkey ON public.tarefa_robo_versoes USING btree (robo_id, versao)` |


## Policies (RLS)

### `tarefa_robo_versoes_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM tarefa_robos r   WHERE (r.id = tarefa_robo_versoes.robo_id)))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
