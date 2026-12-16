# public.tarefa_checklist

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `tarefa_id` | `uuid` | não |  |  |  |
| 3 | `item` | `text` | não |  |  |  |
| 4 | `obrigatorio` | `boolean` | não | `false` |  |  |
| 5 | `posicao` | `integer` | não | `0` |  |  |
| 6 | `feito` | `boolean` | não | `false` |  |  |
| 7 | `feito_por_id` | `uuid` | sim |  |  |  |
| 8 | `feito_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_checklist_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_checklist_tarefa_id_fkey | FOREIGN KEY | `FOREIGN KEY (tarefa_id) REFERENCES tarefas(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_checklist_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_checklist_pkey ON public.tarefa_checklist USING btree (id)` |
| tarefa_checklist_tarefa_idx | btree | tarefa_id, posicao | não | sim |  | `CREATE INDEX tarefa_checklist_tarefa_idx ON public.tarefa_checklist USING btree (tarefa_id, posicao)` |


## Policies (RLS)

### `tarefa_checklist_criar`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `tarefas_pode_na_tarefa('editar'::text, tarefa_id)` |

### `tarefa_checklist_editar`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `tarefas_pode_na_tarefa('editar'::text, tarefa_id)` |
| WITH CHECK | `(tarefas_pode_na_tarefa('editar'::text, tarefa_id) AND ((feito_por_id IS NULL) OR (feito_por_id = tarefas_meu_colaborador_id())))` |

### `tarefa_checklist_ler`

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
