# public.ops_alert_thresholds

> C-E35: limiares dos alertas operacionais (disco, conexoes, backup). Ajuste por UPDATE, sem deploy.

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
| 1 | `sinal` | `text` | não |  |  |  |
| 2 | `limiar` | `numeric` | não |  |  |  |
| 3 | `unidade` | `text` | não |  |  |  |
| 4 | `habilitado` | `boolean` | não | `true` |  |  |
| 5 | `descricao` | `text` | não |  |  |  |
| 6 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ops_alert_thresholds_pkey | PRIMARY KEY | `PRIMARY KEY (sinal)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ops_alert_thresholds_pkey | btree | sinal | sim | sim |  | `CREATE UNIQUE INDEX ops_alert_thresholds_pkey ON public.ops_alert_thresholds USING btree (sinal)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
