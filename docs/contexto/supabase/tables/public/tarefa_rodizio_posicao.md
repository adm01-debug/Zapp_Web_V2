# public.tarefa_rodizio_posicao

> [RLS-sem-policy: intencional] Posicao corrente do rodizio por papel, avancada por tarefas_rodizio_escolher (SECURITY DEFINER) para distribuir tarefa sem repetir a mesma pessoa. Sem grant a anon/authenticated.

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
| 1 | `chave` | `text` | não |  |  |  |
| 2 | `ultimo_colaborador_id` | `uuid` | sim |  |  |  |
| 3 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_rodizio_posicao_pkey | PRIMARY KEY | `PRIMARY KEY (chave)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_rodizio_posicao_pkey | btree | chave | sim | sim |  | `CREATE UNIQUE INDEX tarefa_rodizio_posicao_pkey ON public.tarefa_rodizio_posicao USING btree (chave)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
