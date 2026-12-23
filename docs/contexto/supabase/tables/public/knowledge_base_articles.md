# public.knowledge_base_articles

> Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.

[CATALOGUE SEMÂNTICO DO PROJETO]
Objeto: public.knowledge_base_articles (tabela). RLS habilitada: t; RLS forçada: f.
Colunas (ordem, tipo e nulabilidade):
1 id uuid NOT NULL [DEFAULT/EXPRESSION DEFINED]
2 title text NOT NULL
3 content text NOT NULL
4 category text NULLABLE [DEFAULT/EXPRESSION DEFINED]
5 tags text[] NULLABLE [DEFAULT/EXPRESSION DEFINED]
6 is_published boolean NULLABLE [DEFAULT/EXPRESSION DEFINED]
7 embedding_status text NULLABLE [DEFAULT/EXPRESSION DEFINED]
8 created_by uuid NULLABLE
9 updated_at timestamp with time zone NULLABLE [DEFAULT/EXPRESSION DEFINED]
10 created_at timestamp with time zone NULLABLE [DEFAULT/EXPRESSION DEFINED]
11 search_vector tsvector NULLABLE GENERATED [DEFAULT/EXPRESSION DEFINED]
Constraints:
knowledge_base_articles_created_by_fkey: FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL
knowledge_base_articles_pkey: PRIMARY KEY (id)
Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo):
"Admins can manage knowledge base" [command=ALL; roles=authenticated; PERMISSIVE]
"Authenticated can view knowledge base" [command=SELECT; roles=authenticated; PERMISSIVE]

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 2 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `title` | `text` | não |  |  |  |
| 3 | `content` | `text` | não |  |  |  |
| 4 | `category` | `text` | sim | `'general'::text` |  |  |
| 5 | `tags` | `text[]` | sim | `'{}'::text[]` |  |  |
| 6 | `is_published` | `boolean` | sim | `true` |  |  |
| 7 | `embedding_status` | `text` | sim | `'pending'::text` |  |  |
| 8 | `created_by` | `uuid` | sim |  |  |  |
| 9 | `updated_at` | `timestamp with time zone` | sim | `now()` |  |  |
| 10 | `created_at` | `timestamp with time zone` | sim | `now()` |  |  |
| 11 | `search_vector` | `tsvector` | sim | `((setweight(to_tsvector('portuguese'::regconfig, COALESCE(title, ''::text)), 'A'::"char") \|\| setweight(to_tsvector('portuguese'::regconfig, COALESCE(category, ''::text)), 'B'::"char")) \|\| setweight(to_tsvector('portuguese'::regconfig, COALESCE(content, ''::text)), 'C'::"char"))` | s |  |
| 12 | `content_sha256` | `text` | sim |  |  | IA-083: sha256 do texto extraido do documento de origem (null para artigo escrito a mao) |
| 13 | `chunk_count` | `integer` | não | `0` |  | IA-083: numero de trechos recuperaveis gerados na extracao (0 para artigo escrito a mao) |
| 14 | `source_origin` | `text` | sim |  |  | IA-083: bucket/caminho no storage de onde o documento foi extraido |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| knowledge_base_articles_created_by_fkey | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| knowledge_base_articles_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.knowledge_base_chunks | knowledge_base_chunks_article_id_fkey | article_id | CASCADE |
| public.knowledge_base_files | knowledge_base_files_article_id_fkey | article_id | CASCADE |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_kb_articles_content_sha256 | btree | content_sha256 | não | sim | `(content_sha256 IS NOT NULL)` | `CREATE INDEX idx_kb_articles_content_sha256 ON public.knowledge_base_articles USING btree (content_sha256) WHERE (content_sha256 IS NOT NULL)` |
| idx_kb_articles_search | gin | search_vector | não | sim |  | `CREATE INDEX idx_kb_articles_search ON public.knowledge_base_articles USING gin (search_vector)` |
| idx_knowledge_base_articles_created_by | btree | created_by | não | sim |  | `CREATE INDEX idx_knowledge_base_articles_created_by ON public.knowledge_base_articles USING btree (created_by)` |
| knowledge_base_articles_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX knowledge_base_articles_pkey ON public.knowledge_base_articles USING btree (id)` |


## Policies (RLS)

### `Admins can manage knowledge base`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(( SELECT auth.uid() AS uid))` |
| WITH CHECK | `is_admin_or_supervisor(( SELECT auth.uid() AS uid))` |

### `Authenticated can view knowledge base`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((is_published = true) OR is_admin_or_supervisor(( SELECT auth.uid() AS uid)))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| update_kb_articles_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

_nenhum_
