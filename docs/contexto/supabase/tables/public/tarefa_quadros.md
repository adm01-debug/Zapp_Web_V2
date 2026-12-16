# public.tarefa_quadros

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
| 3 | `time_id` | `text` | não |  |  |  |
| 4 | `nome` | `text` | não |  |  |  |
| 5 | `ativo` | `boolean` | não | `true` |  |  |
| 6 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `tipo` | `text` | não | `'time'::text` |  |  |
| 8 | `cargo_id` | `text` | sim |  |  |  |
| 9 | `departamento_id` | `text` | sim |  |  |  |
| 10 | `slug` | `text` | sim |  |  |  |
| 11 | `posicao` | `integer` | não | `0` |  |  |
| 12 | `limite_por_pessoa` | `integer` | sim |  |  |  |
| 13 | `exigir_resultado` | `text` | não | `'regra'::text` |  |  |
| 14 | `distribuicao` | `text` | não | `'fila'::text` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_quadros_alvo_check | CHECK | `CHECK ((tipo <> 'cargo'::text OR cargo_id IS NOT NULL) AND (tipo <> 'departamento'::text OR departamento_id IS NOT NULL))` |  |  | sim |
| tarefa_quadros_distribuicao_check | CHECK | `CHECK (distribuicao = ANY (ARRAY['fila'::text, 'rodizio'::text, 'menor_carga'::text]))` |  |  | sim |
| tarefa_quadros_exigir_resultado_check | CHECK | `CHECK (exigir_resultado = ANY (ARRAY['nunca'::text, 'regra'::text, 'sempre'::text]))` |  |  | sim |
| tarefa_quadros_limite_por_pessoa_check | CHECK | `CHECK (limite_por_pessoa IS NULL OR limite_por_pessoa > 0)` |  |  | sim |
| tarefa_quadros_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_quadros_slug_check | CHECK | `CHECK (slug IS NULL OR slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text)` |  |  | sim |
| tarefa_quadros_tipo_check | CHECK | `CHECK (tipo = ANY (ARRAY['time'::text, 'cargo'::text, 'departamento'::text, 'rotina'::text]))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.regras_tarefa | regras_tarefa_quadro_id_fkey | quadro_id | NO ACTION |
| public.tarefa_colunas | tarefa_colunas_quadro_id_fkey | quadro_id | NO ACTION |
| public.tarefa_motivos_cancelamento | tarefa_motivos_cancelamento_quadro_id_fkey | quadro_id | NO ACTION |
| public.tarefa_robos | tarefa_robos_quadro_id_fkey | quadro_id | NO ACTION |
| public.tarefas | tarefas_quadro_id_fkey | quadro_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_quadros_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_quadros_pkey ON public.tarefa_quadros USING btree (id)` |
| tarefa_quadros_sistema_idx | btree | sistema, posicao | não | sim | `ativo` | `CREATE INDEX tarefa_quadros_sistema_idx ON public.tarefa_quadros USING btree (sistema, posicao) WHERE ativo` |
| tarefa_quadros_slug_uidx | btree | sistema, slug | sim | sim | `(slug IS NOT NULL)` | `CREATE UNIQUE INDEX tarefa_quadros_slug_uidx ON public.tarefa_quadros USING btree (sistema, slug) WHERE (slug IS NOT NULL)` |


## Policies (RLS)

### `tarefa_quadros_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `tarefas_pode_ver_quadro(id)` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
