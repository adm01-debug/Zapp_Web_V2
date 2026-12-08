# public.ai_usage_incidents

> IA-058: incidente de anomalia de consumo. Identidade = (escopo, alvo_id, sinal, janela). Ciclo: aberto -> reconhecido -> resolvido; reincidência reabre.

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
| 2 | `escopo` | `text` | não |  |  |  |
| 3 | `alvo_id` | `text` | não |  |  |  |
| 4 | `sinal` | `text` | não |  |  |  |
| 5 | `janela` | `timestamp with time zone` | não |  |  |  |
| 6 | `modality` | `text` | sim |  |  |  |
| 7 | `purpose` | `text` | sim |  |  |  |
| 8 | `status` | `text` | não | `'aberto'::text` |  |  |
| 9 | `severidade` | `text` | não | `'aviso'::text` |  |  |
| 10 | `valor` | `numeric` | não |  |  |  |
| 11 | `limiar` | `numeric` | não |  |  |  |
| 12 | `samples` | `integer` | não | `0` |  |  |
| 13 | `ocorrencias` | `integer` | não | `1` |  |  |
| 14 | `ultima_deteccao` | `timestamp with time zone` | não | `now()` |  |  |
| 15 | `reconhecido_por` | `uuid` | sim |  |  |  |
| 16 | `reconhecido_em` | `timestamp with time zone` | sim |  |  |  |
| 17 | `resolvido_em` | `timestamp with time zone` | sim |  |  |  |
| 18 | `detalhe` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 19 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ai_usage_incidents_escopo_check | CHECK | `CHECK (escopo = ANY (ARRAY['usuario'::text, 'departamento'::text, 'capacidade'::text]))` |  |  | sim |
| ai_usage_incidents_identidade_key | UNIQUE | `UNIQUE (escopo, alvo_id, sinal, janela)` |  |  | sim |
| ai_usage_incidents_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| ai_usage_incidents_reconhecido_por_fkey | FOREIGN KEY | `FOREIGN KEY (reconhecido_por) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| ai_usage_incidents_severidade_check | CHECK | `CHECK (severidade = ANY (ARRAY['aviso'::text, 'critico'::text]))` |  |  | sim |
| ai_usage_incidents_sinal_check | CHECK | `CHECK (sinal = ANY (ARRAY['gasto'::text, 'erros'::text, 'concorrencia'::text]))` |  |  | sim |
| ai_usage_incidents_status_check | CHECK | `CHECK (status = ANY (ARRAY['aberto'::text, 'reconhecido'::text, 'resolvido'::text]))` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.ai_capability_blocks | ai_capability_blocks_incident_id_fkey | incident_id | SET NULL |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ai_usage_incidents_identidade_key | btree | escopo, alvo_id, sinal, janela | sim | sim |  | `CREATE UNIQUE INDEX ai_usage_incidents_identidade_key ON public.ai_usage_incidents USING btree (escopo, alvo_id, sinal, janela)` |
| ai_usage_incidents_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX ai_usage_incidents_pkey ON public.ai_usage_incidents USING btree (id)` |
| idx_ai_usage_incidents_abertos | btree | janela | não | sim | `(status <> 'resolvido'::text)` | `CREATE INDEX idx_ai_usage_incidents_abertos ON public.ai_usage_incidents USING btree (janela DESC) WHERE (status <> 'resolvido'::text)` |
| idx_ai_usage_incidents_capacidade | btree | modality, purpose | não | sim | `(status <> 'resolvido'::text)` | `CREATE INDEX idx_ai_usage_incidents_capacidade ON public.ai_usage_incidents USING btree (modality, purpose) WHERE (status <> 'resolvido'::text)` |


## Policies (RLS)

### `Admin e supervisor leem incidentes de ia`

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
