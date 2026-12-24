# public.outbox

> [RLS-sem-policy: intencional] Outbox transacional do kit de eventos: o evento e gravado na mesma transacao do fato que o originou e so depois e despachado. Escrita por eventos_publicar, drenada por eventos_reservar_lote (SECURITY DEFINER). Sem grant a anon/authenticated.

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
| usada por views | public.evento_fila_saude |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `evento_id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `tipo` | `text` | não |  |  |  |
| 3 | `versao` | `integer` | não | `1` |  |  |
| 4 | `origem` | `text` | não |  |  |  |
| 5 | `ocorrido_em` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `ids` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 7 | `dados` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 8 | `chave_unica` | `text` | não |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| outbox_dados_check | CHECK | `CHECK (jsonb_typeof(dados) = 'object'::text)` |  |  | sim |
| outbox_ids_check | CHECK | `CHECK (jsonb_typeof(ids) = 'object'::text)` |  |  | sim |
| outbox_pkey | PRIMARY KEY | `PRIMARY KEY (evento_id)` |  |  | sim |
| outbox_tipo_check | CHECK | `CHECK (tipo ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'::text)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.outbox_entregas | outbox_entregas_evento_id_fkey | evento_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| outbox_pkey | btree | evento_id | sim | sim |  | `CREATE UNIQUE INDEX outbox_pkey ON public.outbox USING btree (evento_id)` |
| outbox_tipo_chave_idx | btree | tipo, chave_unica | sim | sim | `(chave_unica IS NOT NULL)` | `CREATE UNIQUE INDEX outbox_tipo_chave_idx ON public.outbox USING btree (tipo, chave_unica) WHERE (chave_unica IS NOT NULL)` |
| outbox_tipo_idx | btree | tipo, ocorrido_em | não | sim |  | `CREATE INDEX outbox_tipo_idx ON public.outbox USING btree (tipo, ocorrido_em)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
