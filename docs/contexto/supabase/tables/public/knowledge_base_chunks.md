# public.knowledge_base_chunks

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 1 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `article_id` | `uuid` | não |  |  |  |
| 3 | `chunk_index` | `integer` | não |  |  |  |
| 4 | `content` | `text` | não |  |  |  |
| 5 | `char_start` | `integer` | não |  |  |  |
| 6 | `char_end` | `integer` | não |  |  |  |
| 7 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| knowledge_base_chunks_article_id_fkey | FOREIGN KEY | `FOREIGN KEY (article_id) REFERENCES knowledge_base_articles(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| knowledge_base_chunks_intervalo_ck | CHECK | `CHECK (char_end > char_start)` |  |  | sim |
| knowledge_base_chunks_ordem_uk | UNIQUE | `UNIQUE (article_id, chunk_index)` |  |  | sim |
| knowledge_base_chunks_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| knowledge_base_chunks_ordem_uk | btree | article_id, chunk_index | sim | sim |  | `CREATE UNIQUE INDEX knowledge_base_chunks_ordem_uk ON public.knowledge_base_chunks USING btree (article_id, chunk_index)` |
| knowledge_base_chunks_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX knowledge_base_chunks_pkey ON public.knowledge_base_chunks USING btree (id)` |


## Policies (RLS)

### `kb_chunks_leitura_publicada`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM knowledge_base_articles a   WHERE ((a.id = knowledge_base_chunks.article_id) AND ((a.is_published = true) OR is_admin_or_supervisor(auth.uid())))))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
