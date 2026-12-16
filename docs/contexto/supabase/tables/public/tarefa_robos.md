# public.tarefa_robos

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
| 3 | `quadro_id` | `uuid` | sim |  |  |  |
| 4 | `nome` | `text` | não |  |  |  |
| 5 | `gatilho` | `text` | não |  |  |  |
| 6 | `coluna_id` | `uuid` | sim |  |  |  |
| 7 | `campo` | `text` | sim |  |  |  |
| 8 | `evento` | `text` | sim |  |  |  |
| 9 | `regra_id` | `uuid` | sim |  |  |  |
| 10 | `chave_negocio` | `text` | sim |  |  |  |
| 11 | `condicao` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 12 | `acoes` | `jsonb` | não |  |  |  |
| 13 | `ativo` | `boolean` | não | `true` |  |  |
| 14 | `versao` | `integer` | não | `1` |  |  |
| 15 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 16 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_robos_acoes_check | CHECK | `CHECK (jsonb_typeof(acoes) = 'array'::text AND jsonb_array_length(acoes) >= 1 AND jsonb_array_length(acoes) <= 10)` |  |  | sim |
| tarefa_robos_acoes_validas | CHECK | `CHECK (jsonb_typeof(acoes) = 'array'::text AND tarefas_robo_acao_valida(acoes -> 0) AND (jsonb_array_length(acoes) < 2 OR tarefas_robo_acao_valida(acoes -> 1)) AND (jsonb_array_length(acoes) < 3 OR tarefas_robo_acao_valida(acoes -> 2)) AND (jsonb_array_length(acoes) < 4 OR tarefas_robo_acao_valida(acoes -> 3)) AND (jsonb_array_length(acoes) < 5 OR tarefas_robo_acao_valida(acoes -> 4)) AND (jsonb_array_length(acoes) < 6 OR tarefas_robo_acao_valida(acoes -> 5)) AND (jsonb_array_length(acoes) < 7 OR tarefas_robo_acao_valida(acoes -> 6)) AND (jsonb_array_length(acoes) < 8 OR tarefas_robo_acao_valida(acoes -> 7)) AND (jsonb_array_length(acoes) < 9 OR tarefas_robo_acao_valida(acoes -> 8)) AND (jsonb_array_length(acoes) < 10 OR tarefas_robo_acao_valida(acoes -> 9)))` |  |  | sim |
| tarefa_robos_check | CHECK | `CHECK ((gatilho <> ALL (ARRAY['entrar_coluna'::text, 'sair_coluna'::text])) OR coluna_id IS NOT NULL)` |  |  | sim |
| tarefa_robos_check1 | CHECK | `CHECK (gatilho = 'evento'::text OR quadro_id IS NOT NULL)` |  |  | sim |
| tarefa_robos_check2 | CHECK | `CHECK (gatilho <> 'campo_mudou'::text OR (campo = ANY (ARRAY['status'::text, 'prioridade'::text, 'responsavel_id'::text, 'prazo'::text, 'etiquetas'::text, 'titulo'::text, 'descricao'::text, 'coluna_id'::text, 'motivo_espera'::text, 'resultado'::text])))` |  |  | sim |
| tarefa_robos_check3 | CHECK | `CHECK (gatilho <> 'evento'::text OR length(btrim(COALESCE(evento, ''::text))) > 0 AND regra_id IS NOT NULL AND length(btrim(COALESCE(chave_negocio, ''::text))) > 0)` |  |  | sim |
| tarefa_robos_coluna_id_fkey | FOREIGN KEY | `FOREIGN KEY (coluna_id) REFERENCES tarefa_colunas(id)` | NO ACTION | NO ACTION | sim |
| tarefa_robos_condicao_check | CHECK | `CHECK (tarefas_condicao_valida(condicao))` |  |  | sim |
| tarefa_robos_gatilho_check | CHECK | `CHECK (gatilho = ANY (ARRAY['entrar_coluna'::text, 'sair_coluna'::text, 'criada'::text, 'comentario'::text, 'campo_mudou'::text, 'prazo_vencido'::text, 'evento'::text]))` |  |  | sim |
| tarefa_robos_nome_check | CHECK | `CHECK (length(btrim(nome)) > 0)` |  |  | sim |
| tarefa_robos_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_robos_quadro_id_fkey | FOREIGN KEY | `FOREIGN KEY (quadro_id) REFERENCES tarefa_quadros(id)` | NO ACTION | NO ACTION | sim |
| tarefa_robos_regra_id_fkey | FOREIGN KEY | `FOREIGN KEY (regra_id) REFERENCES regras_tarefa(id)` | NO ACTION | NO ACTION | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.tarefa_robo_execucoes | tarefa_robo_execucoes_robo_id_fkey | robo_id | NO ACTION |
| public.tarefa_robo_versoes | tarefa_robo_versoes_robo_id_fkey | robo_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_robos_coluna_id_idx | btree | coluna_id | não | sim |  | `CREATE INDEX tarefa_robos_coluna_id_idx ON public.tarefa_robos USING btree (coluna_id)` |
| tarefa_robos_evento_idx | btree | evento | não | sim | `(ativo AND (gatilho = 'evento'::text))` | `CREATE INDEX tarefa_robos_evento_idx ON public.tarefa_robos USING btree (evento) WHERE (ativo AND (gatilho = 'evento'::text))` |
| tarefa_robos_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_robos_pkey ON public.tarefa_robos USING btree (id)` |
| tarefa_robos_quadro_id_idx | btree | quadro_id | não | sim |  | `CREATE INDEX tarefa_robos_quadro_id_idx ON public.tarefa_robos USING btree (quadro_id)` |
| tarefa_robos_quadro_idx | btree | quadro_id, gatilho | não | sim | `ativo` | `CREATE INDEX tarefa_robos_quadro_idx ON public.tarefa_robos USING btree (quadro_id, gatilho) WHERE ativo` |
| tarefa_robos_regra_id_idx | btree | regra_id | não | sim |  | `CREATE INDEX tarefa_robos_regra_id_idx ON public.tarefa_robos USING btree (regra_id)` |


## Policies (RLS)

### `tarefa_robos_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((quadro_id IS NOT NULL) AND tarefas_pode_ver_quadro(quadro_id))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| tarefas_robo_antes_de_gravar | BEFORE | INSERT OR UPDATE | ROW | enabled | public.tarefas_robo_antes_de_gravar |
| tarefas_robo_guardar_versao | AFTER | INSERT OR UPDATE | ROW | enabled | public.tarefas_robo_guardar_versao |


## Grants

_nenhum_
