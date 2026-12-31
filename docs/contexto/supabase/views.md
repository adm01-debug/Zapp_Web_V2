# Views


## ops._relation_dictionary_base (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de |  |
| populada | n/a |
| comentário | Base privada de metadados de catálogo; não contém valores de linhas da aplicação. Alimenta os dicionários separados.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: ops._relation_dictionary_base (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 dictionary_scope text NULLABLE 2 schema_name name NULLABLE 3 object_name name NULLABLE 4 object_type text NULLABLE 5 object_description text NULLABLE 6 rls_enabled boolean NULLABLE 7 rls_forced boolean NULLABLE 8 rls_policy_count integer NULLABLE 9 estimated_rows bigint NULLABLE 10 ordinal_position integer NULLABLE 11 column_name name NULLABLE 12 data_type text NULLABLE 13 is_nullable boolean NULLABLE 14 identity_generation "char" NULLABLE 15 generated_kind "char" NULLABLE 16 default_or_generation_expression text NULLABLE 17 column_description text NULLABLE 18 primary_key_constraint name NULLABLE 19 primary_key_position integer NULLABLE 20 foreign_key_targets jsonb NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
WITH primary_key_columns AS (
         SELECT con.conrelid,
            key_col.attnum,
            con.conname AS constraint_name,
            key_col.ordinality::integer AS key_position
           FROM pg_constraint con
             CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY key_col(attnum, ordinality)
          WHERE con.contype = 'p'::"char"
        ), foreign_key_columns AS (
         SELECT con.conrelid,
            source_key.attnum,
            jsonb_agg(jsonb_build_object('constraint', con.conname, 'target_schema', target_ns.nspname, 'target_table', target_rel.relname, 'target_column', target_attr.attname, 'on_update',
                CASE con.confupdtype
                    WHEN 'a'::"char" THEN 'NO ACTION'::text
                    WHEN 'r'::"char" THEN 'RESTRICT'::text
                    WHEN 'c'::"char" THEN 'CASCADE'::text
                    WHEN 'n'::"char" THEN 'SET NULL'::text
                    WHEN 'd'::"char" THEN 'SET DEFAULT'::text
                    ELSE NULL::text
                END, 'on_delete',
                CASE con.confdeltype
                    WHEN 'a'::"char" THEN 'NO ACTION'::text
                    WHEN 'r'::"char" THEN 'RESTRICT'::text
                    WHEN 'c'::"char" THEN 'CASCADE'::text
                    WHEN 'n'::"char" THEN 'SET NULL'::text
                    WHEN 'd'::"char" THEN 'SET DEFAULT'::text
                    ELSE NULL::text
                END) ORDER BY con.conname, source_key.ordinality) AS foreign_key_targets
           FROM pg_constraint con
             CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY source_key(attnum, ordinality)
             JOIN LATERAL unnest(con.confkey) WITH ORDINALITY target_key(attnum, ordinality) ON target_key.ordinality = source_key.ordinality
             JOIN pg_class target_rel ON target_rel.oid = con.confrelid
             JOIN pg_namespace target_ns ON target_ns.oid = target_rel.relnamespace
             JOIN pg_attribute target_attr ON target_attr.attrelid = target_rel.oid AND target_attr.attnum = target_key.attnum
          WHERE con.contype = 'f'::"char"
          GROUP BY con.conrelid, source_key.attnum
        ), policy_counts AS (
         SELECT pg_policy.polrelid,
            count(*)::integer AS rls_policy_count
           FROM pg_policy
          GROUP BY pg_policy.polrelid
        )
 SELECT
        CASE
            WHEN n.nspname = ANY (ARRAY['public'::name, 'ops'::name]) THEN 'application'::text
            ELSE 'supabase_managed'::text
        END AS dictionary_scope,
    n.nspname AS schema_name,
    c.relname AS object_name,
        CASE c.relkind
            WHEN 'r'::"char" THEN 'table'::text
            WHEN 'p'::"char" THEN 'partitioned_table'::text
            WHEN 'v'::"char" THEN 'view'::text
            WHEN 'm'::"char" THEN 'materialized_view'::text
            WHEN 'f'::"char" THEN 'foreign_table'::text
            ELSE NULL::text
        END AS object_type,
    obj_description(c.oid, 'pg_class'::name) AS object_description,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS rls_forced,
    COALESCE(pc.rls_policy_count, 0) AS rls_policy_count,
        CASE
            WHEN c.reltuples >= 0::double precision THEN c.reltuples::bigint
            ELSE NULL::bigint
        END AS estimated_rows,
    a.attnum::integer AS ordinal_position,
    a.attname AS column_name,
    format_type(a.atttypid, a.atttypmod) AS data_type,
    NOT a.attnotnull AS is_nullable,
    NULLIF(a.attidentity, ''::"char") AS identity_generation,
    NULLIF(a.attgenerated, ''::"char") AS generated_kind,
    pg_get_expr(ad.adbin, ad.adrelid, true) AS default_or_generation_expression,
    col_description(c.oid, a.attnum::integer) AS column_description,
    pk.constraint_name AS primary_key_constraint,
    pk.key_position AS primary_key_position,
    COALESCE(fk.foreign_key_targets, '[]'::jsonb) AS foreign_key_targets
   FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
     LEFT JOIN pg_attrdef ad ON ad.adrelid = c.oid AND ad.adnum = a.attnum
     LEFT JOIN primary_key_columns pk ON pk.conrelid = c.oid AND pk.attnum = a.attnum
     LEFT JOIN foreign_key_columns fk ON fk.conrelid = c.oid AND fk.attnum = a.attnum
     LEFT JOIN policy_counts pc ON pc.polrelid = c.oid
  WHERE (c.relkind = ANY (ARRAY['r'::"char", 'p'::"char", 'v'::"char", 'm'::"char", 'f'::"char"])) AND ((n.nspname = ANY (ARRAY['public'::name, 'ops'::name])) OR (n.nspname = ANY (ARRAY['auth'::name, 'storage'::name, 'realtime'::name, 'cron'::name, 'net'::name, 'vault'::name, 'extensions'::name, 'graphql'::name, 'graphql_public'::name, 'pgbouncer'::name, 'supabase_migrations'::name])));
```

## ops.application_data_dictionary (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | ops._relation_dictionary_base |
| populada | n/a |
| comentário | Dicionário vivo das relações e colunas dos schemas de aplicação public e ops. Inclui comentários, tipos, defaults, PK/FK, RLS e estimativas do catálogo.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: ops.application_data_dictionary (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 schema_name name NULLABLE 2 object_name name NULLABLE 3 object_type text NULLABLE 4 object_description text NULLABLE 5 rls_enabled boolean NULLABLE 6 rls_forced boolean NULLABLE 7 rls_policy_count integer NULLABLE 8 estimated_rows bigint NULLABLE 9 ordinal_position integer NULLABLE 10 column_name name NULLABLE 11 data_type text NULLABLE 12 is_nullable boolean NULLABLE 13 identity_generation "char" NULLABLE 14 generated_kind "char" NULLABLE 15 default_or_generation_expression text NULLABLE 16 column_description text NULLABLE 17 primary_key_constraint name NULLABLE 18 primary_key_position integer NULLABLE 19 foreign_key_targets jsonb NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT schema_name,
    object_name,
    object_type,
    object_description,
    rls_enabled,
    rls_forced,
    rls_policy_count,
    estimated_rows,
    ordinal_position,
    column_name,
    data_type,
    is_nullable,
    identity_generation,
    generated_kind,
    default_or_generation_expression,
    column_description,
    primary_key_constraint,
    primary_key_position,
    foreign_key_targets
   FROM ops._relation_dictionary_base
  WHERE dictionary_scope = 'application'::text;
```

## ops.managed_schema_dictionary (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | ops._relation_dictionary_base |
| populada | n/a |
| comentário | Dicionário vivo de metadados dos schemas gerenciados pelo Supabase (auth, storage, realtime, cron, net, vault, extensions, graphql, graphql_public, pgbouncer e supabase_migrations). Não altera objetos gerenciados.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: ops.managed_schema_dictionary (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 schema_name name NULLABLE 2 object_name name NULLABLE 3 object_type text NULLABLE 4 object_description text NULLABLE 5 rls_enabled boolean NULLABLE 6 rls_forced boolean NULLABLE 7 rls_policy_count integer NULLABLE 8 estimated_rows bigint NULLABLE 9 ordinal_position integer NULLABLE 10 column_name name NULLABLE 11 data_type text NULLABLE 12 is_nullable boolean NULLABLE 13 identity_generation "char" NULLABLE 14 generated_kind "char" NULLABLE 15 default_or_generation_expression text NULLABLE 16 column_description text NULLABLE 17 primary_key_constraint name NULLABLE 18 primary_key_position integer NULLABLE 19 foreign_key_targets jsonb NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT schema_name,
    object_name,
    object_type,
    object_description,
    rls_enabled,
    rls_forced,
    rls_policy_count,
    estimated_rows,
    ordinal_position,
    column_name,
    data_type,
    is_nullable,
    identity_generation,
    generated_kind,
    default_or_generation_expression,
    column_description,
    primary_key_constraint,
    primary_key_position,
    foreign_key_targets
   FROM ops._relation_dictionary_base
  WHERE dictionary_scope = 'supabase_managed'::text;
```

## public.catalog_send_stats (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=on |
| depende de | public.catalog_send_events |
| populada | n/a |
| comentário | CT-48: envios do catalogo por dia (30d), por agente e por produto, com parciais/falhas e taxas. security_invoker=on (respeita a RLS por agent_id de catalog_send_events).  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.catalog_send_stats (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 grao text NULLABLE 2 chave text NULLABLE 3 rotulo text NULLABLE 4 total bigint NULLABLE 5 enviados bigint NULLABLE 6 parciais bigint NULLABLE 7 falhas bigint NULLABLE 8 taxa_parcial numeric NULLABLE 9 taxa_falha numeric NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
WITH base AS (
         SELECT catalog_send_events.created_at::date AS dia,
            catalog_send_events.agent_id,
            catalog_send_events.product_id,
            catalog_send_events.product_name,
            COALESCE(catalog_send_events.status, ''::text) AS status
           FROM catalog_send_events
          WHERE catalog_send_events.created_at >= (now() - '30 days'::interval)
        ), por_dia AS (
         SELECT 'dia'::text AS grao,
            base.dia::text AS chave,
            base.dia::text AS rotulo,
            count(*) AS total,
            count(*) FILTER (WHERE base.status = 'sent'::text) AS enviados,
            count(*) FILTER (WHERE base.status = 'partial'::text) AS parciais,
            count(*) FILTER (WHERE base.status = 'failed'::text) AS falhas
           FROM base
          GROUP BY base.dia
        ), por_agente AS (
         SELECT 'agente'::text AS grao,
            base.agent_id::text AS chave,
            base.agent_id::text AS rotulo,
            count(*) AS total,
            count(*) FILTER (WHERE base.status = 'sent'::text) AS enviados,
            count(*) FILTER (WHERE base.status = 'partial'::text) AS parciais,
            count(*) FILTER (WHERE base.status = 'failed'::text) AS falhas
           FROM base
          GROUP BY base.agent_id
        ), por_produto AS (
         SELECT 'produto'::text AS grao,
            base.product_id::text AS chave,
            max(base.product_name) AS rotulo,
            count(*) AS total,
            count(*) FILTER (WHERE base.status = 'sent'::text) AS enviados,
            count(*) FILTER (WHERE base.status = 'partial'::text) AS parciais,
            count(*) FILTER (WHERE base.status = 'failed'::text) AS falhas
           FROM base
          GROUP BY base.product_id
        )
 SELECT grao,
    chave,
    rotulo,
    total,
    enviados,
    parciais,
    falhas,
    round(parciais::numeric / NULLIF(total, 0)::numeric, 4) AS taxa_parcial,
    round(falhas::numeric / NULLIF(total, 0)::numeric, 4) AS taxa_falha
   FROM ( SELECT por_dia.grao,
            por_dia.chave,
            por_dia.rotulo,
            por_dia.total,
            por_dia.enviados,
            por_dia.parciais,
            por_dia.falhas
           FROM por_dia
        UNION ALL
         SELECT por_agente.grao,
            por_agente.chave,
            por_agente.rotulo,
            por_agente.total,
            por_agente.enviados,
            por_agente.parciais,
            por_agente.falhas
           FROM por_agente
        UNION ALL
         SELECT por_produto.grao,
            por_produto.chave,
            por_produto.rotulo,
            por_produto.total,
            por_produto.enviados,
            por_produto.parciais,
            por_produto.falhas
           FROM por_produto) t;
```

## public.channel_connections_safe (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.channel_connections |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.channel_connections_safe (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 id uuid NULLABLE 2 channel_type channel_type NULLABLE 3 name text NULLABLE 4 status text NULLABLE 5 is_active boolean NULLABLE 6 external_account_id text NULLABLE 7 external_page_id text NULLABLE 8 webhook_url text NULLABLE 9 whatsapp_connection_id uuid NULLABLE 10 created_at timestamp with time zone NULLABLE 11 updated_at timestamp with time zone NULLABLE 12 created_by uuid NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id,
    channel_type,
    name,
    status,
    is_active,
    external_account_id,
    external_page_id,
    webhook_url,
    whatsapp_connection_id,
    created_at,
    updated_at,
    created_by
   FROM channel_connections;
```

## public.evento_fila_saude (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.evento_destinos, public.evento_publicacao_falha, public.outbox, public.outbox_entregas |
| populada | n/a |
| comentário |  |


```sql
SELECT d.nome AS destino,
    d.ativo,
    count(*) FILTER (WHERE e.status = 'pendente'::text) AS pendentes,
    count(*) FILTER (WHERE (e.status = ANY (ARRAY['erro'::text, 'enviando'::text])) AND e.ultimo_erro IS NOT NULL) AS com_erro,
    count(*) FILTER (WHERE e.status = 'morto'::text) AS mortos,
    ( SELECT count(*) AS count
           FROM evento_publicacao_falha f
          WHERE f.motivo = 'sem_destino'::text AND f.republicado_em IS NULL) AS sem_destino,
    COALESCE(round(EXTRACT(epoch FROM now() - min(o.ocorrido_em) FILTER (WHERE e.status = ANY (ARRAY['pendente'::text, 'erro'::text, 'enviando'::text]))) / 60.0, 2), 0::numeric) AS idade_minutos
   FROM evento_destinos d
     LEFT JOIN outbox_entregas e ON e.destino = d.nome
     LEFT JOIN outbox o ON o.evento_id = e.evento_id
  GROUP BY d.nome, d.ativo;
```

## public.gmail_accounts_safe (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.gmail_accounts |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.gmail_accounts_safe (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 id uuid NULLABLE 2 user_id uuid NULLABLE 3 email_address text NULLABLE 4 is_active boolean NULLABLE 5 sync_status text NULLABLE 6 last_sync_at timestamp with time zone NULLABLE 7 last_error text NULLABLE 8 token_expires_at timestamp with time zone NULLABLE 9 created_at timestamp with time zone NULLABLE 10 updated_at timestamp with time zone NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id,
    user_id,
    email_address,
    is_active,
    sync_status,
    last_sync_at,
    last_error,
    token_expires_at,
    created_at,
    updated_at
   FROM gmail_accounts;
```

## public.password_reset_requests_safe (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.password_reset_requests |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.password_reset_requests_safe (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 id uuid NULLABLE 2 user_id uuid NULLABLE 3 email text NULLABLE 4 reason text NULLABLE 5 status text NULLABLE 6 reviewed_by uuid NULLABLE 7 reviewed_at timestamp with time zone NULLABLE 8 rejection_reason text NULLABLE 9 token_expires_at timestamp with time zone NULLABLE 10 ip_address text NULLABLE 11 user_agent text NULLABLE 12 created_at timestamp with time zone NULLABLE 13 updated_at timestamp with time zone NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id,
    user_id,
    email,
    reason,
    status,
    reviewed_by,
    reviewed_at,
    rejection_reason,
    token_expires_at,
    ip_address,
    user_agent,
    created_at,
    updated_at
   FROM password_reset_requests;
```

## public.pode_fechar_sinais_pendentes (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.pode_fechar_sinais |
| populada | n/a |
| comentário | Sinais de "pode fechar" ainda pendentes, derivados de pode_fechar_sinais. Recebeu security_invoker=on pela migration 20261221170000, entao a RLS de quem consulta continua valendo. [SEM TELA: sem consumidor em 2026-12-26] Nenhuma funcao, view, policy ou arquivo de src/ e supabase/functions/ a le; a tabela de origem pode_fechar_sinais e declarada [RLS-sem-policy: intencional] pela migration 20261221160000. Nao remover sem aprovacao. |


```sql
SELECT id,
    external_id,
    mensagem_id,
    conversa_id,
    telefone,
    gatilho,
    status,
    motivo,
    evento_id,
    recebido_em,
    criado_em
   FROM pode_fechar_sinais
  WHERE status <> 'publicado'::text
  ORDER BY criado_em DESC;
```

## public.profiles_public (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.profiles |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.profiles_public (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 id uuid NULLABLE 2 user_id uuid NULLABLE 3 name text NULLABLE 4 avatar_url text NULLABLE 5 is_active boolean NULLABLE 6 department text NULLABLE 7 job_title text NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id,
    user_id,
    name,
    avatar_url,
    is_active,
    department,
    job_title
   FROM profiles;
```

## public.searchbox_usage_daily (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.audit_logs |
| populada | n/a |
| comentário | E52: consumo diario do Searchbox (sessoes) e avisos de teto (degradacoes), no fuso America/Sao_Paulo. Fonte: audit_logs, a mesma da RPC count_searchbox_sessions_this_month.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.searchbox_usage_daily (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 dia date NULLABLE 2 sessoes integer NULLABLE 3 degradacoes integer NULLABLE 4 ultimo_evento_em timestamp with time zone NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT (created_at AT TIME ZONE 'America/Sao_Paulo'::text)::date AS dia,
    count(*) FILTER (WHERE action = 'searchbox_session'::text)::integer AS sessoes,
    count(*) FILTER (WHERE action = 'searchbox_cost_guard'::text)::integer AS degradacoes,
    max(created_at) AS ultimo_evento_em
   FROM audit_logs a
  WHERE action = ANY (ARRAY['searchbox_session'::text, 'searchbox_cost_guard'::text])
  GROUP BY ((created_at AT TIME ZONE 'America/Sao_Paulo'::text)::date)
  ORDER BY ((created_at AT TIME ZONE 'America/Sao_Paulo'::text)::date) DESC;
```

## public.slo_inbound_latency_daily (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=on |
| depende de | public.conversation_sla |
| populada | n/a |
| comentário | OBS-2: latência de 1a resposta por dia (SP) com p50/p90/p95 e % dentro do prazo. security_invoker: herda RLS de conversation_sla. |


```sql
WITH medido AS (
         SELECT (s.first_message_at AT TIME ZONE 'America/Sao_Paulo'::text)::date AS dia,
            EXTRACT(epoch FROM s.first_response_at - s.first_message_at) AS segundos,
            COALESCE(s.first_response_breached, false) AS estourou
           FROM conversation_sla s
          WHERE s.first_message_at IS NOT NULL AND s.first_response_at IS NOT NULL AND s.first_response_at >= s.first_message_at
        )
 SELECT dia,
    count(*)::integer AS respondidas,
    round(avg(segundos))::integer AS latencia_media_s,
    round(percentile_cont(0.5::double precision) WITHIN GROUP (ORDER BY (segundos::double precision)))::integer AS latencia_p50_s,
    round(percentile_cont(0.9::double precision) WITHIN GROUP (ORDER BY (segundos::double precision)))::integer AS latencia_p90_s,
    round(percentile_cont(0.95::double precision) WITHIN GROUP (ORDER BY (segundos::double precision)))::integer AS latencia_p95_s,
    max(segundos)::integer AS latencia_maxima_s,
    count(*) FILTER (WHERE estourou)::integer AS estouradas,
    round(100.0 * count(*) FILTER (WHERE NOT estourou)::numeric / NULLIF(count(*), 0)::numeric, 2) AS dentro_do_prazo_pct
   FROM medido
  GROUP BY dia;
```

## public.talkx_campaign_metrics (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.talkx_campaigns |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.talkx_campaign_metrics (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 campaign_id uuid NULLABLE 2 segment_id uuid NULLABLE 3 template_id uuid NULLABLE 4 status text NULLABLE 5 total_recipients integer NULLABLE 6 sent_count integer NULLABLE 7 delivered_count integer NULLABLE 8 replied_count integer NULLABLE 9 outcome_unknown_count integer NULLABLE 10 delivery_rate_pct numeric NULLABLE 11 reply_rate_pct numeric NULLABLE 12 duration_secs integer NULLABLE 13 started_at timestamp with time zone NULLABLE 14 completed_at timestamp with time zone NULLABLE 15 created_at timestamp with time zone NULLABLE 16 id uuid NULLABLE 17 campaign_name text NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id AS campaign_id,
    segment_id,
    template_id,
    status,
    total_recipients,
    sent_count,
    delivered_count,
    COALESCE(replied_count, 0) AS replied_count,
    outcome_unknown_count,
    round(
        CASE
            WHEN sent_count > 0 THEN delivered_count::numeric / sent_count::numeric * 100::numeric
            ELSE 0::numeric
        END, 1) AS delivery_rate_pct,
    round(
        CASE
            WHEN sent_count > 0 THEN COALESCE(replied_count, 0)::numeric / sent_count::numeric * 100::numeric
            ELSE 0::numeric
        END, 1) AS reply_rate_pct,
    EXTRACT(epoch FROM completed_at - started_at)::integer AS duration_secs,
    started_at,
    completed_at,
    created_at,
    id,
    name AS campaign_name
   FROM talkx_campaigns c
  WHERE status = 'completed'::text AND started_at IS NOT NULL AND completed_at IS NOT NULL;
```

## public.talkx_campaign_optouts (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.talkx_blacklist |
| populada | n/a |
| comentário | Talk X (X029/X070): opt-outs por campanha (reason_code opt_out). security_invoker=on: a RLS de talkx_blacklist de quem consulta continua valendo.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.talkx_campaign_optouts (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 campaign_id uuid NULLABLE 2 optout_count bigint NULLABLE 3 auto_optout_count bigint NULLABLE 4 last_optout_at timestamp with time zone NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT campaign_id,
    count(*) AS optout_count,
    count(*) FILTER (WHERE origin = 'auto_optout'::text) AS auto_optout_count,
    max(created_at) AS last_optout_at
   FROM talkx_blacklist b
  WHERE campaign_id IS NOT NULL AND reason_code = 'opt_out'::text
  GROUP BY campaign_id;
```

## public.talkx_engine_health (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.talkx_campaigns, public.talkx_recipients |
| populada | n/a |
| comentário | X033 + X126: saude do motor Talk X (security_invoker). Sinais: stalled_campaign (sending sem envio novo >15min com janela aberta), stale_lease (destinatario sending com lease vencido), outcome_unknown_24h e failure_rate_15m (ambos por status_changed_at: so a troca REAL de status conta, nunca o expurgo de PII) e cron_run (ultimas 60 execucoes do cron do Talk X com status/return_message).  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.talkx_engine_health (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 kind text NULLABLE 2 campaign_id uuid NULLABLE 3 recipient_id uuid NULLABLE 4 status text NULLABLE 5 return_message text NULLABLE 6 metric_count bigint NULLABLE 7 metric_rate numeric NULLABLE 8 detail jsonb NULLABLE 9 observed_at timestamp with time zone NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
WITH sending_activity AS (
         SELECT c.id AS campaign_id,
            COALESCE(( SELECT max(r.sent_at) AS max
                   FROM talkx_recipients r
                  WHERE r.campaign_id = c.id AND r.sent_at IS NOT NULL), c.started_at, c.updated_at) AS last_activity_at
           FROM talkx_campaigns c
          WHERE c.status = 'sending'::text
        )
 SELECT 'stalled_campaign'::text AS kind,
    a.campaign_id,
    NULL::uuid AS recipient_id,
    NULL::text AS status,
    NULL::text AS return_message,
    NULL::bigint AS metric_count,
    NULL::numeric AS metric_rate,
    jsonb_build_object('last_activity_at', a.last_activity_at, 'stalled_minutes', floor(EXTRACT(epoch FROM now() - a.last_activity_at) / 60::numeric)::integer) AS detail,
    a.last_activity_at AS observed_at
   FROM sending_activity a
  WHERE a.last_activity_at < (now() - '00:15:00'::interval) AND talkx_engine_window_open(a.campaign_id)
UNION ALL
 SELECT 'stale_lease'::text AS kind,
    r.campaign_id,
    r.id AS recipient_id,
    r.status,
    NULL::text AS return_message,
    NULL::bigint AS metric_count,
    NULL::numeric AS metric_rate,
    jsonb_build_object('delivery_claim_expires_at', r.delivery_claim_expires_at) AS detail,
    r.delivery_claim_expires_at AS observed_at
   FROM talkx_recipients r
  WHERE r.status = 'sending'::text AND r.delivery_claim_expires_at IS NOT NULL AND r.delivery_claim_expires_at < now()
UNION ALL
 SELECT 'outcome_unknown_24h'::text AS kind,
    r.campaign_id,
    NULL::uuid AS recipient_id,
    NULL::text AS status,
    NULL::text AS return_message,
    count(*) AS metric_count,
    NULL::numeric AS metric_rate,
    jsonb_build_object('window_hours', 24) AS detail,
    now() AS observed_at
   FROM talkx_recipients r
  WHERE r.status = 'outcome_unknown'::text AND r.status_changed_at >= (now() - '24:00:00'::interval)
  GROUP BY r.campaign_id
UNION ALL
 SELECT 'failure_rate_15m'::text AS kind,
    r.campaign_id,
    NULL::uuid AS recipient_id,
    NULL::text AS status,
    NULL::text AS return_message,
    count(*) FILTER (WHERE r.status = 'failed'::text) AS metric_count,
    round(count(*) FILTER (WHERE r.status = 'failed'::text)::numeric / NULLIF(count(*), 0)::numeric, 4) AS metric_rate,
    jsonb_build_object('window_minutes', 15) AS detail,
    now() AS observed_at
   FROM talkx_recipients r
  WHERE r.status_changed_at >= (now() - '00:15:00'::interval) AND (r.status = ANY (ARRAY['sent'::text, 'delivered'::text, 'failed'::text, 'outcome_unknown'::text]))
  GROUP BY r.campaign_id
UNION ALL
 SELECT 'cron_run'::text AS kind,
    NULL::uuid AS campaign_id,
    NULL::uuid AS recipient_id,
    cr.status,
    cr.return_message,
    NULL::bigint AS metric_count,
    NULL::numeric AS metric_rate,
    jsonb_build_object('runid', cr.runid, 'jobid', cr.jobid, 'start_time', cr.start_time, 'end_time', cr.end_time) AS detail,
    cr.start_time AS observed_at
   FROM talkx_engine_cron_runs(60) cr(runid, jobid, status, return_message, start_time, end_time)
  WHERE COALESCE(auth.role(), ''::text) = 'service_role'::text OR is_admin_or_supervisor(auth.uid());
```

## public.team_message_read_state (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.team_conversation_members, public.team_message_receipts, public.team_messages |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.team_message_read_state (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 message_id uuid NULLABLE 2 conversation_id uuid NULLABLE 3 member_count bigint NULLABLE 4 read_count bigint NULLABLE 5 all_read boolean NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT m.id AS message_id,
    m.conversation_id,
    count(DISTINCT tcm.profile_id) AS member_count,
    count(DISTINCT
        CASE
            WHEN r.status = 'read'::text AND r.profile_id <> m.sender_id THEN r.profile_id
            ELSE NULL::uuid
        END) AS read_count,
    count(DISTINCT
        CASE
            WHEN r.status = 'read'::text AND r.profile_id <> m.sender_id THEN r.profile_id
            ELSE NULL::uuid
        END) = (count(DISTINCT tcm.profile_id) - 1) AS all_read
   FROM team_messages m
     JOIN team_conversation_members tcm ON tcm.conversation_id = m.conversation_id
     LEFT JOIN team_message_receipts r ON r.message_id = m.id AND r.profile_id = tcm.profile_id AND r.status = 'read'::text
  GROUP BY m.id, m.conversation_id, m.sender_id;
```

## public.v_crm_outbox_cadastro_pendente (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.crm_sync_outbox |
| populada | n/a |
| comentário | Interacoes retidas esperando cadastro do contato no CRM: cadastro_waits alto = espera longa. |


```sql
SELECT id,
    status,
    normalized_phone,
    cadastro_waits,
    attempt_count,
    last_error_code,
    available_at,
    created_at,
    updated_at
   FROM crm_sync_outbox q
  WHERE (last_error_code = ANY (ARRAY['CRM_CONTACT_NOT_FOUND'::text, 'CRM_CONTACT_PENDING'::text])) AND (status = ANY (ARRAY['pending'::text, 'failed'::text]));
```

## public.whatsapp_connections_agent (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.whatsapp_connections |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.whatsapp_connections_agent (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 id uuid NULLABLE 2 name text NULLABLE 3 status text NULLABLE 4 phone_number text NULLABLE 5 is_default boolean NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id,
    name,
    status,
    phone_number,
    is_default
   FROM whatsapp_connections;
```

## public.whatsapp_connections_public (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.whatsapp_connections |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.whatsapp_connections_public (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 id uuid NULLABLE 2 name text NULLABLE 3 status text NULLABLE 4 is_default boolean NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id,
    name,
    status,
    is_default
   FROM whatsapp_connections;
```

## public.whatsapp_connections_safe (view)

| campo | valor |
|---|---|
| owner | postgres |
| security_invoker | sim |
| opções | security_invoker=true |
| depende de | public.whatsapp_connections |
| populada | n/a |
| comentário | Descrição funcional não estava registrada no catálogo; o conteúdo abaixo documenta a estrutura observável, sem inferir regras de negócio não declaradas.  [CATALOGUE SEMÂNTICO DO PROJETO] Objeto: public.whatsapp_connections_safe (view). RLS habilitada: f; RLS forçada: f. Colunas (ordem, tipo e nulabilidade): 1 id uuid NULLABLE 2 name text NULLABLE 3 phone_number text NULLABLE 4 status text NULLABLE 5 is_default boolean NULLABLE 6 qr_code text NULLABLE 7 instance_id text NULLABLE 8 farewell_message text NULLABLE 9 farewell_enabled boolean NULLABLE 10 battery_level integer NULLABLE 11 is_plugged boolean NULLABLE 12 retry_count integer NULLABLE 13 max_retries integer NULLABLE 14 last_health_check timestamp with time zone NULLABLE 15 health_status text NULLABLE 16 health_response_ms integer NULLABLE 17 created_by uuid NULLABLE 18 created_at timestamp with time zone NULLABLE 19 updated_at timestamp with time zone NULLABLE 20 health_reason text NULLABLE Constraints: (nenhuma PK/UNIQUE/FK/CHECK/EXCLUDE registrada) Políticas RLS (nome, operação, papéis e modo; as expressões permanecem no catálogo): (RLS desabilitada) |


```sql
SELECT id,
    name,
    phone_number,
    status,
    is_default,
        CASE
            WHEN has_role(auth.uid(), 'admin'::app_role) THEN qr_code
            ELSE NULL::text
        END AS qr_code,
        CASE
            WHEN has_role(auth.uid(), 'admin'::app_role) THEN instance_id
            ELSE NULL::text
        END AS instance_id,
    farewell_message,
    farewell_enabled,
    battery_level,
    is_plugged,
    retry_count,
    max_retries,
    last_health_check,
    health_status,
    health_response_ms,
    created_by,
    created_at,
    updated_at,
    health_reason
   FROM whatsapp_connections;
```
