# public.talkx_crm_link_issues

> X036: trilha por contato do vinculo em lote ZAPP -> CRM 360 (status + motivo + data).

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
| 1 | `contact_id` | `uuid` | não |  |  |  |
| 2 | `status` | `text` | não |  |  |  |
| 3 | `external_contact_id` | `text` | sim |  |  |  |
| 4 | `detail` | `text` | sim |  |  |  |
| 5 | `attempts` | `integer` | não | `1` |  |  |
| 6 | `first_seen_at` | `timestamp with time zone` | não | `now()` |  |  |
| 7 | `last_seen_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| talkx_crm_link_issues_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| talkx_crm_link_issues_pkey | PRIMARY KEY | `PRIMARY KEY (contact_id)` |  |  | sim |
| talkx_crm_link_issues_status_check | CHECK | `CHECK (status = ANY (ARRAY['no_phone'::text, 'invalid_phone'::text, 'no_match'::text, 'conflict'::text, 'error'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_talkx_crm_link_issues_status | btree | status, last_seen_at | não | sim |  | `CREATE INDEX idx_talkx_crm_link_issues_status ON public.talkx_crm_link_issues USING btree (status, last_seen_at DESC)` |
| talkx_crm_link_issues_pkey | btree | contact_id | sim | sim |  | `CREATE UNIQUE INDEX talkx_crm_link_issues_pkey ON public.talkx_crm_link_issues USING btree (contact_id)` |


## Policies (RLS)

### `Admins and supervisors read crm link issues`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'supervisor'::app_role))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
