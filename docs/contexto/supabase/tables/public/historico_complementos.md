# public.historico_complementos

> O que outras fontes sabem de uma mensagem do histórico. Derivado: pode ser refeito por carga sem tocar na mensagem.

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
| 2 | `citada_id` | `uuid` | sim |  |  |  |
| 3 | `citada_texto` | `text` | sim |  |  |  |
| 4 | `citada_autor` | `text` | sim |  |  |  |
| 5 | `nome_arquivo` | `text` | sim |  |  |  |
| 6 | `texto_recuperado` | `text` | sim |  |  |  |
| 7 | `arquivo_sha256` | `text` | sim |  |  |  |
| 8 | `fonte` | `text` | não |  |  |  |
| 9 | `metodo` | `text` | não |  |  |  |
| 10 | `carga_id` | `uuid` | não |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_complementos_arquivo_sha256_fkey | FOREIGN KEY | `FOREIGN KEY (arquivo_sha256) REFERENCES historico_arquivos(sha256) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| historico_complementos_carga_id_fkey | FOREIGN KEY | `FOREIGN KEY (carga_id) REFERENCES historico_cargas(id)` | NO ACTION | NO ACTION | sim |
| historico_complementos_check | CHECK | `CHECK (citada_id IS NULL OR citada_id <> mensagem_id)` |  |  | sim |
| historico_complementos_check1 | CHECK | `CHECK (num_nonnulls(citada_id, citada_texto, nome_arquivo, texto_recuperado, arquivo_sha256) > 0)` |  |  | sim |
| historico_complementos_citada_autor_check | CHECK | `CHECK (citada_autor = ANY (ARRAY['cliente'::text, 'atendente'::text]))` |  |  | sim |
| historico_complementos_fonte_check | CHECK | `CHECK (fonte = ANY (ARRAY['whaticket'::text, 'poli'::text, 'zappweb'::text, 'evolution'::text, 'bitrix'::text]))` |  |  | sim |
| historico_complementos_mensagem_id_fkey | FOREIGN KEY | `FOREIGN KEY (mensagem_id) REFERENCES mensagens_historico(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| historico_complementos_pkey | PRIMARY KEY | `PRIMARY KEY (mensagem_id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_complementos_arquivo_idx | btree | arquivo_sha256 | não | sim | `(arquivo_sha256 IS NOT NULL)` | `CREATE INDEX historico_complementos_arquivo_idx ON public.historico_complementos USING btree (arquivo_sha256) WHERE (arquivo_sha256 IS NOT NULL)` |
| historico_complementos_carga_idx | btree | carga_id | não | sim |  | `CREATE INDEX historico_complementos_carga_idx ON public.historico_complementos USING btree (carga_id)` |
| historico_complementos_pkey | btree | mensagem_id | sim | sim |  | `CREATE UNIQUE INDEX historico_complementos_pkey ON public.historico_complementos USING btree (mensagem_id)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
