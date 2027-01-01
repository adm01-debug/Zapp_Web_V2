# public.historico_ajustes

> Correções sobre mensagens do histórico. A mensagem original nunca muda; retirar a linha desfaz o ajuste.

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
| 1 | `mensagem_id` | `uuid` | não |  |  |  |
| 2 | `oculta` | `boolean` | não | `false` |  |  |
| 3 | `apagada` | `boolean` | não | `false` |  |  |
| 4 | `sem_remetente` | `boolean` | não | `false` |  |  |
| 5 | `motivo` | `text` | não |  |  |  |
| 6 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_ajustes_check | CHECK | `CHECK (oculta OR apagada OR sem_remetente)` |  |  | sim |
| historico_ajustes_mensagem_id_fkey | FOREIGN KEY | `FOREIGN KEY (mensagem_id) REFERENCES mensagens_historico(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| historico_ajustes_motivo_check | CHECK | `CHECK (btrim(motivo) <> ''::text)` |  |  | sim |
| historico_ajustes_pkey | PRIMARY KEY | `PRIMARY KEY (mensagem_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_ajustes_pkey | btree | mensagem_id | sim | sim |  | `CREATE UNIQUE INDEX historico_ajustes_pkey ON public.historico_ajustes USING btree (mensagem_id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
