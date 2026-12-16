# public.tarefa_comentarios

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 2 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `tarefa_id` | `uuid` | não |  |  |  |
| 3 | `autor_id` | `uuid` | sim |  |  |  |
| 4 | `texto` | `text` | não |  |  |  |
| 5 | `mencoes` | `uuid[]` | não | `'{}'::uuid[]` |  |  |
| 6 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `autor_tipo` | `text` | não | `'pessoa'::text` |  |  |
| 8 | `robo_id` | `uuid` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_comentarios_autor_check | CHECK | `CHECK (autor_tipo = 'pessoa'::text AND autor_id IS NOT NULL OR autor_tipo = 'robo'::text AND robo_id IS NOT NULL)` |  |  | sim |
| tarefa_comentarios_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_comentarios_tarefa_id_fkey | FOREIGN KEY | `FOREIGN KEY (tarefa_id) REFERENCES tarefas(id)` | NO ACTION | NO ACTION | sim |
| tarefa_comentarios_texto_check | CHECK | `CHECK (length(btrim(texto)) > 0)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_comentarios_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_comentarios_pkey ON public.tarefa_comentarios USING btree (id)` |
| tarefa_comentarios_tarefa_idx | btree | tarefa_id, criado_em | não | sim |  | `CREATE INDEX tarefa_comentarios_tarefa_idx ON public.tarefa_comentarios USING btree (tarefa_id, criado_em)` |


## Policies (RLS)

### `tarefa_comentarios_criar`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `((autor_tipo = 'pessoa'::text) AND (robo_id IS NULL) AND (autor_id = tarefas_meu_colaborador_id()) AND tarefas_pode_na_tarefa('comentar'::text, tarefa_id))` |

### `tarefa_comentarios_ler`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `tarefas_pode_na_tarefa('ler'::text, tarefa_id)` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| tarefas_robos_disparar_comentario | AFTER | INSERT | ROW | enabled | public.tarefas_robos_disparar_comentario |


## Grants

_nenhum_
