# public.historico_cargas

> Cada execução da carga do histórico; permite conferir e localizar o que entrou em cada uma.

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
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `origem` | `text` | não | `'whaticket'::text` |  |  |
| 3 | `descricao` | `text` | não |  |  |  |
| 4 | `iniciada_em` | `timestamp with time zone` | não | `now()` |  |  |
| 5 | `encerrada_em` | `timestamp with time zone` | sim |  |  |  |
| 6 | `relatorio` | `jsonb` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_cargas_origem_check | CHECK | `CHECK (origem = ANY (ARRAY['whaticket'::text, 'poli'::text, 'zappweb'::text, 'evolution'::text, 'bitrix'::text]))` |  |  | sim |
| historico_cargas_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.historico_complementos | historico_complementos_carga_id_fkey | carga_id | NO ACTION |
| public.historico_conversas | historico_conversas_carga_id_fkey | carga_id | NO ACTION |
| public.historico_reacoes | historico_reacoes_carga_id_fkey | carga_id | NO ACTION |
| public.mensagens_historico | mensagens_historico_carga_id_fkey | carga_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_cargas_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX historico_cargas_pkey ON public.historico_cargas USING btree (id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
