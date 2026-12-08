# public.ai_capability_blocks

> IA-058: bloqueio de UMA capacidade (modality, purpose). Só a linha bloqueada recusa; o resto do sistema atende. Retomada é manual (liberado_em).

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
| 1 | `modality` | `text` | não |  |  |  |
| 2 | `purpose` | `text` | não |  |  |  |
| 3 | `incident_id` | `uuid` | sim |  |  |  |
| 4 | `pause_reason` | `text` | não | `'ai_capability_blocked'::text` |  |  |
| 5 | `status` | `text` | não | `'bloqueada'::text` |  |  |
| 6 | `bloqueado_por` | `uuid` | sim |  |  |  |
| 7 | `bloqueado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `liberado_por` | `uuid` | sim |  |  |  |
| 9 | `liberado_em` | `timestamp with time zone` | sim |  |  |  |
| 10 | `motivo` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ai_capability_blocks_bloqueado_por_fkey | FOREIGN KEY | `FOREIGN KEY (bloqueado_por) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| ai_capability_blocks_incident_id_fkey | FOREIGN KEY | `FOREIGN KEY (incident_id) REFERENCES ai_usage_incidents(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| ai_capability_blocks_liberado_por_fkey | FOREIGN KEY | `FOREIGN KEY (liberado_por) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| ai_capability_blocks_pkey | PRIMARY KEY | `PRIMARY KEY (modality, purpose)` |  |  | sim |
| ai_capability_blocks_status_check | CHECK | `CHECK (status = ANY (ARRAY['bloqueada'::text, 'liberada'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ai_capability_blocks_pkey | btree | modality, purpose | sim | sim |  | `CREATE UNIQUE INDEX ai_capability_blocks_pkey ON public.ai_capability_blocks USING btree (modality, purpose)` |


## Policies (RLS)

### `Admin e supervisor leem bloqueios de ia`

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
