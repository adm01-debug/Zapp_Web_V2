# public.cliente_respondeu_outbox

> Fila duravel de cliente.respondeu v1: uma linha por (mensagem de cliente, sistema consumidor). Sem texto, sem telefone, sem nome - so ids e metadados.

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
| 2 | `zapp_mensagem_id` | `uuid` | não |  |  |  |
| 3 | `zapp_conversa_id` | `uuid` | não |  |  |  |
| 4 | `zapp_conexao_id` | `uuid` | sim |  |  |  |
| 5 | `singu_empresa_id` | `text` | sim |  |  |  |
| 6 | `singu_contato_id` | `text` | sim |  |  |  |
| 7 | `gifts_orcamento_id` | `text` | sim |  |  |  |
| 8 | `canal` | `text` | não |  |  |  |
| 9 | `recebido_em` | `timestamp with time zone` | não |  |  |  |
| 10 | `sistema` | `text` | não |  |  |  |
| 11 | `status` | `text` | não | `'pendente'::text` |  |  |
| 12 | `tentativas` | `integer` | não | `0` |  |  |
| 13 | `ultimo_erro` | `text` | sim |  |  |  |
| 14 | `ultimo_http_status` | `integer` | sim |  |  |  |
| 15 | `entregue_em` | `timestamp with time zone` | sim |  |  |  |
| 16 | `esgotado_em` | `timestamp with time zone` | sim |  |  |  |
| 17 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| cliente_respondeu_outbox_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| cliente_respondeu_outbox_status_check | CHECK | `CHECK (status = ANY (ARRAY['pendente'::text, 'entregue'::text, 'esgotado'::text]))` |  |  | sim |
| cliente_respondeu_outbox_unique | UNIQUE | `UNIQUE (zapp_mensagem_id, sistema)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| cliente_respondeu_outbox_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX cliente_respondeu_outbox_pkey ON public.cliente_respondeu_outbox USING btree (id)` |
| cliente_respondeu_outbox_unique | btree | zapp_mensagem_id, sistema | sim | sim |  | `CREATE UNIQUE INDEX cliente_respondeu_outbox_unique ON public.cliente_respondeu_outbox USING btree (zapp_mensagem_id, sistema)` |
| idx_cliente_respondeu_outbox_mensagem | btree | zapp_mensagem_id | não | sim |  | `CREATE INDEX idx_cliente_respondeu_outbox_mensagem ON public.cliente_respondeu_outbox USING btree (zapp_mensagem_id)` |
| idx_cliente_respondeu_outbox_pendentes | btree | status, created_at | não | sim | `(status = 'pendente'::text)` | `CREATE INDEX idx_cliente_respondeu_outbox_pendentes ON public.cliente_respondeu_outbox USING btree (status, created_at) WHERE (status = 'pendente'::text)` |


## Policies (RLS)

### `cliente_respondeu_outbox_service_role`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | service_role |
| USING | `true` |
| WITH CHECK | `true` |


## Triggers

_nenhum_


## Grants

_nenhum_
