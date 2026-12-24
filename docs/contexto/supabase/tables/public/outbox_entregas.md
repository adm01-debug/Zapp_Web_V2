# public.outbox_entregas

> [RLS-sem-policy: intencional] Uma linha por tentativa de entrega de cada evento do outbox. Escrita e fechada por eventos_reservar_lote / eventos_finalizar / eventos_reenfileirar / eventos_reenviar_janela (SECURITY DEFINER). O cron promo-eventos-despachante-1min a varre a cada minuto, por isso o alto idx_scan com zero linhas: e despachante acordando, nao defeito. Sem grant a anon/authenticated.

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
| 1 | `evento_id` | `uuid` | não |  |  |  |
| 2 | `destino` | `text` | não |  |  |  |
| 3 | `status` | `text` | não | `'pendente'::text` |  |  |
| 4 | `tentativas` | `integer` | não | `0` |  |  |
| 5 | `proxima_tentativa_em` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `reservado_em` | `timestamp with time zone` | sim |  |  |  |
| 7 | `ultimo_erro` | `text` | sim |  |  |  |
| 8 | `entregue_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| outbox_entregas_destino_fkey | FOREIGN KEY | `FOREIGN KEY (destino) REFERENCES evento_destinos(nome)` | NO ACTION | NO ACTION | sim |
| outbox_entregas_evento_id_fkey | FOREIGN KEY | `FOREIGN KEY (evento_id) REFERENCES outbox(evento_id)` | NO ACTION | NO ACTION | sim |
| outbox_entregas_pkey | PRIMARY KEY | `PRIMARY KEY (evento_id, destino)` |  |  | sim |
| outbox_entregas_status_check | CHECK | `CHECK (status = ANY (ARRAY['pendente'::text, 'enviando'::text, 'erro'::text, 'entregue'::text, 'morto'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| outbox_entregas_pkey | btree | evento_id, destino | sim | sim |  | `CREATE UNIQUE INDEX outbox_entregas_pkey ON public.outbox_entregas USING btree (evento_id, destino)` |
| outbox_entregas_vez_idx | btree | proxima_tentativa_em | não | sim | `(status = ANY (ARRAY['pendente'::text, 'enviando'::text, 'erro'::text]))` | `CREATE INDEX outbox_entregas_vez_idx ON public.outbox_entregas USING btree (proxima_tentativa_em) WHERE (status = ANY (ARRAY['pendente'::text, 'enviando'::text, 'erro'::text]))` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
