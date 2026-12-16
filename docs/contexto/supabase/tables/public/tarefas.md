# public.tarefas

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | sim |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `sistema` | `text` | não |  |  |  |
| 3 | `tipo` | `text` | não | `'avulsa'::text` |  |  |
| 4 | `titulo` | `text` | não |  |  |  |
| 5 | `descricao` | `text` | sim |  |  |  |
| 6 | `responsavel_id` | `uuid` | sim |  |  |  |
| 7 | `time_id` | `text` | sim |  |  |  |
| 8 | `criado_por_id` | `uuid` | sim |  |  |  |
| 9 | `quadro_id` | `uuid` | sim |  |  |  |
| 10 | `coluna_id` | `uuid` | sim |  |  |  |
| 11 | `posicao` | `integer` | não | `0` |  |  |
| 12 | `status` | `text` | não | `'todo'::text` |  |  |
| 13 | `motivo_espera` | `text` | sim |  |  |  |
| 14 | `prioridade` | `text` | não | `'medium'::text` |  |  |
| 15 | `etiquetas` | `text[]` | não | `'{}'::text[]` |  |  |
| 16 | `prazo` | `timestamp with time zone` | sim |  |  |  |
| 17 | `sla_horas_uteis` | `numeric` | sim |  |  |  |
| 18 | `lembrar_em` | `timestamp with time zone` | sim |  |  |  |
| 19 | `avisado_em` | `timestamp with time zone` | sim |  |  |  |
| 20 | `inicio_previsto` | `timestamp with time zone` | sim |  |  |  |
| 21 | `fim_previsto` | `timestamp with time zone` | sim |  |  |  |
| 22 | `recurso_id` | `uuid` | sim |  |  |  |
| 23 | `origem_evento` | `text` | sim |  |  |  |
| 24 | `origem_evento_id` | `uuid` | sim |  |  |  |
| 25 | `ref_tipo` | `text` | sim |  |  |  |
| 26 | `ref_id` | `uuid` | sim |  |  |  |
| 27 | `pedido_id` | `uuid` | sim |  |  |  |
| 28 | `item_id` | `uuid` | sim |  |  |  |
| 29 | `os_id` | `uuid` | sim |  |  |  |
| 30 | `compra_id` | `uuid` | sim |  |  |  |
| 31 | `regra_id` | `uuid` | sim |  |  |  |
| 32 | `tarefa_mae_sistema` | `text` | sim |  |  |  |
| 33 | `tarefa_mae_id` | `uuid` | sim |  |  |  |
| 34 | `conclusao` | `text` | não | `'manual'::text` |  |  |
| 35 | `evento_conclusao` | `text` | sim |  |  |  |
| 36 | `campos_travados` | `text[]` | não | `'{}'::text[]` |  |  |
| 37 | `versao` | `bigint` | não | `1` |  |  |
| 38 | `chave_idempotencia` | `text` | sim |  |  |  |
| 39 | `motivo_cancelamento` | `text` | sim |  |  |  |
| 40 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 41 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 42 | `iniciada_em` | `timestamp with time zone` | sim |  |  |  |
| 43 | `concluida_em` | `timestamp with time zone` | sim |  |  |  |
| 44 | `status_mudou_em` | `timestamp with time zone` | não | `now()` |  |  |
| 45 | `coluna_retida_id` | `uuid` | sim |  |  |  |
| 46 | `resultado` | `text` | sim |  |  |  |
| 47 | `estimativa_minutos` | `integer` | sim |  |  |  |
| 48 | `tempo_gasto_minutos` | `integer` | não | `0` |  |  |
| 49 | `cronometro_iniciado_em` | `timestamp with time zone` | sim |  |  |  |
| 50 | `responsavel_origem` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefas_check | CHECK | `CHECK (status <> 'waiting'::text OR length(btrim(COALESCE(motivo_espera, ''::text))) > 0)` |  |  | sim |
| tarefas_check1 | CHECK | `CHECK (fim_previsto IS NULL OR inicio_previsto IS NULL OR fim_previsto >= inicio_previsto)` |  |  | sim |
| tarefas_coluna_id_fkey | FOREIGN KEY | `FOREIGN KEY (coluna_id) REFERENCES tarefa_colunas(id)` | NO ACTION | NO ACTION | sim |
| tarefas_coluna_retida_id_fkey | FOREIGN KEY | `FOREIGN KEY (coluna_retida_id) REFERENCES tarefa_colunas(id)` | NO ACTION | NO ACTION | sim |
| tarefas_conclusao_check | CHECK | `CHECK (conclusao = ANY (ARRAY['manual'::text, 'por_evento'::text, 'no_dono'::text]))` |  |  | sim |
| tarefas_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefas_prazo_finito | CHECK | `CHECK (prazo IS NULL OR isfinite(prazo)) NOT VALID` |  |  | não |
| tarefas_prioridade_check | CHECK | `CHECK (prioridade = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]))` |  |  | sim |
| tarefas_quadro_id_fkey | FOREIGN KEY | `FOREIGN KEY (quadro_id) REFERENCES tarefa_quadros(id)` | NO ACTION | NO ACTION | sim |
| tarefas_regra_id_fkey | FOREIGN KEY | `FOREIGN KEY (regra_id) REFERENCES regras_tarefa(id)` | NO ACTION | NO ACTION | sim |
| tarefas_responsavel_origem_check | CHECK | `CHECK (responsavel_origem IS NULL OR (responsavel_origem = ANY (ARRAY['fixo'::text, 'campo'::text, 'papel'::text, 'chefe_imediato'::text, 'rodizio'::text, 'carteira'::text, 'fila'::text, 'manual'::text])))` |  |  | sim |
| tarefas_status_check | CHECK | `CHECK (status = ANY (ARRAY['backlog'::text, 'todo'::text, 'doing'::text, 'waiting'::text, 'done'::text, 'cancelled'::text]))` |  |  | sim |
| tarefas_tempo_check | CHECK | `CHECK ((estimativa_minutos IS NULL OR estimativa_minutos > 0) AND tempo_gasto_minutos >= 0 AND (resultado IS NULL OR length(resultado) <= 4000))` |  |  | sim |
| tarefas_titulo_check | CHECK | `CHECK (length(btrim(titulo)) > 0)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.tarefa_anexos | tarefa_anexos_tarefa_id_fkey | tarefa_id | NO ACTION |
| public.tarefa_checklist | tarefa_checklist_tarefa_id_fkey | tarefa_id | NO ACTION |
| public.tarefa_comentarios | tarefa_comentarios_tarefa_id_fkey | tarefa_id | NO ACTION |
| public.tarefa_eventos | tarefa_eventos_tarefa_id_fkey | tarefa_id | NO ACTION |
| public.tarefa_papeis_vagos | tarefa_papeis_vagos_tarefa_id_fkey | tarefa_id | NO ACTION |
| public.tarefa_robo_execucoes | tarefa_robo_execucoes_tarefa_alerta_id_fkey | tarefa_alerta_id | NO ACTION |
| public.tarefa_robo_execucoes | tarefa_robo_execucoes_tarefa_id_fkey | tarefa_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefas_chave_idempotencia_uidx | btree | chave_idempotencia | sim | sim | `(chave_idempotencia IS NOT NULL)` | `CREATE UNIQUE INDEX tarefas_chave_idempotencia_uidx ON public.tarefas USING btree (chave_idempotencia) WHERE (chave_idempotencia IS NOT NULL)` |
| tarefas_coluna_id_idx | btree | coluna_id | não | sim |  | `CREATE INDEX tarefas_coluna_id_idx ON public.tarefas USING btree (coluna_id)` |
| tarefas_coluna_retida_id_idx | btree | coluna_retida_id | não | sim |  | `CREATE INDEX tarefas_coluna_retida_id_idx ON public.tarefas USING btree (coluna_retida_id)` |
| tarefas_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefas_pkey ON public.tarefas USING btree (id)` |
| tarefas_quadro_idx | btree | quadro_id, coluna_id, posicao | não | sim |  | `CREATE INDEX tarefas_quadro_idx ON public.tarefas USING btree (quadro_id, coluna_id, posicao)` |
| tarefas_regra_idx | btree | regra_id | não | sim |  | `CREATE INDEX tarefas_regra_idx ON public.tarefas USING btree (regra_id)` |
| tarefas_responsavel_idx | btree | responsavel_id, status | não | sim |  | `CREATE INDEX tarefas_responsavel_idx ON public.tarefas USING btree (responsavel_id, status)` |
| tarefas_time_fila_idx | btree | time_id, status | não | sim | `(responsavel_id IS NULL)` | `CREATE INDEX tarefas_time_fila_idx ON public.tarefas USING btree (time_id, status) WHERE (responsavel_id IS NULL)` |


## Policies (RLS)

### `tarefas_criar`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `((criado_por_id = tarefas_meu_colaborador_id()) AND (regra_id IS NULL) AND (conclusao = 'manual'::text) AND ((chave_idempotencia IS NULL) OR starts_with(chave_idempotencia, (('tela:'::text \|\| (criado_por_id)::text) \|\| ':'::text))))` |

### `tarefas_editar`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `tarefas_pode('editar'::text, responsavel_id, criado_por_id, time_id)` |
| WITH CHECK | `tarefas_pode('editar'::text, responsavel_id, criado_por_id, time_id)` |

### `tarefas_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `tarefas_pode('ler'::text, responsavel_id, criado_por_id, time_id)` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| tarefas_antes_de_gravar | BEFORE | INSERT OR UPDATE | ROW | enabled | public.tarefas_antes_de_gravar |
| tarefas_conferir_checklist | BEFORE | UPDATE | ROW | enabled | public.tarefas_conferir_checklist |
| tarefas_conferir_coluna | BEFORE | INSERT OR UPDATE | ROW | enabled | public.tarefas_conferir_coluna |
| tarefas_conferir_fechamento | BEFORE | INSERT OR UPDATE | ROW | enabled | public.tarefas_conferir_fechamento |
| tarefas_registrar_evento | AFTER | INSERT OR UPDATE | ROW | enabled | public.tarefas_registrar_evento |
| tarefas_robos_disparar | AFTER | INSERT OR UPDATE | ROW | enabled | public.tarefas_robos_disparar |


## Grants

_nenhum_
