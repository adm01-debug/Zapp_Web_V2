# public.evento_publicacao_falha

> [RLS-sem-policy: intencional] Trilha das publicacoes que falharam, para republicacao dirigida por eventos_republicar_sem_destino. Preenchida por eventos_publicar (SECURITY DEFINER). Vazia e o estado desejado. Sem grant a anon/authenticated.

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
| 1 | `id` | `bigint` | não | `nextval('evento_publicacao_falha_id_seq'::regclass)` |  |  |
| 2 | `evento_id` | `uuid` | sim |  |  |  |
| 3 | `tipo` | `text` | não |  |  |  |
| 4 | `chave_negocio` | `text` | sim |  |  |  |
| 5 | `origem` | `text` | sim |  |  |  |
| 6 | `motivo` | `text` | não |  |  |  |
| 7 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `versao` | `integer` | sim |  |  |  |
| 9 | `dados` | `jsonb` | sim |  |  |  |
| 10 | `ids` | `jsonb` | sim |  |  |  |
| 11 | `republicado_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| evento_publicacao_falha_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| evento_publicacao_falha_aberta_idx | btree | tipo, id | não | sim | `(republicado_em IS NULL)` | `CREATE INDEX evento_publicacao_falha_aberta_idx ON public.evento_publicacao_falha USING btree (tipo, id) WHERE (republicado_em IS NULL)` |
| evento_publicacao_falha_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX evento_publicacao_falha_pkey ON public.evento_publicacao_falha USING btree (id)` |
| evento_publicacao_falha_vez_idx | btree | criado_em | não | sim |  | `CREATE INDEX evento_publicacao_falha_vez_idx ON public.evento_publicacao_falha USING btree (criado_em DESC)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
