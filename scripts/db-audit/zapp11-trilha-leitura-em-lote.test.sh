#!/usr/bin/env bash
# ZAPP-11 — trilha de leitura em lote (AUDITORIA-SAIDA-DE-INFORMACAO §2.7).
#
# O achado: admin/supervisor lê TODOS os contatos, mensagens e perfis pela API,
# sem teto e sem registro de quem leu. A RLS não pode ser anulada (quebraria a
# supervisão); a mitigação é trilha de leitura em lote + alerta de volume.
#
# ESTE CONTRATO prova, contra o ARQUIVO REAL da migration, em PostgreSQL 17 e
# PostgREST descartáveis (nenhuma credencial de produção):
#   A) A trilha nasce so-inserção: `authenticated` e `anon` NÃO inserem nem
#      apagam `rls_leituras_bulk` (RLS USING(false) + REVOKE de DML).
#   B) `registrar_leitura_em_lote` recusa volume > 100 (teto real de ZAPP-08/09),
#      volume <= 0, tabela fora da lista e origem inválida (22023).
#   C) Leitura abaixo do limiar (<= 50) NÃO polui a trilha (retorno 0).
#   D) Leitura acima do limiar grava quem, quando, tabela, volume, origem,
#      request_id, ip e user_agent — e NENHUM conteúdo lido.
#   E) Alerta: quem passa de 1000 linhas em 24h aparece em
#      `zapp_leitura_bulk_por_usuario`; abaixo disso, não aparece.
#   F) Retenção de 365 dias remove só o que passou do prazo.
#   G) Idempotência: reaplicar a migration não cria nem duplica nada.
#   H) Pela API REAL (PostgREST, JWT de admin): POST na tabela é recusado, a RPC
#      registra, e o GET seguinte enxerga o registro.
#
# Uso: bash scripts/db-audit/zapp11-trilha-leitura-em-lote.test.sh
#      ZAPP11_TEST_POSTGRES_IMAGE=postgres:17-alpine
#      ZAPP11_TEST_POSTGREST_IMAGE=public.ecr.aws/supabase/postgrest:v14.5

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261219200000_aud_zapp11_trilha_leitura_em_lote.sql"
pg_image="${ZAPP11_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
pgrst_image="${ZAPP11_TEST_POSTGREST_IMAGE:-public.ecr.aws/supabase/postgrest:v14.5}"
run_key="$$$RANDOM"
pg_name="zapp-zapp11-pg-$run_key"
pgrst_name="zapp-zapp11-pgrst-$run_key"
net_name="zapp-zapp11-net-$run_key"
jwt_secret="zapp11-postgrest-test-secret-32-chars"
ADMIN_SUB='30000000-0000-4000-8000-0000000000a1'
AGENT_SUB='30000000-0000-4000-8000-0000000000a2'

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
pass() { printf '[PASS] %s\n' "$1"; }

cleanup() {
  docker rm -f -v "$pgrst_name" >/dev/null 2>&1 || true
  docker rm -f -v "$pg_name" >/dev/null 2>&1 || true
  docker network rm "$net_name" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration ausente: $migration"

# ── leitura estatica do arquivo do repo ───────────────────────────────────────
for agulha in \
  'CREATE TABLE IF NOT EXISTS public.rls_leituras_bulk' \
  'USING (public.is_admin_or_supervisor(auth.uid()))' \
  'WITH CHECK (false)' \
  'IF p_linhas IS NULL OR p_linhas <= 0 OR p_linhas > 100 THEN' \
  'SECURITY DEFINER' \
  'SET search_path = pg_catalog, public' \
  'REVOKE ALL ON FUNCTION public.expurgar_rls_leituras_bulk(timestamptz) FROM anon, authenticated;'
do
  grep -qF "$agulha" "$migration" || fail "o repo perdeu: $agulha"
done
pass 'o arquivo do repo mantem trilha so-insercao, guarda de teto, definer e retencao'

psql_q() { docker exec -i "$pg_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }

jwt_for() { # role sub
  JWT_SECRET="$jwt_secret" ROLE="$1" SUB="$2" python3 - <<'PY'
import base64, hashlib, hmac, json, os, time
def b64(raw): return base64.urlsafe_b64encode(raw).rstrip(b'=')
header = b64(json.dumps({"alg":"HS256","typ":"JWT"}, separators=(',',':')).encode())
payload = b64(json.dumps({"role":os.environ["ROLE"],"sub":os.environ["SUB"],
                          "exp":int(time.time())+3600}, separators=(',',':')).encode())
sig = b64(hmac.new(os.environ["JWT_SECRET"].encode(), header+b'.'+payload, hashlib.sha256).digest())
print((header+b'.'+payload+b'.'+sig).decode())
PY
}

# ── banco descartável ────────────────────────────────────────────────────────
docker network create "$net_name" >/dev/null
docker run --rm -d --name "$pg_name" --network "$net_name" \
  -e POSTGRES_PASSWORD=zapp11_test_only "$pg_image" >/dev/null

ready=0
for _ in $(seq 1 60); do
  if psql_q 'SELECT 1' >/dev/null 2>&1; then ready=$((ready+1)); (( ready >= 2 )) && break; else ready=0; fi
  sleep 1
done
(( ready >= 2 )) || { printf 'FAIL: PostgreSQL de teste nao iniciou\n' >&2; exit 1; }

# Esqueleto mínimo: papéis reais, auth.uid(), is_admin_or_supervisor e as tabelas
# do achado (só o suficiente para exercitar a migration real).
docker exec -i "$pg_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null <<'SQL'
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD 'zapp11_test_only'; end if; end $guard$; END IF; END $__guard__$;
GRANT anon, authenticated, service_role TO authenticator;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
                  current_setting('request.jwt.claim.sub', true))::uuid
$$;
CREATE TABLE public.contacts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text);
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), corpo text);
CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid);
CREATE FUNCTION public.is_admin_or_supervisor(_u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT true
$$;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
-- O authenticator precisa de USAGE em public e auth para o PostgREST abrir a
-- conexao; sem isso ele falha em `password authentication failed` e o job
-- morre com uma mensagem que parece senha errada.
GRANT USAGE ON SCHEMA public, auth TO authenticator, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.contacts, public.messages, public.profiles TO authenticated;
GRANT SELECT ON public.contacts, public.messages, public.profiles TO anon;
CREATE POLICY "sup le tudo" ON public.contacts FOR SELECT TO authenticated USING (true);
CREATE POLICY "sup le tudo" ON public.messages FOR SELECT TO authenticated USING (true);
SQL
pass 'esqueleto com papeis reais pronto'

docker exec -i "$pg_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "$migration" >/dev/null
pass 'migration real aplicada sem erro'

# ── A) trilha é so-inserção ──────────────────────────────────────────────────
admin_call="BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub='$ADMIN_SUB';"
anon_call="BEGIN; SET LOCAL ROLE anon; SET LOCAL request.jwt.claim.sub='$ADMIN_SUB';"
chk_err() { # label sql_code sql
  local out status
  set +e
  out="$(docker exec -i "$pg_name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$3" 2>&1)"
  status=$?
  set -e
  (( status != 0 )) || { printf '%s\n' "$out" >&2; fail "$1: deveria falhar, mas passou"; }
  case "$out" in
    *42501*|*"permission denied"*|*"violates row-level security"*) ;;
    *zapp11_*) ;;
    *) printf '%s\n' "$out" >&2; fail "$1: erro inesperado (esperava $2)";;
  esac
  pass "$1"
}
chk_err 'A1 authenticated nao insere na trilha' 42501 \
  "$admin_call INSERT INTO public.rls_leituras_bulk (tabela, linhas_lidas, limite) VALUES ('contacts', 99, 50); COMMIT;"
chk_err 'A2 authenticated nao apaga a trilha' 42501 \
  "$admin_call DELETE FROM public.rls_leituras_bulk; COMMIT;"
chk_err 'A3 anon nao le a trilha' 42501 \
  "$anon_call SELECT count(*) FROM public.rls_leituras_bulk; COMMIT;"
chk_err 'A4 anon nao executa a RPC de registro' 42501 \
  "$anon_call SELECT public.registrar_leitura_em_lote('contacts', 99); COMMIT;"

# ── B) guardas da RPC ───────────────────────────────────────────────────────
chk_err 'B1 recusa volume acima do teto (101)' 22023 \
  "$admin_call SELECT public.registrar_leitura_em_lote('contacts', 101); COMMIT;"
chk_err 'B2 recusa volume zero' 22023 \
  "$admin_call SELECT public.registrar_leitura_em_lote('contacts', 0); COMMIT;"
chk_err 'B3 recusa tabela fora da lista' 22023 \
  "$admin_call SELECT public.registrar_leitura_em_lote('clientes', 99); COMMIT;"
chk_err 'B4 recusa origem invalida' 22023 \
  "$admin_call SELECT public.registrar_leitura_em_lote('contacts', 99, 'ssh'); COMMIT;"

# ── C/D) limiar e conteúdo do registro ──────────────────────────────────────
below="$(psql_q "$admin_call SELECT public.registrar_leitura_em_lote('contacts', 50); COMMIT;")"
[[ "$below" == '0' ]] || fail "C1 leitura no limiar deveria retornar 0, veio '$below'"
pass 'C1 leitura <= 50 nao entra na trilha'

recorded="$(psql_q "$admin_call SELECT public.registrar_leitura_em_lote('contacts', 80, 'rest', 'req-z11', '203.0.113.7', 'agente/1.0'); COMMIT;")"
[[ "$recorded" =~ ^[0-9]+$ ]] && (( recorded > 0 )) || fail "D1 leitura em lote deveria gravar (veio '$recorded')"
pass 'D1 leitura > 50 entra na trilha'

linha="$(psql_q "SELECT usuario_id || '|' || tabela || '|' || linhas_lidas || '|' || limite || '|' || origem || '|' || request_id || '|' || ip || '|' || user_agent FROM public.rls_leituras_bulk WHERE id = $recorded")"
[[ "$linha" == "$ADMIN_SUB|contacts|80|50|rest|req-z11|203.0.113.7|agente/1.0" ]] ||
  fail "D2 registro divergente: $linha"
pass 'D2 registro guarda quem, o que, quanto, origem, request_id, ip e user_agent'

colunas="$(psql_q "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='rls_leituras_bulk'")"
conteudo="$(psql_q "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='rls_leituras_bulk' AND column_name IN ('nome','telefone','corpo','conteudo','mensagem')")"
[[ "$conteudo" == '0' ]] || fail 'D3 a trilha guarda conteudo lido'
(( colunas > 0 )) || fail 'D3 a trilha nao tem colunas'
pass 'D3 a trilha nao guarda nenhum conteudo lido'

# ── E) alerta de volume ────────────────────────────────────────────────────
psql_q "INSERT INTO public.rls_leituras_bulk (tabela, linhas_lidas, limite) SELECT 'messages', 95, 50 FROM generate_series(1, 12)" >/dev/null
alerta="$(psql_q "SELECT tabela || ':' || leituras FROM public.zapp_leitura_bulk_por_usuario ORDER BY linhas_totais DESC")"
[[ "$alerta" == 'messages:12' ]] || fail "E1 alerta esperado 'messages:12', obtido '$alerta'"
pass 'E1 quem passa de 1000 linhas em 24h aparece no alerta'

psql_q "UPDATE public.rls_leituras_bulk SET linhas_lidas = 60" >/dev/null
resto="$(psql_q "SELECT count(*) FROM public.zapp_leitura_bulk_por_usuario")"
[[ "$resto" == '0' ]] || fail "E2 alerta disparou sem volume anormal ($resto linhas)"
pass 'E2 volume normal nao gera alerta'

# ── F/G) retenção e idempotência ───────────────────────────────────────────
antes="$(psql_q 'SELECT count(*) FROM public.rls_leituras_bulk')"
psql_q "INSERT INTO public.rls_leituras_bulk (ocorrido_em, tabela, linhas_lidas, limite) VALUES (now() - interval '400 days', 'contacts', 80, 50)" >/dev/null
removidas="$(psql_q 'SELECT public.expurgar_rls_leituras_bulk()')"
[[ "$removidas" == '1' ]] || fail "F1 retencao deveria remover 1, removeu '$removidas'"
depois="$(psql_q 'SELECT count(*) FROM public.rls_leituras_bulk')"
[[ "$depois" == "$antes" ]] || fail "F2 retencao removeu demais ($antes -> $depois)"
pass 'F1/F2 retencao de 365 dias remove so o que passou do prazo'

docker exec -i "$pg_name" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "$migration" >/dev/null
depois2="$(psql_q 'SELECT count(*) FROM public.rls_leituras_bulk')"
[[ "$depois2" == "$depois" ]] || fail 'G1 reaplicar a migration mudou a trilha'
pass 'G1 migration idempotente (reaplicar nao duplica nem apaga)'

# ── H) caminho real pela API (PostgREST) ───────────────────────────────────
docker image inspect "$pgrst_image" >/dev/null 2>&1 || fail "imagem do PostgREST indisponivel ($pgrst_image)"
# `docker run` sem checagem deixava o PostgREST nascer morto (imagem ok, create
# ou start recusado) e o log acabava virando "encerrou antes de expor IP" — um
# retry de bootstrap para uma falha real. O pull e o run precisam falar alto.
if ! docker pull "$pgrst_image" >/dev/null 2>&1; then
  fail "registro de imagens indisponivel para $pgrst_image"
fi
if ! run_out="$(docker run --rm -d --name "$pgrst_name" --network "$net_name" \
  -e PGRST_DB_URI="postgres://authenticator:zapp11_test_only@$pg_name:5432/postgres" \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET="$jwt_secret" -e PGRST_SERVER_PORT=3000 \
  "$pgrst_image" 2>&1)"; then
  fail "PostgREST nao subiu: $run_out"
fi

# O container pode sair sozinho entre o `run` e o `inspect` (postgrest ainda sem
# a rede pronta, ou Postgres fechando). Sem o retry o teste morre com um
# "Error: No such object" que nao diz nada sobre o contrato; aqui a corrida vira
# nova tentativa e o container morto vira falha explicita.
pgrst_ip=""
for _ in $(seq 1 15); do
  pgrst_ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$pgrst_name" 2>/dev/null || true)"
  [[ -n "$pgrst_ip" ]] && break
  if ! docker inspect -f '{{.State.Running}}' "$pgrst_name" >/dev/null 2>&1; then
    fail "PostgREST encerrou antes de expor IP: $(docker logs "$pgrst_name" 2>&1 | tail -3 | tr '\n' ' ' || true)"
  fi
  sleep 1
done
[[ -n "$pgrst_ip" ]] || fail 'PostgREST sem IP na rede de teste'
api="http://$pgrst_ip:3000"
no_proxy_prefix="${NO_PROXY:-${no_proxy:-}}"
[[ -z "$no_proxy_prefix" ]] || no_proxy_prefix+=','
no_proxy_prefix+="$pgrst_ip"
api_ready=false
for _ in $(seq 1 60); do
  if curl --noproxy '*' -sf --connect-timeout 2 --max-time 5 "$api/" >/dev/null 2>&1; then api_ready=true; break; fi
  sleep 1
done
[[ "$api_ready" == true ]] || fail 'PostgREST nao subiu'

admin_jwt="$(jwt_for authenticated "$ADMIN_SUB")"
agent_jwt="$(jwt_for authenticated "$AGENT_SUB")"
anon_jwt="$(jwt_for anon "$ADMIN_SUB")"

psql_q "INSERT INTO public.contacts (nome) SELECT 'c' || g FROM generate_series(1, 80) g" >/dev/null

# a supervisione continua lendo (a RLS nao mudou)
lidos="$(NO_PROXY="$no_proxy_prefix" no_proxy="$no_proxy_prefix" curl --noproxy '*' -sf -H "Authorization: Bearer $admin_jwt" -H 'Prefer: count=exact' "$api/contacts?select=id&limit=100" -o /dev/null -w '%{header_json}' | python3 -c 'import json,sys; h=json.load(sys.stdin); print(h.get("content-range",[""])[0].split("/")[-1])')"
[[ "$lidos" == '80' ]] || fail "H1 supervisao deveria ler 80 contatos, leu '$lidos'"
pass 'H1 a RLS de supervisao continua intacta (le todos os contatos)'

status_ins="$(NO_PROXY="$no_proxy_prefix" no_proxy="$no_proxy_prefix" curl --noproxy '*' -s -o /dev/null -w '%{http_code}' \
  -X POST "$api/rls_leituras_bulk" -H "Authorization: Bearer $admin_jwt" -H 'Content-Type: application/json' \
  -d '{"tabela":"contacts","linhas_lidas":99,"limite":50}')"
[[ "$status_ins" =~ ^40[0-9]$ ]] || fail "H2 POST direto na trilha deveria ser recusado, veio $status_ins"
pass "H2 POST direto na trilha recusado pela API ($status_ins)"

id_api="$(NO_PROXY="$no_proxy_prefix" no_proxy="$no_proxy_prefix" curl --noproxy '*' -s --fail-with-body \
  -X POST "$api/rpc/registrar_leitura_em_lote" -H "Authorization: Bearer $admin_jwt" -H 'Content-Type: application/json' \
  -d '{"p_tabela":"contacts","p_linhas":80,"p_origem":"rest","p_request_id":"req-http"}' | tr -d '"')"
[[ "$id_api" =~ ^[0-9]+$ ]] && (( id_api > 0 )) || fail "H3 a RPC pela API nao gravou (veio '$id_api')"
pass 'H3 RPC de registro funciona pela API'

visivel="$(NO_PROXY="$no_proxy_prefix" no_proxy="$no_proxy_prefix" curl --noproxy '*' -sf \
  -H "Authorization: Bearer $admin_jwt" "$api/rls_leituras_bulk?select=id,tabela,linhas_lidas,origem,request_id&id=eq.$id_api")"
[[ "$visivel" == *'"tabela":"contacts"'* && "$visivel" == *'"request_id":"req-http"'* ]] ||
  fail "H4 admin nao enxerga o proprio registro: $visivel"
pass 'H4 admin enxerga o registro pela API'

# agente comum (nao admin): a policy de leitura exige admin/supervisor.
psql_q "CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_u uuid) RETURNS boolean LANGUAGE sql STABLE AS \$\$ SELECT _u <> '$AGENT_SUB'::uuid \$\$" >/dev/null
agente="$(NO_PROXY="$no_proxy_prefix" no_proxy="$no_proxy_prefix" curl --noproxy '*' -sf \
  -H "Authorization: Bearer $agent_jwt" "$api/rls_leituras_bulk?select=id")"
[[ "$agente" == '[]' ]] || fail "H5 agente comum enxergou a trilha: $agente"
pass 'H5 agente comum nao enxerga a trilha de leitura'

printf 'OK: contrato ZAPP-11 completo\n'
