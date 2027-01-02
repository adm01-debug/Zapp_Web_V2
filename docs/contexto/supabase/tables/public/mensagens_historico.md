# public.mensagens_historico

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
| 2 | `conversa_id` | `uuid` | não |  |  |  |
| 3 | `atendimento_id` | `uuid` | não |  |  |  |
| 4 | `criada_em` | `timestamp with time zone` | não |  |  |  |
| 5 | `ordem` | `integer` | não |  |  |  |
| 6 | `autor` | `text` | não |  |  |  |
| 7 | `atendente_codigo` | `text` | sim |  |  |  |
| 8 | `atendente_nome` | `text` | sim |  |  |  |
| 9 | `tipo` | `text` | não |  |  |  |
| 10 | `tipo_origem` | `text` | não |  |  |  |
| 11 | `conteudo` | `text` | não |  |  |  |
| 12 | `arquivo_sha256` | `text` | sim |  |  |  |
| 13 | `aviso` | `text` | sim |  |  |  |
| 14 | `nota_interna` | `boolean` | não | `false` |  |  |
| 15 | `apagada` | `boolean` | não | `false` |  |  |
| 16 | `possivel_repetida` | `boolean` | não | `false` |  |  |
| 17 | `message_id` | `uuid` | sim |  |  | Preenchido quando a mensagem já estava no Zapp: a tela mostra a de public.messages e, se ela for apagada ou expurgada por prazo, volta a mostrar esta. |
| 18 | `dados` | `jsonb` | sim |  |  |  |
| 19 | `carga_id` | `uuid` | não |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| mensagens_historico_arquivo_sha256_fkey | FOREIGN KEY | `FOREIGN KEY (arquivo_sha256) REFERENCES historico_arquivos(sha256) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| mensagens_historico_autor_check | CHECK | `CHECK (autor = ANY (ARRAY['cliente'::text, 'atendente'::text]))` |  |  | sim |
| mensagens_historico_carga_id_fkey | FOREIGN KEY | `FOREIGN KEY (carga_id) REFERENCES historico_cargas(id)` | NO ACTION | NO ACTION | sim |
| mensagens_historico_check | CHECK | `CHECK (NOT (message_id IS NOT NULL AND possivel_repetida))` |  |  | sim |
| mensagens_historico_conversa_id_fkey | FOREIGN KEY | `FOREIGN KEY (conversa_id) REFERENCES historico_conversas(id) ON DELETE RESTRICT` | RESTRICT | NO ACTION | sim |
| mensagens_historico_ordem_check | CHECK | `CHECK (ordem >= 0)` |  |  | sim |
| mensagens_historico_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| mensagens_historico_tipo_check | CHECK | `CHECK (tipo = ANY (ARRAY['text'::text, 'image'::text, 'audio'::text, 'video'::text, 'document'::text, 'sticker'::text, 'location'::text, 'contact'::text, 'indisponivel'::text]))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.historico_ajustes | historico_ajustes_mensagem_id_fkey | mensagem_id | RESTRICT |
| public.historico_complementos | historico_complementos_mensagem_id_fkey | mensagem_id | RESTRICT |
| public.historico_outro_numero | historico_outro_numero_mensagem_id_fkey | mensagem_id | RESTRICT |
| public.historico_reacoes | historico_reacoes_mensagem_id_fkey | mensagem_id | RESTRICT |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| mensagens_historico_arquivo_idx | btree | arquivo_sha256 | não | sim | `(arquivo_sha256 IS NOT NULL)` | `CREATE INDEX mensagens_historico_arquivo_idx ON public.mensagens_historico USING btree (arquivo_sha256) WHERE (arquivo_sha256 IS NOT NULL)` |
| mensagens_historico_carga_idx | btree | carga_id | não | sim |  | `CREATE INDEX mensagens_historico_carga_idx ON public.mensagens_historico USING btree (carga_id)` |
| mensagens_historico_data_idx | btree | criada_em, id | não | sim |  | `CREATE INDEX mensagens_historico_data_idx ON public.mensagens_historico USING btree (criada_em DESC, id DESC)` |
| mensagens_historico_linha_idx | btree | conversa_id, criada_em, ordem | não | sim |  | `CREATE INDEX mensagens_historico_linha_idx ON public.mensagens_historico USING btree (conversa_id, criada_em DESC, ordem DESC)` |
| mensagens_historico_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX mensagens_historico_pkey ON public.mensagens_historico USING btree (id)` |
| mensagens_historico_texto_idx | gin | conteudo | não | sim |  | `CREATE INDEX mensagens_historico_texto_idx ON public.mensagens_historico USING gin (conteudo extensions.gin_trgm_ops)` |
| mensagens_historico_tipo_idx | btree | tipo, criada_em | não | sim |  | `CREATE INDEX mensagens_historico_tipo_idx ON public.mensagens_historico USING btree (tipo, criada_em DESC)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| mensagens_historico_protegida | BEFORE | DELETE OR UPDATE | ROW | enabled | public.historico_nao_se_apaga |
| mensagens_historico_sem_truncate | BEFORE | TRUNCATE | STATEMENT | enabled | public.historico_nao_se_apaga |


## Grants

_nenhum_
