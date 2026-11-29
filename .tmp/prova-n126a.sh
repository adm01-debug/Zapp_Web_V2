#!/usr/bin/env bash
# Prova N-126a [refazer 1] — Postgres descartável local (container zapp-v2-n126a-prova).
# Cenário A: cadeia SEM a anterior -> ANTES; aplica a migration nova -> DEPOIS (+8);
#   reaplica (idempotente); inserts válida/inválida; CHECK.
# Cenário B: cadeia COM a anterior (estado real) -> aplica a nova -> rollback -> volta igual.
set -uo pipefail

export PGPASSWORD=postgres
PHOST="localhost"; PPORT="55433"; PUSER="postgres"
NEW="supabase/migrations/20261016104218_talkx_templates_channel_media_archive.sql"
OLD="supabase/migrations/20261011000020_talkx_templates_channel_media_archive.sql"

psql_db() { local db="$1"; shift; psql -h "$PHOST" -p "$PPORT" -U "$PUSER" -d "$db" -X -q "$@" ; }
psql_stop() { local db="$1"; shift; psql -h "$PHOST" -p "$PPORT" -U "$PUSER" -d "$db" -X -q -v ON_ERROR_STOP=1 "$@" ; }

# Base supabase (schemas auth/storage/realtime/vault + roles). Sem TEMPLATE (pg_cron e
# pg_net seguram conexoes na db postgres e CREATE DATABASE ... TEMPLATE exige zero
# sessoes): faz dump schema-only da base da imagem e restaura em cada db de prova.
docker exec zapp-v2-n126a-prova pg_dump -U postgres -d postgres --schema-only -f /tmp/prova-base-supabase.sql || exit 1
docker cp zapp-v2-n126a-prova:/tmp/prova-base-supabase.sql .tmp/prova-base-supabase.sql || exit 1
echo "base-dump-ok"

cols()  { psql_db "$1" -At -c "select column_name from information_schema.columns where table_schema='public' and table_name='talkx_templates' order by ordinal_position;"; }
checks(){ psql_db "$1" -At -c "select constraint_name from information_schema.table_constraints where table_schema='public' and table_name='talkx_templates' and constraint_type='CHECK' order by 1;"; }

# Escopo da prova: a LINHAGEM da tabela (todos os arquivos reais que tocam
# public.talkx_templates), em ordem real de versao. A cadeia completa de 853 arquivos
# nao aplica fora do stack supabase (objetos gerenciados pelo storage-api, ex.
# storage.buckets/storage.objects, nao existem na imagem postgres pura nem em nenhum
# arquivo do repo; nenhum .test.sh do repo aplica a cadeia completa em docker).
# Pre-requisitos: profiles + update_updated_at_column() vêm da migration real
# 20251215024517; auth.uid()/auth.role() e roles vêm da base da imagem;
# is_admin_or_supervisor é stub mínimo (nunca executado: superuser bypassa RLS;
# só precisa existir para o CREATE POLICY validar).
LINEAGE_FILES="20260908120000_talkx_segments_templates_events.sql 20260909130000_talkx_template_versions_custom_variables.sql 20260909150000_talkx_template_variants_ab.sql 20260909210000_canonicalize_talkx_template_history.sql 20260916130000_talkx_e86_rpcs_indexes_trigger.sql 20260916220000_fix_talkx_benchmarks_anon_grant_and_e90_execute.sql 20260927500001_talkx_e27_realtime_campaign_events.sql 20260927570000_talkx_e27_realtime_campaign_events.sql 20260930142000_scope_public_policies_to_authenticated.sql 20261001381230_talkx_current_version_backfill_fix.sql 20261011000017_talkx_template_snapshot_second_update.sql 20261011000020_talkx_templates_channel_media_archive.sql"

apply_chain() { # $1=db $2=trecho a excluir do nome do arquivo (ou sentinela que nao exclui nada)
  local db="$1" excl="$2" f n=0
  psql_stop "$db" -f "supabase/migrations/20251215024517_1c312256-b6e4-4d34-8dc5-3b03301e369e.sql" >/dev/null \
    || { echo "FALHA-prereq db=$db"; return 1; }
  psql_stop "$db" -c "create or replace function public.is_admin_or_supervisor(_user_id uuid) returns boolean language sql stable as \$\$ select false \$\$;" >/dev/null \
    || { echo "FALHA-stub db=$db"; return 1; }
  for f in $LINEAGE_FILES; do
    case "$f" in
      *"$NEW"|*"$excl") continue;;
    esac
    psql_stop "$db" -f "supabase/migrations/$f" >/dev/null || { echo "FALHA-apply db=$db file=$f"; return 1; }
    n=$((n+1))
  done
  echo "apply-ok db=$db arquivos=$n"
}

fresh() { psql_db postgres -c "drop database if exists $1;" >/dev/null; psql_db postgres -c "create database $1;" >/dev/null; psql_db "$1" -f .tmp/prova-base-supabase.sql >/dev/null || { echo "FALHA-base-restore db=$1"; return 1; }; }

echo "================ CENÁRIO A (sem a anterior) ================"
fresh prova_a || exit 1
apply_chain prova_a "20261011000020" || exit 1
cols prova_a > .tmp/prova-a-antes.cols; checks prova_a > .tmp/prova-a-antes.checks
echo "ANTES: $(wc -l < .tmp/prova-a-antes.cols) colunas"
cat .tmp/prova-a-antes.cols

psql_stop prova_a -f "$NEW" || { echo "FALHA: migration nova nao aplicou (A)"; exit 1; }
echo "aplica-1-ok"
cols prova_a > .tmp/prova-a-depois.cols; checks prova_a > .tmp/prova-a-depois.checks
echo "DEPOIS: $(wc -l < .tmp/prova-a-depois.cols) colunas"
echo "--- diff ANTES->DEPOIS (so adicao) ---"
comm -13 .tmp/prova-a-antes.cols .tmp/prova-a-depois.cols
echo "--- CHECKs novas ---"
comm -13 .tmp/prova-a-antes.checks .tmp/prova-a-depois.checks

psql_stop prova_a -f "$NEW" || { echo "FALHA: reaplicar quebrou (nao idempotente)"; exit 1; }
echo "reaplicar-ok (idempotente)"

psql_stop prova_a -c "insert into public.talkx_templates (name, category, content) values ('min', 'geral', 'oi');" \
  && echo "insert-minimo-ok"
psql_stop prova_a -c "insert into public.talkx_templates (name, category, content, channel, channel_icon, media_kind, media_file_path, thumbnail_path, duration_seconds, cta_buttons, archived_at) values ('full', 'promo', 'corpo', 'whatsapp', '📣', 'image', 'midia/a.jpg', 'midia/a-thumb.jpg', 12, '[{\"type\":\"url\",\"text\":\"Ver\"}]', null) returning id;" \
  && echo "insert-completo-ok"
if psql_db prova_a -c "insert into public.talkx_templates (name, category, content, channel, media_kind) values ('bad', 'geral', 'x', 'telegram', 'holograma');" 2>&1 | tee .tmp/prova-a-check-err.txt | grep -q "talkx_templates_channel_media_check"; then
  echo "insert-invalido-rejeitado-ok"
  grep -o "talkx_templates_channel_media_check" .tmp/prova-a-check-err.txt | head -n 1
else
  echo "FALHA: insert invalido nao foi rejeitado pelo CHECK"; exit 1
fi

echo "================ CENÁRIO B (cadeia real + rollback) ================"
fresh prova_b || exit 1
apply_chain prova_b "NUNCA-EXCLUI" || exit 1
cols prova_b > .tmp/prova-b-antes.cols; checks prova_b > .tmp/prova-b-antes.checks
echo "ANTES-B: $(wc -l < .tmp/prova-b-antes.cols) colunas"
psql_stop prova_b -f "$NEW" || { echo "FALHA: migration nova nao aplicou (B)"; exit 1; }
echo "aplica-B-ok"
echo "--- rollback (bloco extraido do arquivo) ---"
grep '^--   ' "$NEW" | sed 's/^--   //' > .tmp/prova-rollback.sql
cat .tmp/prova-rollback.sql
psql_stop prova_b -f .tmp/prova-rollback.sql || { echo "FALHA: rollback nao executou"; exit 1; }
echo "rollback-executou-ok"
cols prova_b > .tmp/prova-b-final.cols; checks prova_b > .tmp/prova-b-final.checks
if diff -q .tmp/prova-b-antes.cols .tmp/prova-b-final.cols >/dev/null && diff -q .tmp/prova-b-antes.checks .tmp/prova-b-final.checks >/dev/null; then
  echo "rollback-restaurou-ok (colunas e CHECKs iguais ao ANTES)"
else
  echo "FALHA: rollback nao restaurou"; diff .tmp/prova-b-antes.cols .tmp/prova-b-final.cols; diff .tmp/prova-b-antes.checks .tmp/prova-b-final.checks; exit 1
fi
echo "PROVA-FIM-OK"
