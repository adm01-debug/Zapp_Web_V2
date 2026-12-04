# public.contact_consent_history

> CS1: consentimento LGPD por contato — uma linha por mudança aceita, com autor, data, de/para e origem.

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
| 2 | `contact_id` | `uuid` | não |  |  |  |
| 3 | `from_status` | `text` | sim |  |  |  |
| 4 | `to_status` | `text` | não |  |  |  |
| 5 | `source` | `text` | não | `'system'::text` |  |  |
| 6 | `changed_by` | `uuid` | sim |  |  |  |
| 7 | `note` | `text` | sim |  |  |  |
| 8 | `changed_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| contact_consent_history_changed_by_fkey | FOREIGN KEY | `FOREIGN KEY (changed_by) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| contact_consent_history_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| contact_consent_history_from_status_check | CHECK | `CHECK (from_status IS NULL OR (from_status = ANY (ARRAY['granted'::text, 'unknown'::text, 'revoked'::text])))` |  |  | sim |
| contact_consent_history_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| contact_consent_history_source_check | CHECK | `CHECK (source = ANY (ARRAY['admin'::text, 'agent'::text, 'system'::text]))` |  |  | sim |
| contact_consent_history_to_status_check | CHECK | `CHECK (to_status = ANY (ARRAY['granted'::text, 'unknown'::text, 'revoked'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| contact_consent_history_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX contact_consent_history_pkey ON public.contact_consent_history USING btree (id)` |
| idx_contact_consent_history_contact | btree | contact_id, changed_at | não | sim |  | `CREATE INDEX idx_contact_consent_history_contact ON public.contact_consent_history USING btree (contact_id, changed_at DESC)` |


## Policies (RLS)

### `contact_consent_history_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_admin_or_supervisor(auth.uid()) OR (contact_id IN ( SELECT c.id    FROM contacts c   WHERE (c.assigned_to IN ( SELECT get_visible_agent_ids(auth.uid()) AS get_visible_agent_ids)))))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
