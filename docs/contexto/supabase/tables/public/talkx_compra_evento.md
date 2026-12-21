# public.talkx_compra_evento

> X039/X041: trilha do efeito pedido.formalizado no Talk X. Uma linha por pedido do Champions, com o desfecho da atribuicao (atribuida, sem_contato, sem_valor, acima_do_teto, sem_envio_na_janela, duplicada, falhou) e a conversao gravada em talkx_conversions.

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
| 1 | `champions_pedido_id` | `text` | não |  |  |  |
| 2 | `singu_contato_id` | `text` | sim |  |  |  |
| 3 | `singu_empresa_id` | `text` | sim |  |  |  |
| 4 | `zapp_contact_id` | `uuid` | sim |  |  |  |
| 5 | `recipient_id` | `uuid` | sim |  |  |  |
| 6 | `campaign_id` | `uuid` | sim |  |  |  |
| 7 | `valor` | `numeric(12,2)` | sim |  |  |  |
| 8 | `formalizado_em` | `timestamp with time zone` | sim |  |  |  |
| 9 | `status` | `text` | não |  |  |  |
| 10 | `motivo` | `text` | sim |  |  |  |
| 11 | `conversion_id` | `uuid` | sim |  |  |  |
| 12 | `evento_id` | `uuid` | sim |  |  |  |
| 13 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 14 | `atualizado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| talkx_compra_evento_campaign_id_fkey | FOREIGN KEY | `FOREIGN KEY (campaign_id) REFERENCES talkx_campaigns(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| talkx_compra_evento_pkey | PRIMARY KEY | `PRIMARY KEY (champions_pedido_id)` |  |  | sim |
| talkx_compra_evento_recipient_id_fkey | FOREIGN KEY | `FOREIGN KEY (recipient_id) REFERENCES talkx_recipients(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| talkx_compra_evento_status_check | CHECK | `CHECK (status = ANY (ARRAY['atribuida'::text, 'sem_contato'::text, 'sem_valor'::text, 'acima_do_teto'::text, 'sem_envio_na_janela'::text, 'duplicada'::text, 'falhou'::text]))` |  |  | sim |
| talkx_compra_evento_zapp_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (zapp_contact_id) REFERENCES contacts(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| talkx_compra_evento_contato_idx | btree | zapp_contact_id | não | sim |  | `CREATE INDEX talkx_compra_evento_contato_idx ON public.talkx_compra_evento USING btree (zapp_contact_id)` |
| talkx_compra_evento_pkey | btree | champions_pedido_id | sim | sim |  | `CREATE UNIQUE INDEX talkx_compra_evento_pkey ON public.talkx_compra_evento USING btree (champions_pedido_id)` |
| talkx_compra_evento_status_idx | btree | status, criado_em | não | sim |  | `CREATE INDEX talkx_compra_evento_status_idx ON public.talkx_compra_evento USING btree (status, criado_em DESC)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
