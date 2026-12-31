# public.historico_conversas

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
| 1 | `id` | `uuid` | não |  |  |  |
| 2 | `telefone` | `text` | não |  |  |  |
| 3 | `nome` | `text` | sim |  |  |  |
| 4 | `grupo` | `boolean` | não | `false` |  |  |
| 5 | `contact_id` | `uuid` | sim |  |  |  |
| 6 | `whatsapp_group_id` | `uuid` | sim |  |  |  |
| 7 | `situacao` | `text` | não |  |  |  |
| 8 | `motivo` | `text` | sim |  |  |  |
| 9 | `primeira_mensagem` | `timestamp with time zone` | sim |  |  |  |
| 10 | `carga_id` | `uuid` | não |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_conversas_carga_id_fkey | FOREIGN KEY | `FOREIGN KEY (carga_id) REFERENCES historico_cargas(id)` | NO ACTION | NO ACTION | sim |
| historico_conversas_check | CHECK | `CHECK (situacao <> 'pendente'::text OR motivo IS NOT NULL)` |  |  | sim |
| historico_conversas_check1 | CHECK | `CHECK ((situacao <> ALL (ARRAY['existente'::text, 'criado'::text])) OR contact_id IS NOT NULL)` |  |  | sim |
| historico_conversas_check2 | CHECK | `CHECK (NOT (contact_id IS NOT NULL AND whatsapp_group_id IS NOT NULL))` |  |  | sim |
| historico_conversas_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| historico_conversas_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| historico_conversas_situacao_check | CHECK | `CHECK (situacao = ANY (ARRAY['existente'::text, 'criado'::text, 'grupo'::text, 'pendente'::text]))` |  |  | sim |
| historico_conversas_whatsapp_group_id_fkey | FOREIGN KEY | `FOREIGN KEY (whatsapp_group_id) REFERENCES whatsapp_groups(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.mensagens_historico | mensagens_historico_conversa_id_fkey | conversa_id | RESTRICT |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_conversas_carga_idx | btree | carga_id | não | sim |  | `CREATE INDEX historico_conversas_carga_idx ON public.historico_conversas USING btree (carga_id)` |
| historico_conversas_contato_idx | btree | contact_id | não | sim |  | `CREATE INDEX historico_conversas_contato_idx ON public.historico_conversas USING btree (contact_id)` |
| historico_conversas_grupo_idx | btree | whatsapp_group_id | não | sim | `(whatsapp_group_id IS NOT NULL)` | `CREATE INDEX historico_conversas_grupo_idx ON public.historico_conversas USING btree (whatsapp_group_id) WHERE (whatsapp_group_id IS NOT NULL)` |
| historico_conversas_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX historico_conversas_pkey ON public.historico_conversas USING btree (id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| historico_conversas_protegida | BEFORE | DELETE | ROW | enabled | public.historico_nao_se_apaga |


## Grants

_nenhum_
