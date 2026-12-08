# public.ai_alert_thresholds

> IA-058: limiar de anomalia por (escopo, alvo, sinal). limiar > 0; abaixo de min_samples o sinal não dispara. alvo_id = '*' vale para todo o escopo.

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
| 1 | `escopo` | `text` | não |  |  |  |
| 2 | `alvo_id` | `text` | não | `'*'::text` |  |  |
| 3 | `sinal` | `text` | não |  |  |  |
| 4 | `limiar` | `numeric` | não |  |  |  |
| 5 | `min_samples` | `integer` | não | `10` |  |  |
| 6 | `habilitado` | `boolean` | não | `true` |  |  |
| 7 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `updated_by` | `uuid` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| ai_alert_thresholds_escopo_check | CHECK | `CHECK (escopo = ANY (ARRAY['usuario'::text, 'departamento'::text, 'capacidade'::text]))` |  |  | sim |
| ai_alert_thresholds_limiar_check | CHECK | `CHECK (limiar > 0::numeric)` |  |  | sim |
| ai_alert_thresholds_min_samples_check | CHECK | `CHECK (min_samples > 0)` |  |  | sim |
| ai_alert_thresholds_pkey | PRIMARY KEY | `PRIMARY KEY (escopo, alvo_id, sinal)` |  |  | sim |
| ai_alert_thresholds_sinal_check | CHECK | `CHECK (sinal = ANY (ARRAY['gasto'::text, 'erros'::text, 'concorrencia'::text]))` |  |  | sim |
| ai_alert_thresholds_updated_by_fkey | FOREIGN KEY | `FOREIGN KEY (updated_by) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| ai_alert_thresholds_pkey | btree | escopo, alvo_id, sinal | sim | sim |  | `CREATE UNIQUE INDEX ai_alert_thresholds_pkey ON public.ai_alert_thresholds USING btree (escopo, alvo_id, sinal)` |


## Policies (RLS)

### `Admin e supervisor leem limiares de ia`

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
