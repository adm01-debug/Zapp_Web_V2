# public.tarefa_carteira

> [RLS-sem-policy: intencional] Carteira de responsaveis do Tarefas: de quem e cada cliente. Lida por tarefas_resolver_responsavel e mantida por tarefas_aplicar_carteira (SECURITY DEFINER). Sem grant a anon/authenticated.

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
| 1 | `singu_empresa_id` | `text` | não |  |  |  |
| 2 | `vendedor_colaborador_id` | `uuid` | sim |  |  |  |
| 3 | `transferida_em` | `timestamp with time zone` | não |  |  |  |
| 4 | `origem_evento_id` | `uuid` | sim |  |  |  |
| 5 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_carteira_pkey | PRIMARY KEY | `PRIMARY KEY (singu_empresa_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_carteira_pkey | btree | singu_empresa_id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_carteira_pkey ON public.tarefa_carteira USING btree (singu_empresa_id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
