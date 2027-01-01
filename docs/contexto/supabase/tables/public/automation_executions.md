# public.automation_executions

> Trilha de execucao das automacoes: uma linha por disparo, com trigger_type, event_key, matched_keyword e o que foi planejado, aplicado e pulado (actions_planned/applied/skipped em jsonb) mais o erro, quando houve. Escrita por run_automations (SECURITY DEFINER); leitura so de admin ou supervisor, pela policy "Authenticated can view automation executions". [SEM TELA: intencional por ora] O historico tem leitor natural em src/components/automations/AutomationsManager.tsx, mas em 26/12/2026 public.automations tem 0 linhas — sem automacao cadastrada o painel abriria vazio. Rever quando a primeira automacao for cadastrada.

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
| 2 | `automation_id` | `uuid` | não |  |  |  |
| 3 | `contact_id` | `uuid` | sim |  |  |  |
| 4 | `trigger_type` | `text` | não |  |  |  |
| 5 | `event_key` | `text` | não |  |  |  |
| 6 | `matched_keyword` | `text` | sim |  |  |  |
| 7 | `actions_planned` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 8 | `actions_applied` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 9 | `actions_skipped` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 10 | `error` | `text` | sim |  |  |  |
| 11 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `idempotentes` | `integer` | não | `0` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| automation_executions_automation_id_fkey | FOREIGN KEY | `FOREIGN KEY (automation_id) REFERENCES automations(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| automation_executions_contact_id_fkey | FOREIGN KEY | `FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| automation_executions_event_key_key | UNIQUE | `UNIQUE (automation_id, event_key)` |  |  | sim |
| automation_executions_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| automation_executions_event_key_key | btree | automation_id, event_key | sim | sim |  | `CREATE UNIQUE INDEX automation_executions_event_key_key ON public.automation_executions USING btree (automation_id, event_key)` |
| automation_executions_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX automation_executions_pkey ON public.automation_executions USING btree (id)` |
| idx_automation_executions_automation_created | btree | automation_id, created_at | não | sim |  | `CREATE INDEX idx_automation_executions_automation_created ON public.automation_executions USING btree (automation_id, created_at DESC)` |
| idx_automation_executions_contact_created | btree | contact_id, created_at | não | sim |  | `CREATE INDEX idx_automation_executions_contact_created ON public.automation_executions USING btree (contact_id, created_at DESC)` |


## Policies (RLS)

### `Authenticated can view automation executions`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
