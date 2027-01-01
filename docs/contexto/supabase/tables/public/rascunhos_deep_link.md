# public.rascunhos_deep_link

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `criador_id` | `uuid` | não | `auth.uid()` |  |  |
| 3 | `destinatario` | `text` | não |  |  |  |
| 4 | `origem` | `text` | sim |  |  |  |
| 5 | `ref` | `text` | sim |  |  |  |
| 6 | `texto` | `text` | não |  |  |  |
| 7 | `referencia` | `text` | não |  |  |  |
| 8 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 9 | `valido_ate` | `timestamp with time zone` | não | `(now() + '24:00:00'::interval)` |  |  |
| 10 | `consumido_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| rascunhos_deep_link_destinatario_check | CHECK | `CHECK (destinatario ~ '^[0-9]{8,15}$'::text)` |  |  | sim |
| rascunhos_deep_link_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| rascunhos_deep_link_referencia_check | CHECK | `CHECK (referencia ~ '^[0-9a-f]{32}$'::text)` |  |  | sim |
| rascunhos_deep_link_referencia_key | UNIQUE | `UNIQUE (referencia)` |  |  | sim |
| rascunhos_deep_link_texto_check | CHECK | `CHECK (char_length(texto) >= 1 AND char_length(texto) <= 2000)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| rascunhos_deep_link_criador_idx | btree | criador_id | não | sim |  | `CREATE INDEX rascunhos_deep_link_criador_idx ON public.rascunhos_deep_link USING btree (criador_id)` |
| rascunhos_deep_link_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX rascunhos_deep_link_pkey ON public.rascunhos_deep_link USING btree (id)` |
| rascunhos_deep_link_referencia_key | btree | referencia | sim | sim |  | `CREATE UNIQUE INDEX rascunhos_deep_link_referencia_key ON public.rascunhos_deep_link USING btree (referencia)` |
| rascunhos_deep_link_validade_idx | btree | valido_ate | não | sim | `(consumido_em IS NULL)` | `CREATE INDEX rascunhos_deep_link_validade_idx ON public.rascunhos_deep_link USING btree (valido_ate) WHERE (consumido_em IS NULL)` |


## Policies (RLS)

### `rascunhos_deep_link_apagar_do_criador`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(criador_id = auth.uid())` |
| WITH CHECK |  |

### `rascunhos_deep_link_criar_do_criador`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(criador_id = auth.uid())` |

### `rascunhos_deep_link_do_criador`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(criador_id = auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
