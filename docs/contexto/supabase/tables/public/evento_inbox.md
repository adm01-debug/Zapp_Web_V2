# public.evento_inbox

> [RLS-sem-policy: intencional] Entrada do kit de eventos (idempotencia por chave de negocio). Escrita por eventos_receber e reprocessada por eventos_reprocessar_entrada / eventos_reaplicar_colaboradores, todas SECURITY DEFINER. Sem grant a anon/authenticated.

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


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `evento_id` | `uuid` | não |  |  |  |
| 2 | `tipo` | `text` | não |  |  |  |
| 3 | `origem` | `text` | sim |  |  |  |
| 4 | `ocorrido_em` | `timestamp with time zone` | sim |  |  |  |
| 5 | `ids` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 6 | `dados` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 7 | `recebido_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `processado_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| evento_inbox_pkey | PRIMARY KEY | `PRIMARY KEY (evento_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| evento_inbox_pkey | btree | evento_id | sim | sim |  | `CREATE UNIQUE INDEX evento_inbox_pkey ON public.evento_inbox USING btree (evento_id)` |
| evento_inbox_tipo_idx | btree | tipo, recebido_em | não | sim |  | `CREATE INDEX evento_inbox_tipo_idx ON public.evento_inbox USING btree (tipo, recebido_em)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| evento_inbox_colaborador | AFTER | INSERT | ROW | enabled | public.evento_inbox_efeito_colaborador |
| evento_inbox_pedido_formalizado | AFTER | INSERT | ROW | enabled | public.evento_inbox_efeito_pedido_formalizado |


## Grants

_nenhum_
