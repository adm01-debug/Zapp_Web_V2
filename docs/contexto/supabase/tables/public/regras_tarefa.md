# public.regras_tarefa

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
| 2 | `sistema` | `text` | não |  |  |  |
| 3 | `nome` | `text` | não |  |  |  |
| 4 | `evento` | `text` | não |  |  |  |
| 5 | `condicao` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 6 | `tipo` | `text` | não |  |  |  |
| 7 | `titulo_modelo` | `text` | não |  |  |  |
| 8 | `descricao_modelo` | `text` | sim |  |  |  |
| 9 | `time_id` | `text` | não |  |  |  |
| 10 | `quadro_id` | `uuid` | sim |  |  |  |
| 11 | `coluna_id` | `uuid` | sim |  |  |  |
| 12 | `responsavel` | `jsonb` | não | `'{"tipo": "fila"}'::jsonb` |  |  |
| 13 | `sla_horas_uteis` | `numeric` | sim |  |  |  |
| 14 | `prazo_campo` | `text` | sim |  |  |  |
| 15 | `checklist_modelo` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 16 | `chave_negocio` | `text` | sim |  |  |  |
| 17 | `conclusao` | `text` | não | `'manual'::text` |  |  |
| 18 | `evento_conclusao` | `text` | sim |  |  |  |
| 19 | `prioridade` | `text` | não | `'medium'::text` |  |  |
| 20 | `campos_travados` | `text[]` | não | `'{}'::text[]` |  |  |
| 21 | `ativa` | `boolean` | não | `true` |  |  |
| 22 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 23 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| regras_tarefa_check | CHECK | `CHECK (conclusao <> 'por_evento'::text OR evento_conclusao IS NOT NULL)` |  |  | sim |
| regras_tarefa_check1 | CHECK | `CHECK (evento_conclusao IS NULL OR chave_negocio IS NOT NULL)` |  |  | sim |
| regras_tarefa_checklist_modelo_check | CHECK | `CHECK (jsonb_typeof(checklist_modelo) = 'array'::text)` |  |  | sim |
| regras_tarefa_coluna_id_fkey | FOREIGN KEY | `FOREIGN KEY (coluna_id) REFERENCES tarefa_colunas(id)` | NO ACTION | NO ACTION | sim |
| regras_tarefa_conclusao_check | CHECK | `CHECK (conclusao = ANY (ARRAY['manual'::text, 'por_evento'::text, 'no_dono'::text]))` |  |  | sim |
| regras_tarefa_condicao_valida | CHECK | `CHECK (tarefas_condicao_valida(condicao)) NOT VALID` |  |  | não |
| regras_tarefa_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| regras_tarefa_prioridade_check | CHECK | `CHECK (prioridade = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]))` |  |  | sim |
| regras_tarefa_quadro_id_fkey | FOREIGN KEY | `FOREIGN KEY (quadro_id) REFERENCES tarefa_quadros(id)` | NO ACTION | NO ACTION | sim |
| regras_tarefa_responsavel_valido | CHECK | `CHECK (tarefas_responsavel_valido(responsavel)) NOT VALID` |  |  | não |
| regras_tarefa_sla_horas_uteis_check | CHECK | `CHECK (sla_horas_uteis IS NULL OR sla_horas_uteis > 0::numeric)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.tarefa_robos | tarefa_robos_regra_id_fkey | regra_id | NO ACTION |
| public.tarefas | tarefas_regra_id_fkey | regra_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| regras_tarefa_coluna_id_idx | btree | coluna_id | não | sim |  | `CREATE INDEX regras_tarefa_coluna_id_idx ON public.regras_tarefa USING btree (coluna_id)` |
| regras_tarefa_conclusao_idx | btree | evento_conclusao | não | sim | `ativa` | `CREATE INDEX regras_tarefa_conclusao_idx ON public.regras_tarefa USING btree (evento_conclusao) WHERE ativa` |
| regras_tarefa_evento_idx | btree | evento | não | sim | `ativa` | `CREATE INDEX regras_tarefa_evento_idx ON public.regras_tarefa USING btree (evento) WHERE ativa` |
| regras_tarefa_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX regras_tarefa_pkey ON public.regras_tarefa USING btree (id)` |
| regras_tarefa_quadro_id_idx | btree | quadro_id | não | sim |  | `CREATE INDEX regras_tarefa_quadro_id_idx ON public.regras_tarefa USING btree (quadro_id)` |


## Policies (RLS)

### `regras_tarefa_ler`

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
