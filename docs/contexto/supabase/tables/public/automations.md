# public.automations

> Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.

[CATALOGUE SEMÂNTICO DO PROJETO]
Objeto: public.automations (tabela). RLS habilitada: t; RLS forçada: f.
Colunas (ordem, tipo e nulabilidade):
1 id uuid NOT NULL [DEFAULT/EXPRESSION DEFINED]
2 name text NOT NULL
3 description text NULLABLE [DEFAULT/EXPRESSION DEFINED]
4 is_active boolean NOT NULL [DEFAULT/EXPRESSION DEFINED]
5 trigger_type text NOT NULL [DEFAULT/EXPRESSION DEFINED]
6 trigger_config jsonb NOT NULL [DEFAULT/EXPRESSION DEFINED]
7 actions jsonb NOT NULL [DEFAULT/EXPRESSION DEFINED]
8 created_by uuid NULLABLE
9 last_triggered_at timestamp with time zone NULLABLE
10 trigger_count integer NOT NULL [DEFAULT/EXPRESSION DEFINED]
11 created_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
12 updated_at timestamp with time zone NOT NULL [DEFAULT/EXPRESSION DEFINED]
Constraints:
automations_created_by_fkey: FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL
automations_pkey: PRIMARY KEY (id)
Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo):
"Admin/supervisor can create automations" [command=INSERT; roles=authenticated; PERMISSIVE]
"Admin/supervisor can delete automations" [command=DELETE; roles=authenticated; PERMISSIVE]
"Admin/supervisor can update automations" [command=UPDATE; roles=authenticated; PERMISSIVE]
"Automations visible to admins only" [command=SELECT; roles=authenticated; PERMISSIVE]

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `name` | `text` | não |  |  |  |
| 3 | `description` | `text` | sim | `''::text` |  |  |
| 4 | `is_active` | `boolean` | não | `true` |  |  |
| 5 | `trigger_type` | `text` | não | `'new_message'::text` |  |  |
| 6 | `trigger_config` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 7 | `actions` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 8 | `created_by` | `uuid` | sim |  |  |  |
| 9 | `last_triggered_at` | `timestamp with time zone` | sim |  |  |  |
| 10 | `trigger_count` | `integer` | não | `0` |  |  |
| 11 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| automations_created_by_fkey | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| automations_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.automation_executions | automation_executions_automation_id_fkey | automation_id | CASCADE |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| automations_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX automations_pkey ON public.automations USING btree (id)` |
| idx_automations_created_by | btree | created_by | não | sim |  | `CREATE INDEX idx_automations_created_by ON public.automations USING btree (created_by)` |


## Policies (RLS)

### `Admin/supervisor can create automations`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `is_admin_or_supervisor(( SELECT auth.uid() AS uid))` |

### `Admin/supervisor can delete automations`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |

### `Admin/supervisor can update automations`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(( SELECT auth.uid() AS uid))` |
| WITH CHECK | `is_admin_or_supervisor(( SELECT auth.uid() AS uid))` |

### `Automations visible to admins only`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_admin_or_supervisor(( SELECT auth.uid() AS uid))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| update_automations_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

_nenhum_
