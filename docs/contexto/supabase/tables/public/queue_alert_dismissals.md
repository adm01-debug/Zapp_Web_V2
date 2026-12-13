# public.queue_alert_dismissals

> FILA-PER: historico de dispensa/reexibicao de alerta de fila por usuario. Append-only.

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
| 2 | `queue_id` | `uuid` | não |  |  |  |
| 3 | `alert_type` | `text` | não |  |  |  |
| 4 | `kind` | `text` | não | `'dismiss'::text` |  |  |
| 5 | `severity` | `text` | não | `'warning'::text` |  |  |
| 6 | `metric_value` | `numeric` | sim |  |  |  |
| 7 | `threshold_value` | `numeric` | sim |  |  |  |
| 8 | `profile_id` | `uuid` | não | `auth.uid()` |  |  |
| 9 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| queue_alert_dismissals_alert_type_check | CHECK | `CHECK (alert_type = ANY (ARRAY['waiting_contacts'::text, 'wait_time'::text, 'messages_pending'::text, 'assignment_rate'::text]))` |  |  | sim |
| queue_alert_dismissals_kind_check | CHECK | `CHECK (kind = ANY (ARRAY['dismiss'::text, 'restore'::text]))` |  |  | sim |
| queue_alert_dismissals_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| queue_alert_dismissals_profile_id_fkey | FOREIGN KEY | `FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| queue_alert_dismissals_queue_id_fkey | FOREIGN KEY | `FOREIGN KEY (queue_id) REFERENCES queues(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| queue_alert_dismissals_severity_check | CHECK | `CHECK (severity = ANY (ARRAY['warning'::text, 'critical'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| queue_alert_dismissals_latest_idx | btree | queue_id, alert_type, profile_id, created_at | não | sim |  | `CREATE INDEX queue_alert_dismissals_latest_idx ON public.queue_alert_dismissals USING btree (queue_id, alert_type, profile_id, created_at DESC)` |
| queue_alert_dismissals_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX queue_alert_dismissals_pkey ON public.queue_alert_dismissals USING btree (id)` |


## Policies (RLS)

### `queue_alert_dismissals_own_insert`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `((profile_id = ( SELECT auth.uid() AS uid)) AND (is_admin_or_supervisor(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1    FROM queue_members m   WHERE ((m.queue_id = queue_alert_dismissals.queue_id) AND (m.profile_id = ( SELECT auth.uid() AS uid)) AND m.is_active)))))` |

### `queue_alert_dismissals_own_read`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(profile_id = ( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
