# public.ai_suggestion_outcomes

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
| 2 | `request_id` | `text` | não |  |  |  |
| 3 | `capability` | `text` | não | `'resposta_rapida'::text` |  |  |
| 4 | `event` | `text` | não |  |  |  |
| 5 | `contact_id` | `uuid` | sim |  |  |  |
| 6 | `suggestion_count` | `integer` | sim |  |  |  |
| 7 | `suggestion_index` | `integer` | sim |  |  |  |
| 8 | `suggestion_type` | `text` | sim |  |  |  |
| 9 | `discard_reason` | `text` | sim |  |  |  |
| 10 | `latency_ms` | `integer` | sim |  |  |  |
| 11 | `created_by` | `uuid` | não | `auth.uid()` |  |  |
| 12 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ai_suggestion_outcomes_created_by_fkey | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES auth.users(id)` | NO ACTION | NO ACTION | sim |
| ai_suggestion_outcomes_discard_reason_check | CHECK | `CHECK (discard_reason IS NULL OR (discard_reason = ANY (ARRAY['fechou'::text, 'regerou'::text, 'trocou_contato'::text, 'desmontou'::text, 'outro'::text])))` |  |  | sim |
| ai_suggestion_outcomes_event_check | CHECK | `CHECK (event = ANY (ARRAY['generated'::text, 'accepted'::text, 'discarded'::text]))` |  |  | sim |
| ai_suggestion_outcomes_event_shape_check | CHECK | `CHECK (event = 'generated'::text AND suggestion_count IS NOT NULL AND discard_reason IS NULL AND suggestion_index IS NULL OR event = 'accepted'::text AND suggestion_index IS NOT NULL AND discard_reason IS NULL OR event = 'discarded'::text AND discard_reason IS NOT NULL AND suggestion_index IS NULL)` |  |  | sim |
| ai_suggestion_outcomes_latency_check | CHECK | `CHECK (latency_ms IS NULL OR latency_ms >= 0 AND latency_ms <= 86400000)` |  |  | sim |
| ai_suggestion_outcomes_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| ai_suggestion_outcomes_request_id_check | CHECK | `CHECK (char_length(request_id) >= 1 AND char_length(request_id) <= 64)` |  |  | sim |
| ai_suggestion_outcomes_suggestion_count_check | CHECK | `CHECK (suggestion_count IS NULL OR suggestion_count >= 0 AND suggestion_count <= 50)` |  |  | sim |
| ai_suggestion_outcomes_suggestion_index_check | CHECK | `CHECK (suggestion_index IS NULL OR suggestion_index >= 0 AND suggestion_index <= 49)` |  |  | sim |
| ai_suggestion_outcomes_suggestion_type_check | CHECK | `CHECK (suggestion_type IS NULL OR (suggestion_type = ANY (ARRAY['direct'::text, 'empathetic'::text, 'followup'::text])))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ai_suggestion_outcomes_created_at_idx | btree | created_at | não | sim |  | `CREATE INDEX ai_suggestion_outcomes_created_at_idx ON public.ai_suggestion_outcomes USING btree (created_at DESC)` |
| ai_suggestion_outcomes_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX ai_suggestion_outcomes_pkey ON public.ai_suggestion_outcomes USING btree (id)` |


## Policies (RLS)

### `ai_suggestion_outcomes_insert_own`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(created_by = ( SELECT auth.uid() AS uid))` |


## Triggers

_nenhum_


## Grants

_nenhum_
