# public.tarefa_robo_execucoes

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
| 2 | `robo_id` | `uuid` | não |  |  |  |
| 3 | `robo_versao` | `integer` | não |  |  |  |
| 4 | `tarefa_id` | `uuid` | não |  |  |  |
| 5 | `gatilho` | `text` | não |  |  |  |
| 6 | `chave_unica` | `text` | não |  |  |  |
| 7 | `profundidade` | `integer` | não | `1` |  |  |
| 8 | `status` | `text` | não | `'pendente'::text` |  |  |
| 9 | `tentativas` | `integer` | não | `0` |  |  |
| 10 | `proxima_em` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `ultimo_erro` | `text` | sim |  |  |  |
| 12 | `dados` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 13 | `tarefa_alerta_id` | `uuid` | sim |  |  |  |
| 14 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 15 | `terminada_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_robo_execucoes_chave_unica_key | UNIQUE | `UNIQUE (chave_unica)` |  |  | sim |
| tarefa_robo_execucoes_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_robo_execucoes_robo_id_fkey | FOREIGN KEY | `FOREIGN KEY (robo_id) REFERENCES tarefa_robos(id)` | NO ACTION | NO ACTION | sim |
| tarefa_robo_execucoes_status_check | CHECK | `CHECK (status = ANY (ARRAY['pendente'::text, 'ok'::text, 'erro'::text, 'morta'::text, 'ignorada'::text]))` |  |  | sim |
| tarefa_robo_execucoes_tarefa_alerta_id_fkey | FOREIGN KEY | `FOREIGN KEY (tarefa_alerta_id) REFERENCES tarefas(id)` | NO ACTION | NO ACTION | sim |
| tarefa_robo_execucoes_tarefa_id_fkey | FOREIGN KEY | `FOREIGN KEY (tarefa_id) REFERENCES tarefas(id)` | NO ACTION | NO ACTION | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.tarefa_robo_passos | tarefa_robo_passos_execucao_id_fkey | execucao_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_robo_execucoes_chave_unica_key | btree | chave_unica | sim | sim |  | `CREATE UNIQUE INDEX tarefa_robo_execucoes_chave_unica_key ON public.tarefa_robo_execucoes USING btree (chave_unica)` |
| tarefa_robo_execucoes_fila_idx | btree | proxima_em | não | sim | `(status = ANY (ARRAY['pendente'::text, 'erro'::text]))` | `CREATE INDEX tarefa_robo_execucoes_fila_idx ON public.tarefa_robo_execucoes USING btree (proxima_em) WHERE (status = ANY (ARRAY['pendente'::text, 'erro'::text]))` |
| tarefa_robo_execucoes_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_robo_execucoes_pkey ON public.tarefa_robo_execucoes USING btree (id)` |
| tarefa_robo_execucoes_robo_id_idx | btree | robo_id | não | sim |  | `CREATE INDEX tarefa_robo_execucoes_robo_id_idx ON public.tarefa_robo_execucoes USING btree (robo_id)` |
| tarefa_robo_execucoes_tarefa_alerta_id_idx | btree | tarefa_alerta_id | não | sim |  | `CREATE INDEX tarefa_robo_execucoes_tarefa_alerta_id_idx ON public.tarefa_robo_execucoes USING btree (tarefa_alerta_id)` |
| tarefa_robo_execucoes_tarefa_idx | btree | tarefa_id, criado_em | não | sim |  | `CREATE INDEX tarefa_robo_execucoes_tarefa_idx ON public.tarefa_robo_execucoes USING btree (tarefa_id, criado_em)` |


## Policies (RLS)

### `tarefa_robo_execucoes_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM tarefa_robos r   WHERE (r.id = tarefa_robo_execucoes.robo_id)))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
