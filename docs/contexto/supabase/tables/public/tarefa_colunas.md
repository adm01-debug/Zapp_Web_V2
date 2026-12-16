# public.tarefa_colunas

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
| 2 | `quadro_id` | `uuid` | não |  |  |  |
| 3 | `nome` | `text` | não |  |  |  |
| 4 | `status` | `text` | não |  |  |  |
| 5 | `posicao` | `integer` | não | `0` |  |  |
| 6 | `limite_cartoes` | `integer` | sim |  |  |  |
| 7 | `ativo` | `boolean` | não | `true` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_colunas_limite_cartoes_check | CHECK | `CHECK (limite_cartoes IS NULL OR limite_cartoes > 0)` |  |  | sim |
| tarefa_colunas_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_colunas_quadro_id_fkey | FOREIGN KEY | `FOREIGN KEY (quadro_id) REFERENCES tarefa_quadros(id)` | NO ACTION | NO ACTION | sim |
| tarefa_colunas_status_check | CHECK | `CHECK (status = ANY (ARRAY['backlog'::text, 'todo'::text, 'doing'::text, 'waiting'::text, 'done'::text, 'cancelled'::text]))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.regras_tarefa | regras_tarefa_coluna_id_fkey | coluna_id | NO ACTION |
| public.tarefa_robos | tarefa_robos_coluna_id_fkey | coluna_id | NO ACTION |
| public.tarefas | tarefas_coluna_id_fkey | coluna_id | NO ACTION |
| public.tarefas | tarefas_coluna_retida_id_fkey | coluna_retida_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_colunas_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_colunas_pkey ON public.tarefa_colunas USING btree (id)` |
| tarefa_colunas_quadro_idx | btree | quadro_id, posicao | não | sim |  | `CREATE INDEX tarefa_colunas_quadro_idx ON public.tarefa_colunas USING btree (quadro_id, posicao)` |


## Policies (RLS)

### `tarefa_colunas_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `tarefas_pode_ver_quadro(quadro_id)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
