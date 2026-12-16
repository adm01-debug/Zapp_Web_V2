# public.tarefa_motivos_cancelamento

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
| 2 | `quadro_id` | `uuid` | sim |  |  |  |
| 3 | `motivo` | `text` | não |  |  |  |
| 4 | `posicao` | `integer` | não | `0` |  |  |
| 5 | `ativo` | `boolean` | não | `true` |  |  |
| 6 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_motivos_cancelamento_motivo_check | CHECK | `CHECK (length(btrim(motivo)) >= 1 AND length(btrim(motivo)) <= 80)` |  |  | sim |
| tarefa_motivos_cancelamento_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_motivos_cancelamento_quadro_id_fkey | FOREIGN KEY | `FOREIGN KEY (quadro_id) REFERENCES tarefa_quadros(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_motivos_cancelamento_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_motivos_cancelamento_pkey ON public.tarefa_motivos_cancelamento USING btree (id)` |
| tarefa_motivos_cancelamento_quadro_id_idx | btree | quadro_id | não | sim |  | `CREATE INDEX tarefa_motivos_cancelamento_quadro_id_idx ON public.tarefa_motivos_cancelamento USING btree (quadro_id)` |
| tarefa_motivos_cancelamento_uidx | btree |  | sim | sim |  | `CREATE UNIQUE INDEX tarefa_motivos_cancelamento_uidx ON public.tarefa_motivos_cancelamento USING btree (COALESCE(quadro_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(motivo)))` |


## Policies (RLS)

### `tarefa_motivos_cancelamento_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | ` CASE     WHEN (quadro_id IS NULL) THEN (tarefas_meu_colaborador_id() IS NOT NULL)     ELSE tarefas_pode_ver_quadro(quadro_id) END` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
