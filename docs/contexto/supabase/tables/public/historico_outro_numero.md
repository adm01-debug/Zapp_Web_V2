# public.historico_outro_numero

> Mensagens do histórico que são do WhatsApp de outro titular. Retirar a linha tira a mensagem da tela própria.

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
| 2 | `titular` | `text` | não |  |  |  |
| 3 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_outro_numero_mensagem_id_fkey | FOREIGN KEY | `FOREIGN KEY (mensagem_id) REFERENCES mensagens_historico(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| historico_outro_numero_pkey | PRIMARY KEY | `PRIMARY KEY (mensagem_id)` |  |  | sim |
| historico_outro_numero_titular_check | CHECK | `CHECK (btrim(titular) <> ''::text)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_outro_numero_pkey | btree | mensagem_id | sim | sim |  | `CREATE UNIQUE INDEX historico_outro_numero_pkey ON public.historico_outro_numero USING btree (mensagem_id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
