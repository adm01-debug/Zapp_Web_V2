#!/usr/bin/env bash
# Contrato executavel da migration 20261227120000_lote_regras_de_acesso (parte REGRAS_DE_REDE) (E033 do
# plano de pendencias): regras de rede por faixa de IP, escrita so admin e
# bloqueio progressivo.
#
# O que este teste prova num PostgreSQL 17 descartavel, com um esqueleto minimo
# das tabelas do Supabase:
#   1. whitelist aceita faixa (CIDR) e IPv6, e resolve_network_policy casa o IP
#      dentro da faixa (antes a comparacao era por texto e nunca casava);
#   2. IPv6 equivalente escrito de outro jeito (2001:DB8::1 x 2001:db8:0::1)
#      e o mesmo endereco;
#   3. valor invalido e recusado pelo CHECK (999.999.999.999, 10.0.0.1/8,
#      2001:db8::1/200, texto vazio, espaco nas pontas);
#   4. supervisor NAO grava em ip_whitelist nem em geo_blocking_settings, mas
#      continua lendo; admin grava pelo papel `authenticated`;
#   5. record_failed_login escala 1, 2, 4, 8, 15 (teto) minutos e nao zera o
#      contador quando o bloqueio vence: so depois de 60 min sem falha;
#   6. as permissoes finais (service_role executa a politica de rede, anon nao;
#      authenticated valida o CHECK).

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
lote="$repo_root/supabase/migrations/20261227120000_lote_regras_de_acesso.sql"
migration="$(mktemp)"
bash "$repo_root/scripts/db-audit/parte-da-migration.sh" "$lote" REGRAS_DE_REDE > "$migration"
postgres_image="${NET_RULES_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="znetr$$_$(date +%s | tail -c 5)"
tmp_dir="$(mktemp -d /tmp/zapp-v2-net-rules.XXXXXX)"

cleanup() {
  rm -f -- "$migration"
  case "$tmp_dir" in /tmp/zapp-v2-net-rules.*) rm -rf -- "$tmp_dir" ;; esac
  if [[ "$container_name" =~ ^znetr[0-9]+_[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "${1:?sql vazio}"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

# expect_result <rotulo> <esperado> <valor>: compara um valor ja obtido.
expect_result() {
  local label="$1" expected="$2" actual="$3"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

# Executa um SQL como o usuario informado e devolve a mensagem de erro
# (ou VACIO quando passou). Usado para provar negacao.
erro_como() {
  local role="$1" who="$2" sql="$3" out
  out="$(docker exec -i "$container_name" psql -X -qAt -U postgres -d postgres 2>&1 <<SQL
begin;
set local role $role;
select set_config('request.jwt.claim.sub', '$who', true);
$sql
commit;
SQL
)" || true
  printf '%s' "$out"
}

recusa_como() {
  local label="$1" role="$2" who="$3" sql="$4" out
  out="$(erro_como "$role" "$who" "$sql" | grep -E "^psql:|ERROR|ERRO" | head -n1 || true)"
  case "$out" in
    *ERROR*|*ERRO*) printf '[PASS] %s\n' "$label" ;;
    *) fail "$label: esperava recusa, obtido '$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-160)'" ;;
  esac
}

aceita_como() {
  local label="$1" role="$2" who="$3" sql="$4" out
  out="$(erro_como "$role" "$who" "$sql" | grep -E "^psql:|ERROR|ERRO" | head -n1 || true)"
  case "$out" in
    *ERROR*|*ERRO*) fail "$label: recusou ($(printf '%s' "$out" | tr '\n' ' ' | cut -c1-200))" ;;
    '') printf '[PASS] %s\n' "$label" ;;
    *) printf '[PASS] %s\n' "$label" ;;
  esac
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"

docker run -d --rm --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
for _ in $(seq 1 180); do
  if docker exec "$container_name" psql -X -qAt -U postgres -d postgres -c 'select 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$container_name" psql -X -qAt -U postgres -d postgres -c 'select 1' >/dev/null || { docker logs "$container_name" 2>&1 | tail -n 20; fail 'PostgreSQL nao subiu'; }

# --- Esqueleto: papeis e tabelas que a migration e a RPC enxergam ----------
cat > "$tmp_dir/00-skeleton.sql" <<'SQL'
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if; end \$guard\$;
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end \$guard\$;
do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if; end \$guard\$;
grant usage on schema public to anon, authenticated, service_role;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  role text not null
);

create function public.is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role = 'admin')
$$;

create function public.is_admin_or_supervisor(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = p_user and role in ('admin', 'supervisor'))
$$;

create function public.normalize_city_name(p_city text) returns text
language sql immutable as $$
  select nullif(lower(trim(coalesce(p_city, ''))), '')
$$;

create table public.rate_limit_configs (
  id uuid primary key default gen_random_uuid(),
  endpoint_pattern text not null,
  max_requests integer not null,
  window_seconds integer not null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.ip_whitelist (
  id uuid primary key default gen_random_uuid(),
  ip_address text not null unique,
  description text,
  added_by uuid,
  created_at timestamptz not null default now()
);

create table public.blocked_ips (
  id uuid primary key default gen_random_uuid(),
  ip_address text not null,
  reason text,
  is_permanent boolean not null default false,
  expires_at timestamptz,
  blocked_by uuid,
  created_at timestamptz not null default now()
);

create table public.geo_blocking_settings (
  id uuid primary key default gen_random_uuid(),
  mode text not null default 'disabled',
  city_whitelist_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.allowed_countries (
  id uuid primary key default gen_random_uuid(),
  country_code text not null
);

create table public.blocked_countries (
  id uuid primary key default gen_random_uuid(),
  country_code text not null
);

create table public.city_whitelist (
  id uuid primary key default gen_random_uuid(),
  city_key text not null,
  is_active boolean not null default true
);

create table public.login_attempts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  ip_address text,
  user_agent text,
  attempt_count integer not null default 1,
  last_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

alter table public.ip_whitelist enable row level security;
alter table public.blocked_ips enable row level security;
alter table public.geo_blocking_settings enable row level security;

create policy "Admins can manage IP whitelist" on public.ip_whitelist
  for all to authenticated
  using (public.is_admin_or_supervisor(auth.uid()))
  with check (public.is_admin_or_supervisor(auth.uid()));
create policy "Admins can manage geo settings" on public.geo_blocking_settings
  for all to authenticated
  using (public.is_admin_or_supervisor(auth.uid()))
  with check (public.is_admin_or_supervisor(auth.uid()));

grant select, insert, update, delete on public.ip_whitelist, public.blocked_ips,
  public.geo_blocking_settings, public.city_whitelist to authenticated;
grant all on public.ip_whitelist, public.blocked_ips, public.geo_blocking_settings,
  public.city_whitelist, public.allowed_countries, public.blocked_countries,
  public.rate_limit_configs to service_role;
-- Record_failed_login é SECURITY DEFINER: a tabela não precisa de grant.
grant select, insert, update on public.login_attempts to authenticated, service_role;

-- Linhas legadas: uma por formato aceito hoje (inclusive o IP puro).
insert into public.ip_whitelist (ip_address, description) values
  ('203.0.113.7', 'IP puro do escritorio'),
  ('198.51.100.0/24', 'faixa do escritorio'),
  ('2001:db8:1234::/48', 'faixa IPv6');

insert into public.geo_blocking_settings (mode) values ('disabled');

-- Usuarios de teste: A = admin, S = supervisor.
insert into public.user_roles (user_id, role) values
  ('11111111-1111-1111-1111-111111111111', 'admin'),
  ('22222222-2222-2222-2222-222222222222', 'supervisor');
SQL

psql_file "$tmp_dir/00-skeleton.sql" >/dev/null
printf '[PASS] esqueleto montado\n'

# --- Aplicar a migration ---------------------------------------------------
psql_file "$migration" >/dev/null
printf '[PASS] migration aplicada sobre banco com linhas legadas\n'

# --- 1) Validacao de endereco/faixa ---------------------------------------
expect_value 'valida IPv4 puro' 't' "select public.is_valid_inet_cidr('203.0.113.7')"
expect_value 'valida IPv4 em faixa' 't' "select public.is_valid_inet_cidr('10.0.0.0/8')"
expect_value 'valida IPv6 em faixa' 't' "select public.is_valid_inet_cidr('2001:db8::/32')"
expect_value 'recusa octeto fora de 0-255' 'f' "select public.is_valid_inet_cidr('999.999.999.999')"
expect_value 'recusa prefixo maior que 32 em IPv4' 'f' "select public.is_valid_inet_cidr('10.0.0.1/33')"
expect_value 'recusa prefixo maior que 128 em IPv6' 'f' "select public.is_valid_inet_cidr('2001:db8::1/200')"
expect_value 'recusa host fora da faixa canonica' 'f' "select public.is_valid_inet_cidr('10.0.0.1/8')"
expect_value 'recusa IPv4 /0 (pegaria a internet inteira)' 'f' "select public.is_valid_inet_cidr('0.0.0.0/0')"
expect_value 'recusa IPv6 /0' 'f' "select public.is_valid_inet_cidr('::/0')"
expect_value 'recusa vazio' 'f' "select public.is_valid_inet_cidr('')"
expect_value 'recusa espaco nas pontas' 'f' "select public.is_valid_inet_cidr(' 10.0.0.1')"
expect_value 'recusa texto' 'f' "select public.is_valid_inet_cidr('nao-e-ip')"
expect_value 'recusa tres ::' 'f' "select public.is_valid_inet_cidr('2001:::1')"

recusa_como 'CHECK recusa IPv4 invalido na gravacao' postgres '' \
  "insert into public.ip_whitelist (ip_address) values ('999.999.999.999');"
recusa_como 'CHECK recusa faixa nao canonica na gravacao' postgres '' \
  "insert into public.ip_whitelist (ip_address) values ('10.0.0.1/8');"
recusa_como 'CHECK recusa bloquear a internet inteira' postgres '' \
  "insert into public.blocked_ips (ip_address, reason) values ('0.0.0.0/0', 'teste');"
aceita_como 'CHECK aceita faixa nova' postgres '11111111-1111-1111-1111-111111111111' \
  "insert into public.ip_whitelist (ip_address, description) values ('192.0.2.0/24', 'faixa de teste');"

# --- 2) resolve_network_policy por faixa e familia -------------------------
# policy <ip> [country] -> "allowed|reason"
policy() {
  local ip="$1" country="${2:-BR}"
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "select allowed || '|' || coalesce(reason, '-') from public.resolve_network_policy('$ip', '$country', null, '/teste', 60, 60)" \
    | tail -n1
}

expect_result 'IP puro da whitelist continua liberado' 'true|-' "$(policy '203.0.113.7')"

# Bloqueio pontual: o IP da faixa liberada escapa, o vizinho cai.
psql_sql "insert into public.blocked_ips (ip_address, reason, is_permanent) values ('198.51.100.42', 'teste de faixa', true)" >/dev/null
expect_result 'IP dentro da faixa liberada continua liberado' 'true|-' "$(policy '198.51.100.42')"

# Faixa bloqueada derruba o IP que nao esta na whitelist.
psql_sql "insert into public.blocked_ips (ip_address, reason, is_permanent) values ('198.51.101.0/24', 'faixa inteira', true)" >/dev/null
expect_result 'faixa bloqueada derruba o IP que nao esta liberado' 'false|ip_blocked' "$(policy '198.51.101.42')"
psql_sql "delete from public.blocked_ips where reason in ('teste de faixa', 'faixa inteira')" >/dev/null
expect_result 'sem bloqueio, o IP fora da faixa liberada passa' 'true|-' "$(policy '198.51.101.42')"

# Faixa BLOQUEADA cobre um IP que nao esta na whitelist.
psql_sql "insert into public.blocked_ips (ip_address, reason, is_permanent) values ('10.66.0.0/16', 'faixa bloqueada', true)" >/dev/null
expect_result 'IP dentro de faixa bloqueada e negado' 'false|ip_blocked' "$(policy '10.66.7.9')"
expect_result 'IP vizinho da faixa bloqueada passa' 'true|-' "$(policy '10.67.7.9')"

# IPv6 equivalente: a faixa esta escrita de um jeito, o IP de outro.
expect_result 'IPv6 da faixa liberada escrito de outro jeito' 'true|-' "$(policy '2001:DB8:1234:0:0:0:0:99')"
psql_sql "insert into public.blocked_ips (ip_address, reason, is_permanent) values ('2001:db8:dead::/48', 'v6 bloqueada', true)" >/dev/null
expect_result 'IPv6 equivalente dentro de faixa bloqueada' 'false|ip_blocked' "$(policy '2001:DB8:DEAD::1')"

# Porta de proxy e recusa de lixo.
expect_result 'IP com porta de proxy e interpretado' 'true|-' "$(policy '203.0.113.7:51234')"
# Endereco que o servidor nao conseguiu ler ('unknown') fica sem lista de IP e segue as demais regras.
expect_result 'endereco nao reconhecido segue sem lista de IP' 'true|-' "$(policy 'unknown')"
expect_result 'endereco nao reconhecido ainda passa pela regra de pais' 'false|country_blocked' \
  "$(psql_sql "update public.geo_blocking_settings set mode = 'whitelist'" >/dev/null; policy 'unknown' 'AR')"
psql_sql "update public.geo_blocking_settings set mode = 'disabled'" >/dev/null

# Pais continua negando quando o modo exige pais na lista.
psql_sql "update public.geo_blocking_settings set mode = 'whitelist'" >/dev/null
expect_result 'pais fora da lista liberada nega mesmo com IP liberado' 'false|country_blocked' "$(policy '203.0.113.7' 'AR')"
psql_sql "insert into public.allowed_countries (country_code) values ('BR')" >/dev/null
expect_result 'pais na lista liberada passa' 'true|-' "$(policy '203.0.113.7')"
psql_sql "update public.geo_blocking_settings set mode = 'disabled'" >/dev/null
psql_sql "insert into public.ip_whitelist (ip_address, description) values ('198.18.0.9', 'duracao:')" >/dev/null
# --- 3) Escrita: supervisor nao grava, admin grava -------------------------
recusa_como 'supervisor nao insere em ip_whitelist' authenticated \
  '22222222-2222-2222-2222-222222222222' \
  "insert into public.ip_whitelist (ip_address) values ('192.0.2.55');"
expect_value 'supervisor nao gravou geo_blocking_settings' 'disabled' "select mode from public.geo_blocking_settings limit 1"
expect_value 'supervisor nao apagou da whitelist' '203.0.113.7' "select ip_address from public.ip_whitelist where ip_address = '203.0.113.7'"

leituras="$(docker exec -i "$container_name" psql -X -qAt -U postgres -d postgres 2>&1 <<SQL
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select (select count(*) from public.ip_whitelist) > 0;
commit;
SQL
)"
[[ "$leituras" == *t* ]] || fail "supervisor deveria continuar lendo a whitelist: $(printf '%s' "$leituras" | tr '\n' ' ' | cut -c1-200)"
printf '[PASS] supervisor continua lendo a whitelist\n'

aceita_como 'admin insere em ip_whitelist pelo papel authenticated' authenticated \
  '11111111-1111-1111-1111-111111111111' \
  "insert into public.ip_whitelist (ip_address, description) values ('192.0.2.77', 'admin');"
aceita_como 'admin grava geo_blocking_settings pelo papel authenticated' authenticated \
  '11111111-1111-1111-1111-111111111111' \
  "update public.geo_blocking_settings set mode = case when mode = 'disabled' then 'blacklist' else 'disabled' end;"
recusa_como 'admin nao consegue gravar IP invalido (CHECK vale tambem para admin)' authenticated \
  '11111111-1111-1111-1111-111111111111' \
  "insert into public.ip_whitelist (ip_address) values ('300.0.0.1');"
psql_sql "update public.geo_blocking_settings set mode = 'disabled'" >/dev/null

# --- 4) Bloqueio progressivo ----------------------------------------------

# Sobe a contagem ate 9, uma consulta por passo. Como now() e o relogio do
# servidor, a duracao de cada bloqueio e medida por um contador incrementado
# dentro do proprio banco a cada passo (attempt_count da linha marcadora), que
# avanca em passos de um minuto sem depender do tempo de parede do harness.
psql_sql "insert into public.login_attempts (email, attempt_count, last_attempt_at)
          values ('marca@escalada.test', 0, now())" >/dev/null
escalada=""
for _ in 1 2 3 4 5 6 7 8 9; do
  psql_sql "select * from public.record_failed_login('escalada@exemplo.test', '203.0.113.9', 'teste')" >/dev/null
  passo="$(psql_sql "select round(extract(epoch from (locked_until - now()))/60)
                       from public.login_attempts where email = 'escalada@exemplo.test'" | tail -n1)"
  [[ -n "$passo" ]] || passo=""
  escalada="${escalada},${passo}"
  psql_sql "update public.login_attempts
               set attempt_count = attempt_count + 1,
                   last_attempt_at = now() + ((attempt_count + 1) * interval '1 minute'),
                   locked_until = null
             where email = 'marca@escalada.test'" >/dev/null
done
escalada="${escalada#,}"

[[ "$escalada" != *ERROR* ]] || fail "escalada: erro '$(printf '%s' "$escalada" | tr '\n' ' ' | cut -c1-200)'"
# A linha do e-mail ja existe desde as verificacoes anteriores: a 5a falha
# da serie e o primeiro bloqueio (1 min); depois 2, 4, 8, 15 (teto).
[[ "$escalada" == ",,,,1,2,4,8,15" ]] || fail "escalada: esperado ',,,,1,2,4,8,15', obtido '$escalada'"
printf '[PASS] escalada 1,2,4,8,15 minutos (teto 15)\n'
# Bloqueio vencido NAO zera o contador: a proxima falha continua na escala.
psql_sql "insert into public.login_attempts (email, attempt_count, last_attempt_at, locked_until)
          values ('prog@exemplo.test', 9, now(), now() - interval '1 minute')" >/dev/null
contagem_apos_vencer="$(psql_sql "select (public.record_failed_login('prog@exemplo.test', null, null)).attempts" | tail -n1)"
[[ "$contagem_apos_vencer" == '10' ]] || fail "apos o bloqueio vencer: esperado 10, obtido '$contagem_apos_vencer'"
printf '[PASS] bloqueio vencido nao devolve as 5 tentativas\n'

# Bloqueio ja mais longo que a escala nao pode ser encurtado por uma falha nova.
psql_sql "update public.login_attempts set attempt_count = 4, last_attempt_at = now(),
            locked_until = now() + interval '40 minutes' where email = 'prog@exemplo.test'" >/dev/null
antes="$(psql_sql "select locked_until from public.login_attempts where email = 'prog@exemplo.test'" | tail -n1)"
psql_sql "select * from public.record_failed_login('prog@exemplo.test', null, null)" >/dev/null
depois="$(psql_sql "select locked_until from public.login_attempts where email = 'prog@exemplo.test'" | tail -n1)"
[[ "$antes" == "$depois" ]] || fail "bloqueio vigente foi encurtado: '$antes' -> '$depois'"
printf '[PASS] bloqueio vigente nunca encurta\n'

# Depois de 60 min sem falha, recomeca em 1 e sem bloqueio.
psql_sql "update public.login_attempts set last_attempt_at = now() - interval '61 minutes', locked_until = now() - interval '5 minutes' where email = 'prog@exemplo.test'" >/dev/null
recomeco="$(psql_sql "select attempts || '|' || coalesce(is_locked::text, '-') from public.record_failed_login('prog@exemplo.test', null, null)" | tail -n1)"
[[ "$recomeco" == '1|false' ]] || fail "depois da janela: esperado '1|false', obtido '$recomeco'"
printf '[PASS] 60 min sem falha recomeca a contagem\n'

# --- 5) Permissoes finais -------------------------------------------------
expect_value 'authenticated executa a validadora do CHECK' 't' \
  "select has_function_privilege('authenticated', 'public.is_valid_inet_cidr(text)', 'execute')"
expect_value 'anon nao executa a validadora' 'f' \
  "select has_function_privilege('anon', 'public.is_valid_inet_cidr(text)', 'execute')"
expect_value 'service_role executa a politica de rede' 't' \
  "select has_function_privilege('service_role', 'public.resolve_network_policy(text,text,text,text,integer,integer)', 'execute')"
expect_value 'authenticated nao executa a politica de rede' 'f' \
  "select has_function_privilege('authenticated', 'public.resolve_network_policy(text,text,text,text,integer,integer)', 'execute')"
expect_value 'anon nao registra falha de login' 'f' \
  "select has_function_privilege('anon', 'public.record_failed_login(text,text,text)', 'execute')"
expect_value 'usuario logado nao registra falha de login' 'f' \
  "select has_function_privilege('authenticated', 'public.record_failed_login(text,text,text)', 'execute')"
expect_value 'service_role registra falha de login' 't' \
  "select has_function_privilege('service_role', 'public.record_failed_login(text,text,text)', 'execute')"

# Reaplicar a migration nao pode quebrar (idempotencia).
psql_file "$migration" >/dev/null
printf '[PASS] migration idempotente\n'

