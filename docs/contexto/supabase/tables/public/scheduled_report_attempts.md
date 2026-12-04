# public.scheduled_report_attempts

> DASH-084: uma linha por tentativa de envio do relatorio agendado (enviado, parcial, falho ou ja enviado no ciclo).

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
| 2 | `config_id` | `uuid` | não |  |  |  |
| 3 | `occurrence_key` | `text` | não |  |  |  |
| 4 | `status` | `text` | não |  |  | sent = entregue a todos; partial = parte entregue; failed = nada entregue; duplicate = ciclo ja concluido. |
| 5 | `delivered` | `integer` | não | `0` |  |  |
| 6 | `total` | `integer` | não | `0` |  |  |
| 7 | `failed` | `integer` | não | `0` |  |  |
| 8 | `http_status` | `integer` | sim |  |  |  |
| 9 | `error` | `text` | sim |  |  |  |
| 10 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| scheduled_report_attempts_config_id_fkey | FOREIGN KEY | `FOREIGN KEY (config_id) REFERENCES scheduled_report_configs(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| scheduled_report_attempts_delivered_check | CHECK | `CHECK (delivered >= 0)` |  |  | sim |
| scheduled_report_attempts_failed_check | CHECK | `CHECK (failed >= 0)` |  |  | sim |
| scheduled_report_attempts_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| scheduled_report_attempts_status_check | CHECK | `CHECK (status = ANY (ARRAY['sent'::text, 'partial'::text, 'failed'::text, 'duplicate'::text]))` |  |  | sim |
| scheduled_report_attempts_total_check | CHECK | `CHECK (total >= 0)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_scheduled_report_attempts_config | btree | config_id, created_at | não | sim |  | `CREATE INDEX idx_scheduled_report_attempts_config ON public.scheduled_report_attempts USING btree (config_id, created_at DESC)` |
| scheduled_report_attempts_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX scheduled_report_attempts_pkey ON public.scheduled_report_attempts USING btree (id)` |


## Policies (RLS)

### `scheduled_report_attempts_select_scope`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(is_admin_or_supervisor(auth.uid()) OR (EXISTS ( SELECT 1    FROM scheduled_report_configs c   WHERE ((c.id = scheduled_report_attempts.config_id) AND (c.created_by = auth.uid())))))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
