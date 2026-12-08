# public.talkx_segment_count_history

> Talk X (X103): tamanho do publico elegivel de cada segmento, um ponto por dia (segment_id + counted_on). Gravado pela rotina talkx_snapshot_segment_counts; o cliente so le.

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
| 2 | `segment_id` | `uuid` | não |  |  |  |
| 3 | `counted_on` | `date` | não |  |  |  |
| 4 | `contact_count` | `integer` | não | `0` |  | Talk X (X103): contatos elegiveis do segmento no dia (mesmo criterio do snapshot de campanha: fora deletados/legado, telefone invalido e suprimidos). |
| 5 | `revision` | `integer` | sim |  |  | Talk X (X103): revisao publicada do segmento no dia da medicao (null quando ainda nao havia publicacao). |
| 6 | `captured_at` | `timestamp with time zone` | não | `now()` |  | Talk X (X103): instante em que a medicao rodou (o dia e o de counted_on, fuso America/Sao_Paulo). |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| talkx_segment_count_history_contact_count_check | CHECK | `CHECK (contact_count >= 0)` |  |  | sim |
| talkx_segment_count_history_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| talkx_segment_count_history_segment_day_key | UNIQUE | `UNIQUE (segment_id, counted_on)` |  |  | sim |
| talkx_segment_count_history_segment_id_fkey | FOREIGN KEY | `FOREIGN KEY (segment_id) REFERENCES talkx_segments(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_talkx_segment_count_history_segment_day | btree | segment_id, counted_on | não | sim |  | `CREATE INDEX idx_talkx_segment_count_history_segment_day ON public.talkx_segment_count_history USING btree (segment_id, counted_on DESC)` |
| talkx_segment_count_history_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX talkx_segment_count_history_pkey ON public.talkx_segment_count_history USING btree (id)` |
| talkx_segment_count_history_segment_day_key | btree | segment_id, counted_on | sim | sim |  | `CREATE UNIQUE INDEX talkx_segment_count_history_segment_day_key ON public.talkx_segment_count_history USING btree (segment_id, counted_on)` |


## Policies (RLS)

### `talkx_segment_count_history_select`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(EXISTS ( SELECT 1    FROM talkx_segments s   WHERE ((s.id = talkx_segment_count_history.segment_id) AND ((s.created_by = ( SELECT p.id            FROM profiles p           WHERE (p.user_id = auth.uid())          LIMIT 1)) OR is_admin_or_supervisor(auth.uid())))))` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

_nenhum_
