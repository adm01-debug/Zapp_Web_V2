# public.tarefa_papeis_vagos

> [RLS-sem-policy: intencional] Papeis sem dono no momento, abertos por tarefas_abrir_papel_vago e fechados por tarefas_fechar_papeis_preenchidos (SECURITY DEFINER). Sem grant a anon/authenticated.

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
| 1 | `tarefa_id` | `uuid` | não |  |  |  |
| 2 | `papel` | `text` | não |  |  |  |
| 3 | `escopo` | `text` | não |  |  |  |
| 4 | `sistema` | `text` | sim |  |  |  |
| 5 | `aberta_em` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `fechada_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tarefa_papeis_vagos_pkey | PRIMARY KEY | `PRIMARY KEY (tarefa_id)` |  |  | sim |
| tarefa_papeis_vagos_tarefa_id_fkey | FOREIGN KEY | `FOREIGN KEY (tarefa_id) REFERENCES tarefas(id)` | NO ACTION | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| tarefa_papeis_vagos_aberta_uidx | btree | papel, escopo | sim | sim | `(fechada_em IS NULL)` | `CREATE UNIQUE INDEX tarefa_papeis_vagos_aberta_uidx ON public.tarefa_papeis_vagos USING btree (papel, escopo) WHERE (fechada_em IS NULL)` |
| tarefa_papeis_vagos_pkey | btree | tarefa_id | sim | sim |  | `CREATE UNIQUE INDEX tarefa_papeis_vagos_pkey ON public.tarefa_papeis_vagos USING btree (tarefa_id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
