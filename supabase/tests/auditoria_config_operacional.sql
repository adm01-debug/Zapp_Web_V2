-- ============================================================================
-- feat(db): trilha de auditoria da configuracao operacional (filas, membros,
-- vinculo canal-fila, rate limit) — cartao t_a8be1908 (workersql).
--
-- O QUE PROVA (criterio de pronto do cartao):
--   1) cada mudanca nas quatro tabelas de configuracao operacional grava UMA
--      linha em audit_logs, com acao, entity_type, entity_id e AUTOR certos;
--   2) UPDATE grava diff minimo (so as colunas que mudaram) e DELETE grava o
--      estado anterior (details.old);
--   3) usuario comum NAO forja: nao altera configuracao (RLS) e nao grava
--      linha direto em audit_logs (sem policy de INSERT para authenticated);
--   4) anon/authenticated nao executam a funcao de gatilho (EXECUTE revogado);
--   5) o rollback do proprio arquivo roda e e de verdade (sem os gatilhos,
--      a mudanca deixa de deixar rastro).
--
-- COMO O CONTRATO ENTRA NO TESTE (nada de copiar policy para dentro do arquivo):
-- a superficie minima (roles, schema auth, schema storage, publicacao, tabelas
-- de apoio) e criada a mao — isso e AMBIENTE, nao contrato — e o contrato vem
-- VERBATIM dos arquivos de migration do repositorio, via `\i`, em ordem
-- cronologica:
--   20251215024517 -> profiles, whatsapp_connections, contacts e
--                     update_updated_at_column()
--   20251215025014 -> app_role, user_roles, has_role(), is_admin_or_supervisor(),
--                     audit_logs + policies originais, calls
--   20251220130243 -> queues e queue_members + RLS + policies
--   20251231115910 -> rate_limit_configs + RLS + policies
--   20260315193759 -> whatsapp_connection_queues + RLS + policies
--   20261015211601 -> a migration SOB TESTE (os gatilhos de auditoria)
-- A unica costura e a remocao da policy permissiva de INSERT em audit_logs,
-- que a producao ja removeu (20260404165124) — anotada no lugar, para a
-- superficie refletir o estado REAL antes da assercao de forja.
--
-- ENFORCEMENT exercido como PAPEL REAL: as operacoes rodam com `SET LOCAL ROLE
-- authenticated` (+ JWT sintetico em request.jwt.claims) e com `anon` — o
-- caminho do PostgREST, nunca como postgres/superusuario, que ignora RLS e
-- GRANT. O helper confere dentro que current_user e de fato o papel pedido: se
-- o papel nao pegar, o teste FALHA em vez de dar verde.
--
-- COMO RODA (PostgreSQL 17 descartavel; o repo e montado somente-leitura):
--   docker run --rm -d --name zapp-auditcfg-$$ -e POSTGRES_PASSWORD=test_only \
--     -v "$PWD:/repo:ro" postgres:17-alpine
--   docker exec -i zapp-auditcfg-$$ psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
--     -v repo=/repo -v mig_dir=/repo/supabase/migrations \
--     < supabase/tests/auditoria_config_operacional.sql
--   docker rm -f zapp-auditcfg-$$
--
-- VERMELHO (o teste falha quando o conserto nao esta la):
--   `-v sem_conserto=1` — a migration sob teste NAO e aplicada e o BLOCO A cai
--   na primeira assercao (nenhuma linha de trilha). Nada persiste: o arquivo
--   termina em ROLLBACK.
--
-- Tudo roda numa unica transacao que termina em ROLLBACK: idempotente, sem
-- efeito colateral e reaplicavel.
-- ============================================================================

\set ON_ERROR_STOP on
\if :{?mig_dir}
\else
  \set mig_dir supabase/migrations
\endif

BEGIN;

-- ── Superficie minima (ambiente; o contrato vem das migrations logo abaixo) ──
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  ), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  )::text $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;

CREATE TABLE auth.users (id uuid PRIMARY KEY);

CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT string_to_array($1, '/') $$;

CREATE PUBLICATION supabase_realtime;

-- Tabelas de apoio que as migrations reais citam (alteram) sem criar aqui.
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
CREATE TABLE public.queue_positions (id uuid PRIMARY KEY DEFAULT gen_random_uuid());

-- ── Administrador e agente: as fixtures entram sem disparar o sino de auth ────
SET session_replication_role = replica;

INSERT INTO auth.users (id) VALUES
  ('11111111-1111-1111-1111-11111111111a'),  -- ADMIN
  ('22222222-2222-2222-2222-22222222222b');  -- AGENTE COMUM

SET session_replication_role = origin;

-- ── O CONTRATO, verbatim das migrations reais, em ordem cronologica ──────────
\echo '── aplicando as migrations REAIS (schema base + as quatro tabelas) ──'
\i :mig_dir/20251215024517_1c312256-b6e4-4d34-8dc5-3b03301e369e.sql
\i :mig_dir/20251215025014_fcc5bc79-55e3-4972-8765-6a7840fdce5a.sql
\i :mig_dir/20251220130243_14f0f8fe-6186-499e-8eee-e7d0f8e9cfd8.sql
\i :mig_dir/20251231115910_4da9c2d9-f6a8-4dc8-90ad-6efa0e1c9de0.sql
\i :mig_dir/20260315193759_ad5f45ba-4b9f-4b25-b483-7da8b548e8c7.sql

-- Costura com o estado REAL de producao: a policy permissiva de INSERT em
-- audit_logs ("Authenticated users can insert audit logs", de 20251215025014)
-- ja foi removida na producao (20260404165124 e 20260410111418). Sem isto a
-- superficie estaria mais PERMISSIVA que a producao e a assercao de forja
-- (BLOCO I) daria um falso vermelho.
DROP POLICY IF EXISTS "Authenticated users can insert audit logs" ON public.audit_logs;

-- Gatilhos reais de updated_at das duas tabelas deste cartao (recorte da
-- 20260315172343, que cria dezenas de tabelas fora do escopo), com a funcao
-- real public.update_updated_at_column() vinda de 20251215024517: e o que faz
-- o UPDATE bruto mexer em updated_at e prova que ele fica fora do diff.
CREATE OR REPLACE TRIGGER update_queues_updated_at
  BEFORE UPDATE ON public.queues FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE TRIGGER update_rate_limit_configs_updated_at
  BEFORE UPDATE ON public.rate_limit_configs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- GRANT de tabela do PostgREST: e ele que faz a RLS ser a UNICA barreira.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.queues, public.queue_members,
  public.whatsapp_connection_queues TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_limit_configs TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT SELECT ON public.profiles, public.user_roles TO authenticated;

-- Fixtures de papel (depois das policies, com o gatilho de auth.users desligado).
SET session_replication_role = replica;
INSERT INTO public.profiles (id, user_id, name) VALUES
  ('a0000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-11111111111a', 'ADMIN AUD'),
  ('b0000000-0000-0000-0000-00000000000b', '22222222-2222-2222-2222-22222222222b', 'AGENTE AUD');
INSERT INTO public.user_roles (user_id, role) VALUES
  ('11111111-1111-1111-1111-11111111111a', 'admin'),
  ('22222222-2222-2222-2222-22222222222b', 'agent');
SET session_replication_role = origin;

-- ── Helpers do proprio teste ────────────────────────────────────────────────
CREATE FUNCTION pg_temp.espera(p_label text, p_atual text, p_esperado text) RETURNS void
LANGUAGE plpgsql AS $h$
BEGIN
  IF p_atual IS DISTINCT FROM p_esperado THEN
    RAISE EXCEPTION 'AUDIT-CFG FALHOU [%]: esperado %, obtido %', p_label, p_esperado, p_atual;
  END IF;
  RAISE NOTICE 'PASS [%] -> %', p_label, p_atual;
END $h$;

-- Um unico valor lido sob o PAPEL REAL.
CREATE FUNCTION pg_temp.valor(p_papel text, p_uid uuid, p_sql text) RETURNS text
LANGUAGE plpgsql AS $h$
DECLARE v text;
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', p_papel)::text, true);
  EXECUTE format('SET LOCAL ROLE %I', p_papel);
  IF current_user <> p_papel THEN
    RAISE EXCEPTION 'AUDIT-CFG FALHOU: papel real nao aplicado (current_user=%)', current_user;
  END IF;
  BEGIN
    EXECUTE p_sql INTO v;
  EXCEPTION WHEN OTHERS THEN
    v := 'ERRO ' || SQLSTATE;
  END;
  RESET ROLE;
  RETURN v;
END $h$;

-- Roda p_sql sob o PAPEL REAL e devolve 'OK <n>' (linhas) ou 'ERRO <sqlstate>'.
CREATE FUNCTION pg_temp.operacao(p_papel text, p_uid uuid, p_sql text) RETURNS text
LANGUAGE plpgsql AS $h$
DECLARE v_ret text; v_n bigint;
BEGIN
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', p_papel)::text, true);
  EXECUTE format('SET LOCAL ROLE %I', p_papel);
  IF current_user <> p_papel THEN
    RAISE EXCEPTION 'AUDIT-CFG FALHOU: papel real nao aplicado (current_user=%)', current_user;
  END IF;
  BEGIN
    EXECUTE p_sql;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_ret := 'OK ' || v_n;
  EXCEPTION WHEN OTHERS THEN
    v_ret := 'ERRO ' || SQLSTATE;
  END;
  RESET ROLE;
  RETURN v_ret;
END $h$;

-- Le a trilha como o ADMIN pelo caminho real (JWT + authenticated).
CREATE FUNCTION pg_temp.trilha(p_sql text) RETURNS text
LANGUAGE plpgsql AS $h$
BEGIN
  RETURN pg_temp.valor('authenticated', '11111111-1111-1111-1111-11111111111a', p_sql);
END $h$;

\echo
\echo '── T0: a barreira e a RLS, e os gatilhos sao os do cartao ───────────────'
SELECT pg_temp.espera('T0a authenticated TEM INSERT em audit_logs (barra e a policy, nao o GRANT)',
  has_table_privilege('authenticated', 'public.audit_logs', 'INSERT')::text, 'true');
SELECT pg_temp.espera('T0b RLS ligada em queues',
  (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.queues'::regclass), 'true');
SELECT pg_temp.espera('T0c RLS ligada em queue_members',
  (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.queue_members'::regclass), 'true');
SELECT pg_temp.espera('T0d RLS ligada em whatsapp_connection_queues',
  (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.whatsapp_connection_queues'::regclass), 'true');
SELECT pg_temp.espera('T0e RLS ligada em rate_limit_configs',
  (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.rate_limit_configs'::regclass), 'true');
SELECT pg_temp.espera('T0f nenhuma policy de INSERT em audit_logs para authenticated (forja barrada)',
  (SELECT count(*)::text FROM pg_policies
     WHERE tablename = 'audit_logs' AND cmd = 'INSERT' AND 'authenticated' = ANY(roles)), '0');

-- ── Modo vermelho: sem a migration, o defeito (silêncio) fica de pe ──────────
\if :{?sem_conserto}
  \echo '  [sem_conserto] a migration sob teste NAO sera aplicada (dentro da transacao)'
\else
  \echo '── aplicando a migration SOB TESTE (os gatilhos) ──'
  \i :mig_dir/20261015211601_auditoria_config_operacional.sql
\endif

SELECT pg_temp.espera('T0g os quatro gatilhos do cartao existem',
  (SELECT count(*)::text FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
     WHERE NOT t.tgisinternal
       AND t.tgname IN ('audit_queues_config','audit_queue_members_config',
                        'audit_connection_queues_config','audit_rate_limit_configs_config')
       AND c.relname IN ('queues','queue_members','whatsapp_connection_queues','rate_limit_configs')), '4');

\echo
\echo '── BLOCO A: criar fila (INSERT) deixa UMA linha com o autor certo ───────'
SELECT pg_temp.espera('A1 admin cria a fila (1 linha)',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$INSERT INTO public.queues (id, name, description, color, updated_at)
        VALUES ('c0000000-0000-0000-0000-00000000000c', 'Fila A', 'desc A', '#111111',
                '2020-01-01T00:00:00Z')$sql$), 'OK 1');
SELECT pg_temp.espera('A2 a trilha tem 1 linha para a fila nova',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$), '1');
SELECT pg_temp.espera('A3 acao = queue_created',
  pg_temp.trilha($sql$SELECT action FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'queue_created');
SELECT pg_temp.espera('A4 entity_type = queues',
  pg_temp.trilha($sql$SELECT entity_type FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'queues');
SELECT pg_temp.espera('A5 autor = o admin que fez a mudanca',
  pg_temp.trilha($sql$SELECT user_id::text FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$),
  '11111111-1111-1111-1111-11111111111a');
SELECT pg_temp.espera('A6 details.new guarda o estado criado',
  pg_temp.trilha($sql$SELECT (details -> 'new' ->> 'name') FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'Fila A');
SELECT pg_temp.espera('A7 details.actor_kind = jwt (nao veio de SQL direto)',
  pg_temp.trilha($sql$SELECT (details ->> 'actor_kind') FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'jwt');

\echo
\echo '── BLOCO B: UPDATE grava SO o que mudou (e updated_at fica fora) ────────'
SELECT pg_temp.espera('B1 admin troca o nome da fila (1 linha)',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$UPDATE public.queues SET name = 'Fila B'
        WHERE id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'OK 1');
SELECT pg_temp.espera('B2 acao = queue_updated',
  pg_temp.trilha($sql$SELECT action FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c' AND action = 'queue_updated'$sql$),
  'queue_updated');
SELECT pg_temp.espera('B3 o diff tem EXATAMENTE {name:{old,new}} — updated_at fora',
  pg_temp.trilha($sql$SELECT (details -> 'changed')::text FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c' AND action = 'queue_updated'$sql$),
  jsonb_build_object('name', jsonb_build_object('old', 'Fila A', 'new', 'Fila B'))::text);
SELECT pg_temp.espera('B4 updated_at mudou de fato na linha (o gatilho real tocou)',
  pg_temp.valor('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$SELECT (updated_at > '2020-01-01T00:00:00Z'::timestamptz)::text FROM public.queues
      WHERE id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'true');
SELECT pg_temp.espera('B5 trocar descricao e cor grava as duas colunas, e so elas',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$UPDATE public.queues SET description = 'desc B', color = '#222222'
        WHERE id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'OK 1');
SELECT pg_temp.espera('B6 o diff do segundo UPDATE tem exatamente description e color',
  pg_temp.trilha($sql$SELECT (SELECT string_agg(k, ',' ORDER BY k)
        FROM jsonb_object_keys(details -> 'changed') k) FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'
        AND action = 'queue_updated' AND details -> 'changed' ? 'color'$sql$),
  'color,description');
SELECT pg_temp.espera('B7 a fila tem 1 created + 2 updated = 3 eventos (1 evento = 1 linha)',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$), '3');

\echo
\echo '── BLOCO C: DELETE grava o estado ANTERIOR ─────────────────────────────'
SELECT pg_temp.espera('C1 admin apaga a fila (1 linha)',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$DELETE FROM public.queues WHERE id = 'c0000000-0000-0000-0000-00000000000c'$sql$), 'OK 1');
SELECT pg_temp.espera('C2 acao = queue_deleted e details.old guarda o nome anterior',
  pg_temp.trilha($sql$SELECT action || '|' || (details -> 'old' ->> 'name') FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c' AND action = 'queue_deleted'$sql$),
  'queue_deleted|Fila B');
SELECT pg_temp.espera('C3 a trilha sobreviveu ao DELETE da fila (4 eventos)',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE entity_id = 'c0000000-0000-0000-0000-00000000000c'$sql$), '4');

\echo
\echo '── BLOCO D: membros da fila ────────────────────────────────────────────'
SELECT pg_temp.espera('D1a admin poe o agente na fila (1 linha)',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$INSERT INTO public.queues (id, name, color) VALUES ('c1111111-0000-0000-0000-00000000000c', 'Fila D', '#333333')$sql$), 'OK 1');
SELECT pg_temp.espera('D1b agente entra na fila (1 linha)',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$INSERT INTO public.queue_members (id, queue_id, profile_id)
        VALUES ('d0000000-0000-0000-0000-00000000000d', 'c1111111-0000-0000-0000-00000000000c',
                'b0000000-0000-0000-0000-00000000000b')$sql$), 'OK 1');
SELECT pg_temp.espera('D2 acao = queue_member_created',
  pg_temp.trilha($sql$SELECT action FROM public.audit_logs
      WHERE entity_id = 'd0000000-0000-0000-0000-00000000000d'$sql$), 'queue_member_created');
SELECT pg_temp.espera('D3 desativar o membro grava so is_active',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$UPDATE public.queue_members SET is_active = false
        WHERE id = 'd0000000-0000-0000-0000-00000000000d'$sql$), 'OK 1');
SELECT pg_temp.espera('D4 acao = queue_member_updated com diff so de is_active',
  pg_temp.trilha($sql$SELECT action || '|' || (details -> 'changed')::text FROM public.audit_logs
      WHERE entity_id = 'd0000000-0000-0000-0000-00000000000d' AND action = 'queue_member_updated'$sql$),
  'queue_member_updated|' || jsonb_build_object('is_active',
      jsonb_build_object('old', true, 'new', false))::text);
SELECT pg_temp.espera('D5 remover o membro grava queue_member_deleted',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$DELETE FROM public.queue_members WHERE id = 'd0000000-0000-0000-0000-00000000000d'$sql$), 'OK 1');
SELECT pg_temp.espera('D6 acao final do membro',
  pg_temp.trilha($sql$SELECT action FROM public.audit_logs
      WHERE entity_id = 'd0000000-0000-0000-0000-00000000000d' AND action = 'queue_member_deleted'$sql$),
  'queue_member_deleted');

\echo
\echo '── BLOCO E: vinculo conexao-fila ───────────────────────────────────────'
-- Ambiente: a conexao precisa existir antes do vinculo, e whatsapp_connections
-- nao e tabela deste cartao (nao esta na superficie de papel real).
INSERT INTO public.whatsapp_connections (id, name, phone_number)
  VALUES ('e0000000-0000-0000-0000-00000000000e', 'Conexao E', '+5500000000000');
SELECT pg_temp.espera('E1 admin vinculou conexao<->fila (1 linha)',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$INSERT INTO public.whatsapp_connection_queues (id, whatsapp_connection_id, queue_id)
        VALUES ('f0000000-0000-0000-0000-00000000000f', 'e0000000-0000-0000-0000-00000000000e',
                'c1111111-0000-0000-0000-00000000000c')$sql$), 'OK 1');
SELECT pg_temp.espera('E2 acao = connection_queue_linked com entity_type da tabela',
  pg_temp.trilha($sql$SELECT action || '|' || entity_type FROM public.audit_logs
      WHERE entity_id = 'f0000000-0000-0000-0000-00000000000f'$sql$),
  'connection_queue_linked|whatsapp_connection_queues');
SELECT pg_temp.espera('E3 desvincular grava connection_queue_unlinked com o estado anterior',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$DELETE FROM public.whatsapp_connection_queues WHERE id = 'f0000000-0000-0000-0000-00000000000f'$sql$), 'OK 1');
SELECT pg_temp.espera('E4 acao final do vinculo',
  pg_temp.trilha($sql$SELECT action || '|' || (details -> 'old' ->> 'queue_id') FROM public.audit_logs
      WHERE entity_id = 'f0000000-0000-0000-0000-00000000000f' AND action = 'connection_queue_unlinked'$sql$),
  'connection_queue_unlinked|c1111111-0000-0000-0000-00000000000c');

\echo
\echo '── BLOCO F: limites de taxa ────────────────────────────────────────────'
SELECT pg_temp.espera('F1 admin cria o limite (1 linha)',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$INSERT INTO public.rate_limit_configs (id, name, endpoint_pattern, max_requests, window_seconds)
        VALUES ('99000000-0000-0000-0000-000000000009', 'Limite teste', '/rest/v1/teste', 10, 60)$sql$), 'OK 1');
SELECT pg_temp.espera('F2 acao = rate_limit_config_created',
  pg_temp.trilha($sql$SELECT action FROM public.audit_logs
      WHERE entity_id = '99000000-0000-0000-0000-000000000009'$sql$), 'rate_limit_config_created');
SELECT pg_temp.espera('F3 subir o limite grava so max_requests',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$UPDATE public.rate_limit_configs SET max_requests = 99
        WHERE id = '99000000-0000-0000-0000-000000000009'$sql$), 'OK 1');
SELECT pg_temp.espera('F4 acao = rate_limit_config_updated com diff minimo',
  pg_temp.trilha($sql$SELECT action || '|' || (details -> 'changed')::text FROM public.audit_logs
      WHERE entity_id = '99000000-0000-0000-0000-000000000009' AND action = 'rate_limit_config_updated'$sql$),
  'rate_limit_config_updated|' || jsonb_build_object('max_requests',
      jsonb_build_object('old', 10, 'new', 99))::text);
SELECT pg_temp.espera('F5 apagar o limite grava rate_limit_config_deleted',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$DELETE FROM public.rate_limit_configs WHERE id = '99000000-0000-0000-0000-000000000009'$sql$), 'OK 1');
SELECT pg_temp.espera('F6 acao final do limite',
  pg_temp.trilha($sql$SELECT action FROM public.audit_logs
      WHERE entity_id = '99000000-0000-0000-0000-000000000009' AND action = 'rate_limit_config_deleted'$sql$),
  'rate_limit_config_deleted');

\echo
\echo '── BLOCO G: usuario COMUM nao altera configuracao nem deixa rastro ─────'
SELECT pg_temp.espera('G1 antes: 1 evento da fila D (o created)',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE entity_id = 'c1111111-0000-0000-0000-00000000000c'$sql$), '1');
SELECT pg_temp.espera('G2 agente comum NAO renomeia a fila (RLS: 0 linhas)',
  pg_temp.operacao('authenticated', '22222222-2222-2222-2222-22222222222b',
    $sql$UPDATE public.queues SET name = 'Fila do agente'
        WHERE id = 'c1111111-0000-0000-0000-00000000000c'$sql$), 'OK 0');
SELECT pg_temp.espera('G3 agente comum NAO apaga a fila (RLS: 0 linhas)',
  pg_temp.operacao('authenticated', '22222222-2222-2222-2222-22222222222b',
    $sql$DELETE FROM public.queues WHERE id = 'c1111111-0000-0000-0000-00000000000c'$sql$), 'OK 0');
SELECT pg_temp.espera('G4 a tentativa nao virou evento (continua 1)',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE entity_id = 'c1111111-0000-0000-0000-00000000000c'$sql$), '1');
SELECT pg_temp.espera('G5 o nome da fila segue intacto',
  pg_temp.trilha($sql$SELECT name FROM public.queues
      WHERE id = 'c1111111-0000-0000-0000-00000000000c'$sql$), 'Fila D');

\echo
\echo '── BLOCO H: usuario COMUM nao executa a funcao de gatilho ──────────────'
SELECT pg_temp.espera('H1 anon NAO tem EXECUTE na funcao de auditoria',
  has_function_privilege('anon', 'public.audit_operational_config()', 'EXECUTE')::text, 'false');
SELECT pg_temp.espera('H2 authenticated NAO tem EXECUTE na funcao de auditoria',
  has_function_privilege('authenticated', 'public.audit_operational_config()', 'EXECUTE')::text, 'false');
SELECT pg_temp.espera('H3 nem o PUBLIC herdou EXECUTE',
  (SELECT count(*)::text FROM aclexplode(
      (SELECT proacl FROM pg_proc WHERE oid = 'public.audit_operational_config()'::regprocedure))
     WHERE grantee = 0), '0');

\echo
\echo '── BLOCO I: usuario COMUM nao forja linha na trilha ───────────────────'
SELECT pg_temp.espera('I1 authenticated NAO insere em audit_logs direto (RLS 42501)',
  pg_temp.operacao('authenticated', '22222222-2222-2222-2222-22222222222b',
    $sql$INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
        VALUES ('22222222-2222-2222-2222-22222222222b', 'queue_deleted', 'queues',
                'c1111111-0000-0000-0000-00000000000c', '{"forjado":true}'::jsonb)$sql$),
  'ERRO 42501');
SELECT pg_temp.espera('I2 a forja nao entrou na trilha',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs WHERE details ? 'forjado'$sql$), '0');
SELECT pg_temp.espera('I3 anon NAO le a trilha (nem por SELECT direto)',
  pg_temp.valor('anon', null,
    $sql$SELECT count(*)::text FROM public.audit_logs$sql$), 'ERRO 42501');

\echo
\echo '── BLOCO J: rollback do arquivo e de verdade (sem gatilho, sem rastro) ─'
\echo '   rodando as cinco linhas do cabecalho -- Rollback:'
DROP TRIGGER IF EXISTS audit_queues_config ON public.queues;
DROP TRIGGER IF EXISTS audit_queue_members_config ON public.queue_members;
DROP TRIGGER IF EXISTS audit_connection_queues_config ON public.whatsapp_connection_queues;
DROP TRIGGER IF EXISTS audit_rate_limit_configs_config ON public.rate_limit_configs;
DROP FUNCTION IF EXISTS public.audit_operational_config();

SELECT pg_temp.espera('J1 o admin ainda cria fila (1 linha) — a migration nao bloqueia DML',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$INSERT INTO public.queues (id, name, color)
        VALUES ('c2222222-0000-0000-0000-00000000000c', 'Fila rollback', '#444444')$sql$), 'OK 1');
SELECT pg_temp.espera('J2 com o rollback aplicado, a fila nova NAO gera evento',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE entity_id = 'c2222222-0000-0000-0000-00000000000c'$sql$), '0');
SELECT pg_temp.espera('J3 a fila existe mesmo sem trilha (prova que o gatilho e quem grava)',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.queues
      WHERE id = 'c2222222-0000-0000-0000-00000000000c'$sql$), '1');

-- Restaura a migration sob teste para o estado final da transacao.
\i :mig_dir/20261015211601_auditoria_config_operacional.sql
SELECT pg_temp.espera('J4 reaplicar a migration devolve os quatro gatilhos',
  (SELECT count(*)::text FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
     WHERE NOT t.tgisinternal
       AND t.tgname IN ('audit_queues_config','audit_queue_members_config',
                        'audit_connection_queues_config','audit_rate_limit_configs_config')
       AND c.relname IN ('queues','queue_members','whatsapp_connection_queues','rate_limit_configs')), '4');

\echo
\echo '── BLOCO K: idempotencia (reaplicar a migration nao duplica evento) ────'
SELECT pg_temp.espera('K1 admin renomeia a fila D',
  pg_temp.operacao('authenticated', '11111111-1111-1111-1111-11111111111a',
    $sql$UPDATE public.queues SET name = 'Fila D2' WHERE id = 'c1111111-0000-0000-0000-00000000000c'$sql$), 'OK 1');
SELECT pg_temp.espera('K2 a fila D acumula 2 eventos (1 created + 1 updated), nao 3',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE entity_id = 'c1111111-0000-0000-0000-00000000000c'$sql$), '2');

\echo
\echo '── TOTAL: quantas mudancas, quantos eventos (1 mudanca = 1 evento) ─────'
SELECT pg_temp.espera('L1 total de eventos do cartao = 14',
  pg_temp.trilha($sql$SELECT count(*)::text FROM public.audit_logs
      WHERE action IN ('queue_created','queue_updated','queue_deleted',
                       'queue_member_created','queue_member_updated','queue_member_deleted',
                       'connection_queue_linked','connection_queue_updated','connection_queue_unlinked',
                       'rate_limit_config_created','rate_limit_config_updated','rate_limit_config_deleted')$sql$),
  '14');

\echo
\echo 'TODOS OS BLOCOS PASSARAM — auditoria da configuracao operacional'

ROLLBACK;
