# public.tarefa_anexos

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
| 3 | `caminho` | `text` | não |  |  |  |
| 4 | `tipo` | `text` | sim |  |  |  |
| 5 | `hash_sha256` | `text` | sim |  |  |  |
| 6 | `enviado_por_id` | `uuid` | não |  |  |  |
| 7 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `nome` | `text` | sim |  |  |  |
| 9 | `tamanho_bytes` | `bigint` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_anexos_arquivo_check | CHECK | `CHECK (tamanho_bytes >= 1 AND tamanho_bytes <= 26214400 AND hash_sha256 ~ '^[0-9a-f]{64}$'::text AND length(btrim(COALESCE(nome, ''::text))) >= 1 AND length(btrim(COALESCE(nome, ''::text))) <= 255 AND caminho ~~ (tarefa_id::text \|\| '/%'::text)) NOT VALID` |  |  | não |
| tarefa_anexos_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_anexos_tarefa_id_fkey | FOREIGN KEY | `FOREIGN KEY (tarefa_id) REFERENCES tarefas(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_anexos_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_anexos_pkey ON public.tarefa_anexos USING btree (id)` |
| tarefa_anexos_tarefa_idx | btree | tarefa_id | não | sim |  | `CREATE INDEX tarefa_anexos_tarefa_idx ON public.tarefa_anexos USING btree (tarefa_id)` |


## Policies (RLS)

### `tarefa_anexos_criar`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `((enviado_por_id = tarefas_meu_colaborador_id()) AND tarefas_pode_na_tarefa('editar'::text, tarefa_id))` |

### `tarefa_anexos_ler`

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
