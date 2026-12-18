#!/usr/bin/env bash
# IA-131 / IA-AUDIO-001 — prova o estado real da cadeia ia033 -> ia131: o JSON
# declara vision antes do audio_stt; text ja vem do tipo openai_compatible em
# declaredCapabilities, nao do array. Confere tambem chaves irmas, idempotencia,
# o comportamento sem capabilities e o rollback documentado da migration aplicada.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261006100606_ia131_audio_stt_openrouter.sql"
postgres_image="${IA131_AUDIO_STT_TEST_POSTGRES_IMAGE:-${POSTGRES_TEST_IMAGE:-postgres:17-alpine}}"
container_name="zapp-v2-ia131-audio-stt-test-$$"
tmp_dir="$repo_root/.tmp/ia131-audio-stt-test-$$"

cleanup() {
  rm -rf "$tmp_dir" >/dev/null 2>&1 || true
  if [[ "$container_name" =~ ^zapp-v2-ia131-audio-stt-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

psql_sql() {
  docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"
}

psql_file() {
  docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"
}

expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql")"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}

apply_migration() {
  psql_file "$migration" >/dev/null
}

rollback_sql() {
  python3 - "$migration" <<'PY'
from pathlib import Path
import sys
# A migration aplicada documenta o rollback em uma unica linha "-- Rollback:".
# Executar essa linha, sem inventar SQL alternativo no teste.
linhas = Path(sys.argv[1]).read_text(encoding='utf-8').splitlines()
linha = next((l for l in linhas if l.startswith('-- Rollback: ')), None)
if linha is None:
    raise SystemExit('Linha -- Rollback: nao encontrada')
sql = linha.removeprefix('-- Rollback: ').strip()
if not sql.lower().startswith('update public.ai_providers set ') or ' where id = ' not in sql.lower() or sql.count(';') != 1 or not sql.endswith(';'):
    raise SystemExit('Rollback nao e UPDATE unico e delimitado de ai_providers')
print(sql)
PY
}

apply_rollback() {
  rollback_sql > "$tmp_dir/rollback.sql"
  psql_file "$tmp_dir/rollback.sql" >/dev/null
}

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
[[ -f "$migration" ]] || fail "migration nao encontrada: $migration"
mkdir -p "$tmp_dir"

printf '== container: %s (imagem %s) ==\n' "$container_name" "$postgres_image"
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null

ready=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready=$((ready + 1))
    (( ready >= 2 )) && break
  else
    ready=0
  fi
  sleep 1
done
(( ready >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto de forma estavel'

psql_sql "
CREATE TABLE public.ai_providers (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  config jsonb DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT '2026-01-01 00:00:00+00'
);
INSERT INTO public.ai_providers (id, name, config) VALUES
  (
    'f99209ea-294d-4124-b480-b3ecf60c9049',
    'OpenRouter',
    jsonb_build_object(
      'headers', jsonb_build_object('x', 'y'),
      'capabilities', jsonb_build_object('modalities', jsonb_build_array('vision'), 'other', 'keep'),
      'routing', 'keep'
    )
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    'Outro',
    jsonb_build_object('capabilities', jsonb_build_object('modalities', jsonb_build_array('vision')))
  );
" >/dev/null

apply_migration
expect_value 'modalidade existente vision preservada' 't' "SELECT config->'capabilities'->'modalities' ? 'vision' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'audio_stt acrescentado' 't' "SELECT config->'capabilities'->'modalities' ? 'audio_stt' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'conjunto declarado e vision mais audio_stt' 't' "SELECT (config #> '{capabilities,modalities}') = '[\"vision\",\"audio_stt\"]'::jsonb FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'chave irmã dentro de capabilities preservada' 'keep' "SELECT config #>> '{capabilities,other}' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'chave top-level preservada' 'keep' "SELECT config ->> 'routing' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'outro provedor intocado' '["vision"]' "SELECT config #> '{capabilities,modalities}' FROM public.ai_providers WHERE id = '11111111-1111-1111-1111-111111111111';"

apply_migration
expect_value 'migration idempotente: audio_stt aparece uma vez' '1' "SELECT count(*) FROM public.ai_providers p, jsonb_array_elements_text(p.config #> '{capabilities,modalities}') AS m(value) WHERE p.id = 'f99209ea-294d-4124-b480-b3ecf60c9049' AND m.value = 'audio_stt';"

apply_rollback
expect_value 'rollback remove audio_stt' 'f' "SELECT config->'capabilities'->'modalities' ? 'audio_stt' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'rollback restaura somente vision declarada' 't' "SELECT (config #> '{capabilities,modalities}') = '[\"vision\"]'::jsonb FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'rollback preserva chave irmã' 'keep' "SELECT config #>> '{capabilities,other}' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"

psql_sql "UPDATE public.ai_providers SET config = jsonb_build_object('headers', jsonb_build_object('x', 'y'), 'routing', 'keep') WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';" >/dev/null
apply_migration
expect_value 'sem capabilities, audio_stt nao e declarado' 'f' "SELECT coalesce(config->'capabilities'->'modalities' ? 'audio_stt', false) FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'jsonb_set nao cria o pai capabilities ausente' 'f' "SELECT config ? 'capabilities' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"
expect_value 'migration com capabilities ausente preserva chave top-level' 'keep' "SELECT config ->> 'routing' FROM public.ai_providers WHERE id = 'f99209ea-294d-4124-b480-b3ecf60c9049';"

printf '[PASS] ia131-audio-stt-openrouter: cadeia real, chaves irmas, idempotencia e rollback validados\n'
