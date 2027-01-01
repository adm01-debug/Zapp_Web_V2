# public.historico_reacoes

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
| 2 | `da_equipe` | `boolean` | não |  |  |  |
| 3 | `emoji` | `text` | não |  |  |  |
| 4 | `reagiu_em` | `timestamp with time zone` | sim |  |  |  |
| 5 | `fonte` | `text` | não |  |  |  |
| 6 | `carga_id` | `uuid` | não |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_reacoes_carga_id_fkey | FOREIGN KEY | `FOREIGN KEY (carga_id) REFERENCES historico_cargas(id)` | NO ACTION | NO ACTION | sim |
| historico_reacoes_emoji_check | CHECK | `CHECK (length(emoji) >= 1 AND length(emoji) <= 32)` |  |  | sim |
| historico_reacoes_fonte_check | CHECK | `CHECK (fonte = ANY (ARRAY['zappweb'::text, 'evolution'::text]))` |  |  | sim |
| historico_reacoes_mensagem_id_fkey | FOREIGN KEY | `FOREIGN KEY (mensagem_id) REFERENCES mensagens_historico(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| historico_reacoes_pkey | PRIMARY KEY | `PRIMARY KEY (mensagem_id, da_equipe)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_reacoes_carga_idx | btree | carga_id | não | sim |  | `CREATE INDEX historico_reacoes_carga_idx ON public.historico_reacoes USING btree (carga_id)` |
| historico_reacoes_pkey | btree | mensagem_id, da_equipe | sim | sim |  | `CREATE UNIQUE INDEX historico_reacoes_pkey ON public.historico_reacoes USING btree (mensagem_id, da_equipe)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
