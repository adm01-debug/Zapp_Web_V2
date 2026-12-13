# public.sla_violations

> SLA-ESC: violações de SLA com faixa de escalonamento (150/200/300%% do prazo). Uma ativa por contato+tipo.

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
| 3 | `queue_id` | `uuid` | sim |  |  |  |
| 4 | `assigned_to` | `uuid` | sim |  |  |  |
| 5 | `violation_type` | `text` | não |  |  |  |
| 6 | `escalation_pct` | `integer` | não |  |  |  |
| 7 | `target_minutes` | `integer` | não |  |  |  |
| 8 | `elapsed_minutes` | `integer` | não |  |  |  |
| 9 | `detected_at` | `timestamp with time zone` | não | `now()` |  |  |
| 10 | `resolved_at` | `timestamp with time zone` | sim |  |  |  |
| 11 | `resolved_by` | `uuid` | sim |  |  |  |
| 12 | `notified_at` | `timestamp with time zone` | sim |  |  | SLA-ESC: quando a faixa virou alerta em sla_alert_events. NULL = ainda nao avisada. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| sla_violations_assigned_to_fkey | FOREIGN KEY | `FOREIGN KEY (assigned_to) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| sla_violations_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| sla_violations_elapsed_minutes_check | CHECK | `CHECK (elapsed_minutes >= 0)` |  |  | sim |
| sla_violations_escalation_pct_check | CHECK | `CHECK (escalation_pct = ANY (ARRAY[150, 200, 300]))` |  |  | sim |
| sla_violations_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| sla_violations_queue_id_fkey | FOREIGN KEY | `FOREIGN KEY (queue_id) REFERENCES queues(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| sla_violations_resolved_by_fkey | FOREIGN KEY | `FOREIGN KEY (resolved_by) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| sla_violations_target_minutes_check | CHECK | `CHECK (target_minutes > 0)` |  |  | sim |
| sla_violations_violation_type_check | CHECK | `CHECK (violation_type = ANY (ARRAY['first_response'::text, 'resolution'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| sla_violations_ativos_uidx | btree | contact_id, violation_type | sim | sim | `(resolved_at IS NULL)` | `CREATE UNIQUE INDEX sla_violations_ativos_uidx ON public.sla_violations USING btree (contact_id, violation_type) WHERE (resolved_at IS NULL)` |
| sla_violations_fila_ativa_idx | btree | queue_id, escalation_pct, detected_at | não | sim | `(resolved_at IS NULL)` | `CREATE INDEX sla_violations_fila_ativa_idx ON public.sla_violations USING btree (queue_id, escalation_pct, detected_at DESC) WHERE (resolved_at IS NULL)` |
| sla_violations_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX sla_violations_pkey ON public.sla_violations USING btree (id)` |
| sla_violations_sem_aviso_idx | btree | detected_at | não | sim | `((notified_at IS NULL) AND (resolved_at IS NULL))` | `CREATE INDEX sla_violations_sem_aviso_idx ON public.sla_violations USING btree (detected_at) WHERE ((notified_at IS NULL) AND (resolved_at IS NULL))` |


## Policies (RLS)

### `sla_violations_select_contato_visivel`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `is_contact_visible_to_user(contact_id, auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
