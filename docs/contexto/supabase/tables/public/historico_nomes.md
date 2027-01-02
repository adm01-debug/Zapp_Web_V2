# public.historico_nomes

> Assinatura ou título antigo (minúsculo, sem espaço sobrando) e a forma atual, de quem mudou de nome.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `antigo` | `text` | não |  |  |  |
| 2 | `atual` | `text` | não |  |  |  |
| 3 | `so_equipe` | `boolean` | não | `false` |  |  |
| 4 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| historico_nomes_antigo_check | CHECK | `CHECK (antigo = lower(btrim(regexp_replace(antigo, '\s+'::text, ' '::text, 'g'::text))) AND antigo <> ''::text)` |  |  | sim |
| historico_nomes_atual_check | CHECK | `CHECK (btrim(atual) <> ''::text AND POSITION(('*'::text) IN (atual)) = 0)` |  |  | sim |
| historico_nomes_pkey | PRIMARY KEY | `PRIMARY KEY (antigo)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| historico_nomes_pkey | btree | antigo | sim | sim |  | `CREATE UNIQUE INDEX historico_nomes_pkey ON public.historico_nomes USING btree (antigo)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

_nenhum_
