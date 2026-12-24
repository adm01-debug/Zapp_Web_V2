# public.evento_destinos

> [RLS-sem-policy: intencional] Destinos registrados do kit de eventos. Lida e escrita pelas funcoes SECURITY DEFINER eventos_publicar, eventos_finalizar, eventos_reservar_lote e eventos_republicar_sem_destino. Sem grant a anon/authenticated: o front nunca a toca direto.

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
| 1 | `nome` | `text` | não |  |  |  |
| 2 | `url` | `text` | sim |  |  | Endereco da edge receptora. NULO = destino cadastrado mas sem receptor publicado ainda: o despachante pula e o evento fica na outbox (nada de entrega para lugar nenhum). |
| 3 | `tipos` | `text[]` | não | `'{}'::text[]` |  |  |
| 4 | `segredo_env` | `text` | não |  |  |  |
| 5 | `nome_chave` | `text` | não | `'ativa'::text` |  |  |
| 6 | `ativo` | `boolean` | não | `true` |  |  |
| 7 | `max_tentativas` | `integer` | não | `7` |  |  |
| 8 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| evento_destinos_max_tentativas_check | CHECK | `CHECK (max_tentativas >= 1 AND max_tentativas <= 20)` |  |  | sim |
| evento_destinos_nome_chave_check | CHECK | `CHECK (nome_chave ~ '^[a-z][a-z0-9_]*$'::text)` |  |  | sim |
| evento_destinos_pkey | PRIMARY KEY | `PRIMARY KEY (nome)` |  |  | sim |
| evento_destinos_segredo_env_check | CHECK | `CHECK (segredo_env ~ '^PROMO_EVENTOS_[A-Z0-9_]+$'::text)` |  |  | sim |
| evento_destinos_url_check | CHECK | `CHECK (url ~ '^https?://'::text)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.outbox_entregas | outbox_entregas_destino_fkey | destino | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| evento_destinos_pkey | btree | nome | sim | sim |  | `CREATE UNIQUE INDEX evento_destinos_pkey ON public.evento_destinos USING btree (nome)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
