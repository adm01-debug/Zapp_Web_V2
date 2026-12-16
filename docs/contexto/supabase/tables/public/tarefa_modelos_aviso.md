# public.tarefa_modelos_aviso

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
| 4 | `canal` | `text` | não | `'interno'::text` |  |  |
| 5 | `texto` | `text` | não |  |  |  |
| 6 | `ativo` | `boolean` | não | `true` |  |  |
| 7 | `aprovado_por_id` | `uuid` | sim |  |  |  |
| 8 | `aprovado_em` | `timestamp with time zone` | sim |  |  |  |
| 9 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_modelos_aviso_canal_check | CHECK | `CHECK (canal = ANY (ARRAY['interno'::text, 'whatsapp'::text, 'email'::text]))` |  |  | sim |
| tarefa_modelos_aviso_nome_check | CHECK | `CHECK (length(btrim(nome)) > 0)` |  |  | sim |
| tarefa_modelos_aviso_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tarefa_modelos_aviso_texto_check | CHECK | `CHECK (length(btrim(texto)) >= 1 AND length(btrim(texto)) <= 2000)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_modelos_aviso_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_modelos_aviso_pkey ON public.tarefa_modelos_aviso USING btree (id)` |


## Policies (RLS)

### `tarefa_modelos_aviso_ler`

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
