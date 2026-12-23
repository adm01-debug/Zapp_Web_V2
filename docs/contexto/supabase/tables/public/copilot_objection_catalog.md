# public.copilot_objection_catalog

> Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.

[CATALOGUE SEMÂNTICO DO PROJETO]
Objeto: public.copilot_objection_catalog (tabela). RLS habilitada: t; RLS forçada: f.
Colunas (ordem, tipo e nulabilidade):
1 id uuid NOT NULL [DEFAULT/EXPRESSION DEFINED]
2 conversation_id uuid NOT NULL
3 objection_type text NOT NULL
4 treatment_text text NOT NULL
5 submitted_by uuid NOT NULL
6 status text NOT NULL [DEFAULT/EXPRESSION DEFINED]
7 created_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
Constraints:
copilot_objection_catalog_pkey: PRIMARY KEY (id)
Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo):
copilot_objection_catalog_insert [command=INSERT; roles=authenticated; PERMISSIVE]
copilot_objection_catalog_select [command=SELECT; roles=authenticated; PERMISSIVE]

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `conversation_id` | `uuid` | não |  |  |  |
| 3 | `objection_type` | `text` | não |  |  |  |
| 4 | `treatment_text` | `text` | não |  |  |  |
| 5 | `submitted_by` | `uuid` | não |  |  |  |
| 6 | `status` | `text` | não | `'pending_review'::text` |  |  |
| 7 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `reviewed_by` | `uuid` | sim |  |  |  |
| 9 | `reviewed_at` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| copilot_objection_catalog_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| copilot_objection_catalog_status_check | CHECK | `CHECK (status = ANY (ARRAY['pending_review'::text, 'approved'::text, 'rejected'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| copilot_objection_catalog_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX copilot_objection_catalog_pkey ON public.copilot_objection_catalog USING btree (id)` |
| copilot_objection_catalog_status_created_idx | btree | status, created_at | não | sim |  | `CREATE INDEX copilot_objection_catalog_status_created_idx ON public.copilot_objection_catalog USING btree (status, created_at DESC)` |


## Policies (RLS)

### `copilot_objection_catalog_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `((submitted_by = auth.uid()) AND (status = 'pending_review'::text) AND (reviewed_by IS NULL))` |

### `copilot_objection_catalog_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((status = 'approved'::text) OR (submitted_by = auth.uid()) OR is_admin_or_supervisor(auth.uid()))` |
| WITH CHECK |  |

### `copilot_objection_catalog_update`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK | `(is_admin_or_supervisor(auth.uid()) AND (reviewed_by = auth.uid()))` |


## Triggers

_nenhum_


## Grants

_nenhum_
