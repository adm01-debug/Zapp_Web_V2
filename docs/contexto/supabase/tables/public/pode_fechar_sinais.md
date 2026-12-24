# public.pode_fechar_sinais

> [RLS-sem-policy: intencional] Trilha do sinal "pode fechar" detectado no webhook do WhatsApp. Escrita pela edge whatsapp-webhook (supabase/functions/whatsapp-webhook/index.ts:315) via service_role, de proposito fora da transacao da ingestao: falhar aqui nunca pode virar 500 para a Meta, e o desfecho fica registrado em vez de sumir em silencio. Vazia e o estado desejado. Sem grant a anon/authenticated.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |
| usada por views | public.pode_fechar_sinais_pendentes |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `external_id` | `text` | não |  |  |  |
| 3 | `mensagem_id` | `uuid` | sim |  |  |  |
| 4 | `conversa_id` | `uuid` | sim |  |  |  |
| 5 | `telefone` | `text` | não |  |  |  |
| 6 | `connection_id` | `text` | sim |  |  |  |
| 7 | `gatilho` | `text` | não |  |  |  |
| 8 | `texto` | `text` | não |  |  |  |
| 9 | `status` | `text` | não |  |  |  |
| 10 | `evento_id` | `uuid` | sim |  |  |  |
| 11 | `motivo` | `text` | sim |  |  |  |
| 12 | `recebido_em` | `timestamp with time zone` | sim |  |  |  |
| 13 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| pode_fechar_sinais_external_id_key | UNIQUE | `UNIQUE (external_id)` |  |  | sim |
| pode_fechar_sinais_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| pode_fechar_sinais_status_check | CHECK | `CHECK (status = ANY (ARRAY['publicado'::text, 'sem_destino'::text, 'falhou'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| pode_fechar_sinais_external_id_key | btree | external_id | sim | sim |  | `CREATE UNIQUE INDEX pode_fechar_sinais_external_id_key ON public.pode_fechar_sinais USING btree (external_id)` |
| pode_fechar_sinais_pendentes_idx | btree | criado_em | não | sim | `(status <> 'publicado'::text)` | `CREATE INDEX pode_fechar_sinais_pendentes_idx ON public.pode_fechar_sinais USING btree (criado_em DESC) WHERE (status <> 'publicado'::text)` |
| pode_fechar_sinais_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX pode_fechar_sinais_pkey ON public.pode_fechar_sinais USING btree (id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
