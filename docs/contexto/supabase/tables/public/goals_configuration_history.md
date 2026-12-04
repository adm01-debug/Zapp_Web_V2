# public.goals_configuration_history

> DASH-056 — histórico imutável das metas: cada mudança fecha a versão anterior (valid_to) e abre a nova (valid_from).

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
| 2 | `goal_configuration_id` | `uuid` | não |  |  |  |
| 3 | `profile_id` | `uuid` | sim |  |  |  |
| 4 | `queue_id` | `uuid` | sim |  |  |  |
| 5 | `goal_type` | `text` | não |  |  |  |
| 6 | `daily_target` | `integer` | não |  |  |  |
| 7 | `weekly_target` | `integer` | não |  |  |  |
| 8 | `monthly_target` | `integer` | não |  |  |  |
| 9 | `is_active` | `boolean` | não |  |  |  |
| 10 | `valid_from` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `valid_to` | `timestamp with time zone` | sim |  |  |  |
| 12 | `changed_by` | `uuid` | sim |  |  | Perfil que fez a mudança; NULL quando veio de automação/service role. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| goals_configuration_history_changed_by_fkey | FOREIGN KEY | `FOREIGN KEY (changed_by) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| goals_configuration_history_goal_configuration_id_fkey | FOREIGN KEY | `FOREIGN KEY (goal_configuration_id) REFERENCES goals_configurations(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| goals_configuration_history_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| goals_configuration_history_profile_id_fkey | FOREIGN KEY | `FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| goals_configuration_history_queue_id_fkey | FOREIGN KEY | `FOREIGN KEY (queue_id) REFERENCES queues(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| goals_history_owner_check | CHECK | `CHECK (profile_id IS NOT NULL AND queue_id IS NULL OR profile_id IS NULL AND queue_id IS NOT NULL)` |  |  | sim |
| goals_history_period_check | CHECK | `CHECK (valid_to IS NULL OR valid_to > valid_from)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| goals_configuration_history_aberta_uidx | btree | goal_configuration_id | sim | sim | `(valid_to IS NULL)` | `CREATE UNIQUE INDEX goals_configuration_history_aberta_uidx ON public.goals_configuration_history USING btree (goal_configuration_id) WHERE (valid_to IS NULL)` |
| goals_configuration_history_owner_idx | btree | profile_id, goal_type, valid_from | não | sim |  | `CREATE INDEX goals_configuration_history_owner_idx ON public.goals_configuration_history USING btree (profile_id, goal_type, valid_from DESC)` |
| goals_configuration_history_owner_queue_idx | btree | queue_id, goal_type, valid_from | não | sim |  | `CREATE INDEX goals_configuration_history_owner_queue_idx ON public.goals_configuration_history USING btree (queue_id, goal_type, valid_from DESC)` |
| goals_configuration_history_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX goals_configuration_history_pkey ON public.goals_configuration_history USING btree (id)` |


## Policies (RLS)

### `Metas: historico visivel para quem ve a meta`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `((profile_id IN ( SELECT profiles.id    FROM profiles   WHERE (profiles.user_id = auth.uid()))) OR (queue_id IN ( SELECT qm.queue_id    FROM (queue_members qm      JOIN profiles p ON ((p.id = qm.profile_id)))   WHERE (p.user_id = auth.uid()))) OR is_admin_or_supervisor(auth.uid()))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
