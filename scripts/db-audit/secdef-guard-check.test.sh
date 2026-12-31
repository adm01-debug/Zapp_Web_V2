#!/usr/bin/env bash
# Contrato de segurança: update_agent_streak e increment_agent_resolutions devem
# usar o guard canônico (auth.role() = 'anon' OR (auth.uid() IS NOT NULL AND NOT ...))
# e NÃO o guard quebrado (auth.role() = 'authenticated' AND NOT ...) que bloqueia
# service_role, cujo uid é null.
#
# Roda em PostgreSQL 17 descartável. Nenhuma credencial de produção entra aqui.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261107153000_fix_gamification_streak_resolutions_guard.sql"
postgres_image="${SECDEF_GUARD_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-secdef-guard-test-$$"
tmp_dir="$(mktemp -d /tmp/zapp-v2-secdef-guard-test.XXXXXX)"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-secdef-guard-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
  case "$tmp_dir" in
    /tmp/zapp-v2-secdef-guard-test.*) rm -rf -- "$tmp_dir" ;;
  esac
}
trap cleanup EXIT INT TERM

fail() {
  printf '[FAIL] %s\n' "$1" >&2
  exit 1
}

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}

psql_file() {
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql")"
  # Normalizacao e ajuste meu, nao vem da branch: `psql -qAt` imprime booleano como t/f, e as
  # assercoes abaixo foram escritas esperando true/false. Comparar cru tornaria o teste
  # dependente do formato de saida do psql em vez do comportamento do guard.
  case "$actual" in
    t) actual='true' ;;
    f) actual='false' ;;
  esac
  if [[ "$actual" != "$expected" ]]; then
    fail "$label: esperado '$expected', obtido '$actual'"
  fi
  printf '[PASS] %s\n' "$label"
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "Migration nao encontrada: $migration"

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1))
    if (( ready_checks >= 2 )); then break; fi
  else
    ready_checks=0
  fi
  sleep 1
done
(( ready_checks >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto de forma estavel'

cat > "$tmp_dir/pre.sql" <<'SQL'
CREATE SCHEMA auth;
-- Role vive no catalogo do cluster, nao no banco do container: `docker rm` nao a
-- leva embora. O step anterior (external-projects-cadastro) e a reaplicacao da
-- migration do ecossistema criam as mesmas tres, entao aqui a criacao e
-- condicional -- senao `CREATE ROLE anon` morre com `role "anon" already exists`
-- (run 49907892086, step "Provar guard canônico de gamificação").
DO $roles$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end \$guard\$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $roles$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

-- Stubs de auth.role() e auth.uid() idênticos ao Supabase
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT current_setting('request.jwt.claim.role', true) $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE);
CREATE TABLE public.agent_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE,
  current_streak int NOT NULL DEFAULT 0,
  best_streak int NOT NULL DEFAULT 0,
  last_active_date date,
  conversations_resolved int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public.is_admin_or_supervisor(_uid uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
  AS $$ SELECT false $$;

CREATE FUNCTION public.register_agent_active_day(p_profile_id uuid, p_today date)
  RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
  AS $$ SELECT NULL::json $$;

-- Dados de fixture
INSERT INTO public.profiles VALUES ('aaaa0000-0000-0000-0000-000000000001','bbbb0000-0000-0000-0000-000000000001');
INSERT INTO public.agent_stats (profile_id) VALUES ('aaaa0000-0000-0000-0000-000000000001');
SQL
psql_file "$tmp_dir/pre.sql" >/dev/null

# Aplica a migration real do repo
psql_file "$migration" >/dev/null

# ── 1. Verificação estática: guard canônico presente, guard quebrado ausente ────────────
expect_value 'update_agent_streak: guard canonico (anon OR uid IS NOT NULL) presente' 'true' \
  "SELECT pg_get_functiondef('public.update_agent_streak(uuid,boolean)'::regprocedure) ILIKE '%auth.role() = ''anon''%'"

expect_value 'update_agent_streak: guard quebrado (authenticated AND NOT) ausente' 'false' \
  "SELECT pg_get_functiondef('public.update_agent_streak(uuid,boolean)'::regprocedure) ILIKE '%auth.role() = ''authenticated'' AND NOT%'"

expect_value 'increment_agent_resolutions: guard canonico (anon OR uid IS NOT NULL) presente' 'true' \
  "SELECT pg_get_functiondef('public.increment_agent_resolutions(uuid)'::regprocedure) ILIKE '%auth.role() = ''anon''%'"

expect_value 'increment_agent_resolutions: guard quebrado (authenticated AND NOT) ausente' 'false' \
  "SELECT pg_get_functiondef('public.increment_agent_resolutions(uuid)'::regprocedure) ILIKE '%auth.role() = ''authenticated'' AND NOT%'"

# ── 2. Verificação de runtime: service_role (uid=null) passa o guard ─────────────────────
#    auth.role() = 'anon' → false; auth.uid() IS NOT NULL → false → guard nao dispara
PROFILE='aaaa0000-0000-0000-0000-000000000001'

svc_result="$(psql_sql "SELECT public.increment_agent_resolutions('$PROFILE'::uuid)")"
# `json_build_object` emite `{"k" : v}` COM espacos (medido em PG16); comparar a
# string crua tornaria a assercao dependente da versao do Postgres, nao do guard.
[[ "${svc_result// /}" == '{"newResolutions":1}' ]] || fail "service_role sem claims deveria retornar newResolutions:1, obteve: $svc_result"
printf '[PASS] service_role (uid=null, sem claims) executa increment_agent_resolutions sem erro\n'

# ── 3. Verificação de runtime: anon recebe permission denied ─────────────────────────────
#    auth.role() = 'anon' → true → guard dispara imediatamente
anon_result="$(psql_sql "SET request.jwt.claim.role='anon'; SELECT public.increment_agent_resolutions('$PROFILE'::uuid)" 2>&1 || true)"
if echo "$anon_result" | grep -qi 'permission denied'; then
  printf '[PASS] anon recebe permission denied ao chamar increment_agent_resolutions\n'
else
  fail "anon deveria receber 'permission denied', obteve: $anon_result"
fi

# ── 4. Verificação de runtime: authenticated com profile próprio passa ───────────────────
OWNER_UID='bbbb0000-0000-0000-0000-000000000001'
auth_result="$(psql_sql "SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='$OWNER_UID'; SELECT public.increment_agent_resolutions('$PROFILE'::uuid)")"
[[ "${auth_result// /}" == '{"newResolutions":2}' ]] || fail "authenticated com profile proprio deveria retornar newResolutions:2, obteve: $auth_result"
printf '[PASS] authenticated (uid=%s, profile proprio) executa sem erro\n' "$OWNER_UID"

# ── 5. Verificação de runtime: authenticated com profile alheio recebe permission denied ─
OTHER_UID='cccc0000-0000-0000-0000-000000000001'
other_result="$(psql_sql "SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='$OTHER_UID'; SELECT public.increment_agent_resolutions('$PROFILE'::uuid)" 2>&1 || true)"
if echo "$other_result" | grep -qi 'permission denied'; then
  printf '[PASS] authenticated com profile alheio recebe permission denied\n'
else
  fail "authenticated com profile alheio deveria receber 'permission denied', obteve: $other_result"
fi

printf 'OK: guard canonico verificado em update_agent_streak e increment_agent_resolutions\n'

# ── 6. Conquista de encerramento ("N Conversas Encerradas") ─────────────────────────────
# O gatilho passava LEAST(100, v_resolved), um bigint, para grant_agent_achievement(...,
# integer): "function does not exist", engolido em WARNING, e a conquista nunca saia.
# ZAPP_CONQUISTA_SEM_CORRECAO=1 nao aplica a correcao e este bloco TEM de falhar.
migrations="$repo_root/supabase/migrations"

cat > "$tmp_dir/conquista-pre.sql" <<'SQL'
ALTER TABLE public.agent_stats
  ADD COLUMN messages_sent int NOT NULL DEFAULT 0,
  ADD COLUMN messages_received int NOT NULL DEFAULT 0,
  ADD COLUMN xp int NOT NULL DEFAULT 0,
  ADD COLUMN level int NOT NULL DEFAULT 1,
  ADD COLUMN achievements_count int NOT NULL DEFAULT 0;
CREATE TABLE public.agent_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), profile_id uuid NOT NULL,
  achievement_type text NOT NULL, achievement_name text NOT NULL, achievement_description text,
  xp_earned int NOT NULL DEFAULT 0, earned_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_agent_achievements_one_time
  ON public.agent_achievements (profile_id, achievement_type)
  WHERE achievement_type NOT IN ('daily_goal', 'streak', 'message_milestone', 'resolution', 'resolution_milestone');
CREATE TABLE public.conversation_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), closed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Agentes 1 e 2 nunca encerraram; 3 esta em 9, 4 em 49, 5 em 17 (ja passou de 1 e 10).
INSERT INTO public.profiles
  SELECT ('aaaa0000-0000-0000-0000-00000000010' || n)::uuid, ('bbbb0000-0000-0000-0000-00000000010' || n)::uuid
    FROM generate_series(1, 5) n;
INSERT INTO public.agent_stats (profile_id, conversations_resolved) VALUES
  ('aaaa0000-0000-0000-0000-000000000103', 9),
  ('aaaa0000-0000-0000-0000-000000000104', 49),
  ('aaaa0000-0000-0000-0000-000000000105', 17);
SQL
# Corpos vigentes antes da correcao, extraidos dos arquivos versionados.
awk '/^CREATE FUNCTION public\.grant_agent_achievement\(/,/^\$(function)?\$;/' \
  "$migrations/20260928110000_fix_grant_agent_achievement_conflict_target.sql" > "$tmp_dir/conquista-funcoes.sql"
awk '/^CREATE OR REPLACE FUNCTION public\.handle_conversation_closure_gamification\(\)/,/^\$function\$;/' \
  "$migrations/20261013044500_gamification_streak_dias_seguidos.sql" >> "$tmp_dir/conquista-funcoes.sql"
cat >> "$tmp_dir/conquista-funcoes.sql" <<'SQL'
CREATE TRIGGER trg_gamification_on_closure
  AFTER INSERT OR UPDATE OF closed_by ON public.conversation_closures
  FOR EACH ROW EXECUTE FUNCTION public.handle_conversation_closure_gamification();
SQL
psql_file "$tmp_dir/conquista-pre.sql" >/dev/null
psql_file "$tmp_dir/conquista-funcoes.sql" >/dev/null

encerrar() { # $1 = agente (1..5), como o proprio usuario autenticado
  psql_sql "SET request.jwt.claim.role='authenticated'; SET request.jwt.claim.sub='bbbb0000-0000-0000-0000-00000000010$1';
    INSERT INTO public.conversation_closures (closed_by) VALUES ('aaaa0000-0000-0000-0000-00000000010$1')" 2>&1
}
estado() { # $1 = agente: encerradas|xp|conquistas
  printf "SELECT s.conversations_resolved || '|' || s.xp || '|' || COALESCE((SELECT string_agg(a.achievement_name, ',')
    FROM public.agent_achievements a WHERE a.profile_id = s.profile_id), '') FROM public.agent_stats s
    WHERE s.profile_id = 'aaaa0000-0000-0000-0000-00000000010%s'" "$1"
}

antes="$(encerrar 1)"
[[ "$antes" == *'bigint) does not exist'* ]] || fail "antes da correcao deveria avisar 'does not exist', obteve: $antes"
expect_value 'antes: o encerramento conta, mas a conquista se perde' '1|0|' "$(estado 1)"

if [[ "${ZAPP_CONQUISTA_SEM_CORRECAO:-0}" != 1 ]]; then
  bash "$(dirname "${BASH_SOURCE[0]}")/parte-da-migration.sh" "$migrations/20261229110000_lote_oito_consertos.sql" CONQUISTA > "$tmp_dir/conquista-parte.sql"
  psql_file "$tmp_dir/conquista-parte.sql" >/dev/null
fi
expect_value 'aplicar a correcao nao concede nada' '0' 'SELECT count(*) FROM public.agent_achievements'

for caso in '2 1' '3 10' '4 50'; do
  read -r agente marco <<< "$caso"
  aviso="$(encerrar "$agente")"
  [[ "$aviso" != *WARNING* ]] || fail "encerramento no marco $marco avisou: $aviso"
  expect_value "marco $marco concede a conquista" "$marco|$marco|$marco Conversas Encerradas" "$(estado "$agente")"
done

encerrar 1 >/dev/null
expect_value 'marco ja ultrapassado nao e concedido depois (perdido em 1)' '2|0|' "$(estado 1)"
encerrar 5 >/dev/null
expect_value 'sem retroativo: agente alem de 1 e 10 nao recebe nada' '18|0|' "$(estado 5)"
encerrar 2 >/dev/null
expect_value 'fora do marco nao ha nova conquista' '2|1|1 Conversas Encerradas' "$(estado 2)"
printf 'OK: conquista de encerramento concedida no marco, sem retroativo\n'
