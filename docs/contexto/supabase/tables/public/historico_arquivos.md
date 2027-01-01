# public.historico_arquivos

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
| 1 | `sha256` | `text` | não |  |  |  |
| 2 | `caminho` | `text` | não |  |  |  |
| 3 | `bytes` | `bigint` | não |  |  |  |
| 4 | `mimetype` | `text` | não |  |  |  |
| 5 | `enviado_em` | `timestamp with time zone` | sim |  |  | Preenchido só depois de o arquivo estar no Storage com tamanho conferido. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_arquivos_bytes_check | CHECK | `CHECK (bytes > 0)` |  |  | sim |
| historico_arquivos_caminho_key | UNIQUE | `UNIQUE (caminho)` |  |  | sim |
| historico_arquivos_pkey | PRIMARY KEY | `PRIMARY KEY (sha256)` |  |  | sim |
| historico_arquivos_sha256_check | CHECK | `CHECK (sha256 ~ '^[0-9a-f]{64}$'::text)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.historico_complementos | historico_complementos_arquivo_sha256_fkey | arquivo_sha256 | RESTRICT |
| public.mensagens_historico | mensagens_historico_arquivo_sha256_fkey | arquivo_sha256 | RESTRICT |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_arquivos_caminho_key | btree | caminho | sim | sim |  | `CREATE UNIQUE INDEX historico_arquivos_caminho_key ON public.historico_arquivos USING btree (caminho)` |
| historico_arquivos_pkey | btree | sha256 | sim | sim |  | `CREATE UNIQUE INDEX historico_arquivos_pkey ON public.historico_arquivos USING btree (sha256)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| historico_arquivos_protegida | BEFORE | DELETE | ROW | enabled | public.historico_nao_se_apaga |


## Grants

_nenhum_
