# public.tarefa_inbox

> [RLS-sem-policy: intencional] Entrada de eventos do Tarefas, consumida por tarefas_processar_evento (SECURITY DEFINER), que garante o processamento uma unica vez por evento. Sem grant a anon/authenticated.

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
| 4 | `dados` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 5 | `recebido_em` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `processado_em` | `timestamp with time zone` | sim |  |  |  |
| 7 | `resultado` | `jsonb` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_inbox_pkey | PRIMARY KEY | `PRIMARY KEY (evento_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_inbox_pkey | btree | evento_id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_inbox_pkey ON public.tarefa_inbox USING btree (evento_id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
