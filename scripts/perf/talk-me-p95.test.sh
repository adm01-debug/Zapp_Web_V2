#!/usr/bin/env bash
# 049 / 088 (P3) - "p95 de leitura/claim" do TALK ME.
#
# Mede a RPC REAL (`talk_me_list_waiting` = leitura da fila, `talk_me_claim` =
# aceite) num Postgres 17 descartavel, com o PAPEL REAL (`SET ROLE
# authenticated` + `request.jwt.claims`) e volume sintetico configuravel. O
# tempo de cada amostra e tomado por `clock_timestamp()` dentro do proprio
# banco, sem rede no meio.
#
# Uso:
#   bash scripts/perf/talk-me-p95.test.sh
#   bash scripts/perf/talk-me-p95.test.sh --saida docs/design/medicoes/talk-me-p95
#
# Variaveis: TALK_ME_ITENS (contatos na fila, 500), TALK_ME_AMOSTRAS (25),
# TALK_ME_LIMIAR_LEITURA_MS (200), TALK_ME_LIMIAR_CLAIM_MS (50).
#
# O volume de 500 segue a navegacao sintetica registrada em
# docs/design/RELATORIO_EXECUCAO_TALK_ME_2026-09-30.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ITENS="${TALK_ME_ITENS:-500}"
AMOSTRAS="${TALK_ME_AMOSTRAS:-25}"
LIMIAR_LEITURA="${TALK_ME_LIMIAR_LEITURA_MS:-200}"
LIMIAR_CLAIM="${TALK_ME_LIMIAR_CLAIM_MS:-50}"
POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:17-alpine}"
SAIDA=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --saida) SAIDA="${2:-}"; shift 2 ;;
    *) echo "argumento desconhecido: $1" >&2; exit 2 ;;
  esac
done

container_name="talkme-p95-$$"
cleanup() { docker rm -f "$container_name" >/dev/null 2>&1 || true; }
fail() { printf '[FALHA] %s\n' "$*" >&2; exit 1; }

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}
psql_file() {
  local arquivo="$1"; shift
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@" < "$arquivo"
}
as_user() {
  local jwt="$1" sql="$2"
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -c "SET ROLE authenticated; SELECT set_config('request.jwt.claims', '$jwt', false);" \
    -c "$sql" | tail -n1
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'

printf '== container: %s (imagem %s)\n' "$container_name" "$POSTGRES_IMAGE"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$POSTGRES_IMAGE" >/dev/null

pronto=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then pronto=$((pronto + 1)); else pronto=0; fi
  if [[ "$pronto" -ge 2 ]]; then break; fi
  sleep 1
done
[[ "$pronto" -ge 2 ]] || fail 'PostgreSQL descartavel nao ficou pronto de forma estavel'

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM

cat > "$tmp_dir/pre.sql" <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $pre$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $pre$;
DO $pre$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $pre$;
DO $pre$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF; END $pre$;

CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT coalesce(
       nullif(current_setting('request.jwt.claim.sub', true), ''),
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
     )::uuid $$;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  name text,
  email text,
  role text DEFAULT 'agent',
  is_active boolean DEFAULT true
);
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE OR REPLACE FUNCTION public.get_profile_id_for_user(_user_id uuid)
  RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
  AS $function$ SELECT id FROM public.profiles WHERE user_id = _user_id LIMIT 1; $function$;
REVOKE EXECUTE ON FUNCTION public.get_profile_id_for_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_profile_id_for_user(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
  AS $function$
    SELECT EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role IN ('admin', 'supervisor')
    );
  $function$;
REVOKE EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid) TO authenticated;

-- Apenas as colunas que as RPCs medem (o ambiente ao vivo tem muito mais).
CREATE TABLE public.queues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  color text,
  is_active boolean DEFAULT true
);
CREATE TABLE public.queue_members (
  queue_id uuid,
  profile_id uuid,
  is_active boolean DEFAULT true
);
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  avatar_url text,
  company text,
  job_title text,
  queue_id uuid,
  assigned_to uuid,
  conversation_status text DEFAULT 'open',
  deleted_at timestamptz,
  channel_type text DEFAULT 'whatsapp',
  contact_type text DEFAULT 'cliente',
  group_category text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid,
  sender text,
  content text,
  message_type text DEFAULT 'text',
  media_url text,
  caption text,
  is_deleted boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.whatsapp_groups (group_id text);

-- Gate de modulo: sem a flag ligada as RPCs respondem vazio e o claim falha.
CREATE TABLE public.feature_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  description text
);
-- Historico do aceite: `talk_me_claim` le a primeira linha para devolver o
-- `claimed_at` original quando o contato ja e do proprio agente.
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text,
  entity_type text,
  entity_id uuid,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indices que a producao tem e que o caminho medido usa. Sem eles o numero
-- medido aqui nao representa producao (medido: 1000 itens davam 455 ms sem
-- estes indices). Fonte: migrations do repo.
CREATE INDEX idx_messages_contact_created ON public.messages (contact_id, created_at DESC);
CREATE INDEX idx_messages_contact_id ON public.messages (contact_id);
CREATE INDEX idx_contacts_assigned_to ON public.contacts (assigned_to);
CREATE INDEX idx_contacts_queue_id ON public.contacts (queue_id);
CREATE INDEX idx_contacts_created_at ON public.contacts (created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
SQL
psql_file "$tmp_dir/pre.sql" >/dev/null

cat > "$tmp_dir/seed.sql" <<'SQL'
DO $seed$
DECLARE
  v_queue uuid;
  v_profile uuid;
  v_contact uuid;
  i integer;
BEGIN
  INSERT INTO public.queues (name, color) VALUES ('Comercial', 'blue') RETURNING id INTO v_queue;
  INSERT INTO public.profiles (user_id, name, email, role)
    VALUES ('11111111-1111-1111-1111-111111111111', 'Agente Medidor', 'medidor@example.test', 'agent')
    RETURNING id INTO v_profile;
  INSERT INTO public.queue_members (queue_id, profile_id) VALUES (v_queue, v_profile);
  INSERT INTO public.feature_flags (key, enabled, description)
    VALUES ('inbox.talk-me', true, 'flag ligada para medir o caminho real');

  FOR i IN 1..__ITENS__ LOOP
    INSERT INTO public.contacts (name, queue_id, phone, conversation_status)
      VALUES ('Contato ' || i, v_queue, '5511999999' || lpad(i::text, 4, '0'), 'open')
      RETURNING id INTO v_contact;
    -- duas linhas do contato por conversa: e o formato que a leitura agrega
    INSERT INTO public.messages (contact_id, sender, content, created_at)
      VALUES (v_contact, 'contact', 'oi ' || i, now() - interval '30 minutes'),
             (v_contact, 'contact', 'alo ' || i, now() - interval '5 minutes');
  END LOOP;
END $seed$;
SQL
sed "s/__ITENS__/$ITENS/g" "$tmp_dir/seed.sql" > "$tmp_dir/seed-final.sql"
psql_file "$tmp_dir/seed-final.sql" >/dev/null

total="$(psql_sql 'SELECT count(*) FROM public.contacts')"
[[ "$total" == "$ITENS" ]] || fail "carga sintetica incompleta: $total de $ITENS contatos"
queue_id="$(psql_sql 'SELECT id FROM public.queues LIMIT 1')"
[[ -n "$queue_id" ]] || fail 'fila sintetica nao criada'
printf '[PASS] carga sintetica: %s contatos elegiveis na fila %s\n' "$total" "$queue_id"

jwt='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'

# A migration real do modulo precisa ter entrado antes de medir.
for f in \
  "$ROOT/supabase/migrations/20260930290000_talk_me_queue_claim.sql" \
  "$ROOT/supabase/migrations/20260930310000_harden_talk_me_authorization_and_groups.sql" \
  "$ROOT/supabase/migrations/20261020190001_talk_me_search_hardening.sql"; do
  [[ -f "$f" ]] || fail "migration nao encontrada: $f"
  psql_file "$f" >/dev/null
  printf '[PASS] migration aplicada: %s\n' "$(basename "$f")"
done

cat > "$tmp_dir/med.sql" <<'SQL'
-- Cronometro dentro do banco, no papel do chamador (SECURITY INVOKER):
-- auth.uid() e a autorizacao das RPCs rodam exatamente como em producao.
CREATE OR REPLACE FUNCTION public._med_leitura(p_queue uuid) RETURNS double precision
  LANGUAGE plpgsql AS $f$
DECLARE t0 timestamptz; n bigint;
BEGIN
  t0 := clock_timestamp();
  SELECT count(*) INTO n FROM public.talk_me_list_waiting(p_queue, NULL, 50, NULL, NULL);
  RETURN round(extract(epoch FROM (clock_timestamp() - t0)) * 1000, 3);
END $f$;

CREATE OR REPLACE FUNCTION public._med_claim(p_contact uuid) RETURNS double precision
  LANGUAGE plpgsql AS $f$
DECLARE t0 timestamptz; n bigint;
BEGIN
  t0 := clock_timestamp();
  SELECT count(*) INTO n FROM public.talk_me_claim(p_contact);
  RETURN round(extract(epoch FROM (clock_timestamp() - t0)) * 1000, 3);
END $f$;
SQL
psql_file "$tmp_dir/med.sql" >/dev/null

leitura=""
for _ in $(seq 1 "$AMOSTRAS"); do
  ms="$(as_user "$jwt" "SELECT public._med_leitura('$queue_id'::uuid)::text")"
  [[ -n "$ms" ]] || fail 'leitura: amostra sem tempo medido'
  leitura="$leitura $ms"
done

claim=""
for _ in $(seq 1 "$AMOSTRAS"); do
  alvo="$(psql_sql "SELECT contact_id FROM public.talk_me_eligible_waiting_contacts('$queue_id'::uuid) LIMIT 1")"
  [[ -n "$alvo" ]] || break
  ms="$(as_user "$jwt" "SELECT public._med_claim('$alvo'::uuid)::text")"
  [[ -n "$ms" ]] || fail 'claim: amostra sem tempo medido'
  claim="$claim $ms"
done

printf 'leitura:%s\nclaim:%s\n' "$leitura" "$claim" > "$tmp_dir/amostras.txt"

python3 - "$tmp_dir/amostras.txt" "$ITENS" "$LIMIAR_LEITURA" "$LIMIAR_CLAIM" "$POSTGRES_IMAGE" "$SAIDA" "$ROOT" <<'PY'
import json, os, statistics, subprocess, sys

amostras_path, itens, lim_leitura, lim_claim, imagem, saida, root = sys.argv[1:8]
dados = {}
for linha in open(amostras_path, encoding="utf-8"):
    nome, _, valores = linha.strip().partition(":")
    dados[nome] = [float(v) for v in valores.split() if v]

def p95(xs):
    xs = sorted(xs)
    k = max(0, min(len(xs) - 1, int(round(0.95 * (len(xs) - 1)))))
    return xs[k]

commit = subprocess.run(["git", "-C", root, "rev-parse", "--short=12", "HEAD"],
                        capture_output=True, text=True).stdout.strip() or "000000000000"
falhou = False
medicoes = {}
for nome, limiar, rpc in (("leitura", float(lim_leitura), "talk_me_list_waiting"),
                          ("claim", float(lim_claim), "talk_me_claim")):
    xs = dados[nome]
    if not xs:
        print(f"[FALHA] {nome}: nenhuma amostra")
        falhou = True
        continue
    p = p95(xs)
    ok = p <= limiar
    print(f"{'[PASS]' if ok else '[FALHA]'} {nome}: p95 {p:.2f} ms "
          f"(limiar {limiar:.0f} ms) mediana {statistics.median(xs):.2f} ms "
          f"min {min(xs):.2f} max {max(xs):.2f} amostras {len(xs)}")
    if not ok:
        falhou = True
    medicoes[nome] = {
        "dimensao": "P95",
        "rpc": rpc,
        "itens": int(itens),
        "amostra": len(xs),
        "p95Ms": round(p, 3),
        "medianaMs": round(statistics.median(xs), 3),
        "minMs": round(min(xs), 3),
        "maxMs": round(max(xs), 3),
        "limiar": f"p95 {nome} <= {limiar:.0f} ms",
        "condicoes": f"{imagem} descartavel, {int(itens)} contatos elegiveis, "
                     f"SET ROLE authenticated, tempo medido no banco (sem rede entre app e banco)",
        "commit": commit,
    }
if saida and len(medicoes) == 2:
    base = saida[:-5] if saida.endswith(".json") else saida
    os.makedirs(os.path.dirname(base) or ".", exist_ok=True)
    for nome, m in medicoes.items():
        with open(f"{base}-{nome}.json", "w", encoding="utf-8") as fh:
            json.dump(m, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
        print(f"saida gravada: {base}-{nome}.json")
sys.exit(1 if falhou else 0)
PY