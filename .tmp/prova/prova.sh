#!/usr/bin/env bash
# Prova N-102 / t_73992f00 ([refazer 1] do t_7fa3929d) sobre a CADEIA REAL.
# Base = objeto versionado a83eeb02af:supabase/migrations/20261009203548_talkx_campaigns_send_weekdays_dnd.sql
#   (extraído via `git show`, sem cópia manual).
# Fix = supabase/migrations/20261013235900_talkx_n102_window_fixes.sql (o diff deste cartão).
# Fixture (.tmp/prova/fixture.sql) = SÓ andaime pré-N-102 (tabelas/papéis/stubs que a base
#   pressupõe); nenhuma instrução N-102 vem da fixture.
# Blocos: (a) VERMELHO defeito 2 — base versionada sobrescreve dnd_hours alheio;
#         (b) VERMELHO defeito 1 — base sem rollback executável + mutação de delimitador;
#         (c) VERDE up — nossa migration preserva o alheio;
#         (d) VERDE down — nosso rollback executa, na ordem, e restaura tudo sem tocar no alheio;
#         (e) idempotência.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MIG="$ROOT/supabase/migrations/20261013235900_talkx_n102_window_fixes.sql"
TMP="$ROOT/.tmp/prova"
BASE_SHA="a83eeb02af"
BASE_PATH="supabase/migrations/20261009203548_talkx_campaigns_send_weekdays_dnd.sql"
BASE_UP="$TMP/base_up_versionada.sql"
CNAME="zapp-v2-n102rollback-$$"
FOREIGN_VAL='{"start":"21:00","end":"07:00","sundays":false,"holidays":["2026-12-25"]}'
FOREIGN_DESC='janela definida por outro dono (nao mexer)'

cleanup() { docker rm -f "$CNAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

echo "=== (0) base versionada via git show (sem copia manual) ==="
git -C "$ROOT" show "$BASE_SHA:$BASE_PATH" > "$BASE_UP"
echo "base: $BASE_SHA:$BASE_PATH ($(wc -l < "$BASE_UP") linhas)"
NEXEC="$(grep -c '^--   ' "$BASE_UP" || true)"
echo "linhas '--   ' executaveis na base: $NEXEC"
[[ "$NEXEC" = '0' ]] || fail "(b) premissa quebrada: a base passou a ter bloco executavel"
echo "[PASS] base versionada materializada do objeto git; nenhum rollback executavel nela"

docker run -d --name "$CNAME" -e POSTGRES_PASSWORD=postgres -p 127.0.0.1::5432 postgres:17-alpine >/dev/null
PORT="$(docker port "$CNAME" 5432/tcp | head -1 | sed 's/.*://')"
[[ -n "$PORT" ]] || fail 'container sem porta publicada'
q() { PGPASSWORD=postgres psql -X -q -At -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "$PORT" -U postgres -d postgres "$@"; }
for _ in $(seq 1 60); do q -c 'select 1' >/dev/null 2>&1 && break; sleep 1; done
q -c 'select 1' >/dev/null || fail 'PostgreSQL descartavel nao subiu'

q -f "$TMP/fixture.sql" >/dev/null
q -c "insert into public.talkx_settings (key,value,description) values ('dnd_hours','$FOREIGN_VAL'::jsonb,'$FOREIGN_DESC')" >/dev/null
echo "estado inicial (alheio): $(q -c "select value::text from public.talkx_settings where key='dnd_hours'")"

echo
echo '=== (a) VERMELHO defeito (2): aplica a BASE VERSIONADA sobre o valor alheio ==='
q -f "$BASE_UP" >/dev/null
ST_A="$(q -c "select case when value = '$FOREIGN_VAL'::jsonb then 'INTACTO' else 'SOBRESCRITO' end from public.talkx_settings where key='dnd_hours'")"
echo "valor depois da base: $(q -c "select value::text from public.talkx_settings where key='dnd_hours'") -> $ST_A"
[[ "$ST_A" = 'SOBRESCRITO' ]] || fail '(a) a base versionada nao sobrescreveu — defeito (2) nao reproduzido'
echo '[PASS] defeito (2) reproduzido com o arquivo versionado: base mata o valor alheio'

echo
echo '=== (b) VERMELHO defeito (1): mutacao de delimitador no nosso bloco falha; o bloco integro passa ==='
python3 - "$MIG" "$TMP/rollback.sql" "$TMP/rollback_mutante.sql" <<'PY'
import sys, pathlib
src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
linhas = [l[5:] for l in src.split('\n') if l.startswith('--   ')]
assert len(linhas) == 6, f'esperava 6 statements de rollback, achei {len(linhas)}'
pathlib.Path(sys.argv[2]).write_text('\n'.join(linhas) + '\n', encoding='utf-8')
mut = '\n'.join(l.replace('as $function$', 'as $$', 1) for l in linhas) + '\n'
assert mut.count('as $$') == 2, 'mutacao deveria trocar a abertura das 2 RPCs'
pathlib.Path(sys.argv[3]).write_text(mut, encoding='utf-8')
print('rollback extraido: %d statements; mutante com as $$ na abertura x2' % len(linhas))
PY
set +e
MUT_OUT="$(q -f "$TMP/rollback_mutante.sql" 2>&1)"; MUT_STATUS=$?
set -e
echo "exit do mutante (as \$\$ / \$function\$): $MUT_STATUS"
echo "$MUT_OUT" | grep -m1 -i 'syntax\|ERROR' || true
(( MUT_STATUS != 0 )) || fail '(b) o mutante com delimitador trocado executou — delimitador nao provado'
echo '[PASS] delimitador trocado nao executa; o bloco com $function$ nas duas pontas e o que roda (bloco d)'

echo
echo '=== (c) VERDE up: rearma o alheio, aplica NOSSA migration (arquivo real do diff) ==='
q -c "insert into public.talkx_settings (key,value,description) values ('dnd_hours','$FOREIGN_VAL'::jsonb,'$FOREIGN_DESC') on conflict (key) do update set value=excluded.value, description=excluded.description" >/dev/null
q -f "$MIG" >/dev/null
ST_C="$(q -c "select case when value = '$FOREIGN_VAL'::jsonb and description='$FOREIGN_DESC' then 'INTACTO' else 'SOBRESCRITO' end from public.talkx_settings where key='dnd_hours'")"
[[ "$ST_C" = 'INTACTO' ]] || fail '(c) nossa migration sobrescreveu o alheio'
echo "[PASS] up preservou o valor de outro dono: $ST_C"

echo
echo '=== (d) VERDE down: estado pos-serie + rollback do proprio arquivo, na ordem ==='
python3 - "$BASE_UP" "$TMP/window_open.sql" <<'PY'
import sys, pathlib
t = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
i = t.index('CREATE OR REPLACE FUNCTION public.talkx_campaign_window_open')
j = t.index('\n$function$;', i) + len('\n$function$;')
pathlib.Path(sys.argv[2]).write_text(t[i:j] + '\n', encoding='utf-8')
print('window_open da base extraida')
PY
q -f "$TMP/window_open.sql" >/dev/null
FNO_PRE="$(q -c "select count(*) from pg_proc where proname='talkx_campaign_window_open'")"
[[ "$FNO_PRE" = '1' ]] || fail '(d) premissa quebrada: window_open pos-serie ausente'
echo "premissa pos-serie: window_open=1 (sera dropada de verdade, sem NOTICE)"
MD_DRAFT_BEFORE="$(q -c "select md5(pg_get_functiondef('public.save_talkx_campaign_draft(uuid,bigint,uuid,jsonb)'::regprocedure))")"
MD_LIMITS_BEFORE="$(q -c "select md5(pg_get_functiondef('public.update_talkx_campaign_limits(uuid,bigint,jsonb)'::regprocedure))")"
HAS_WD_DRAFT_BEFORE="$(q -c "select case when pg_get_functiondef('public.save_talkx_campaign_draft(uuid,bigint,uuid,jsonb)'::regprocedure) like '%send_weekdays%' then 'SIM' else 'NAO' end")"
HAS_WD_LIMITS_BEFORE="$(q -c "select case when pg_get_functiondef('public.update_talkx_campaign_limits(uuid,bigint,jsonb)'::regprocedure) like '%send_weekdays%' then 'SIM' else 'NAO' end")"
echo "premissa pos-serie: draft tem send_weekdays=$HAS_WD_DRAFT_BEFORE, limits tem send_weekdays=$HAS_WD_LIMITS_BEFORE"
[[ "$HAS_WD_DRAFT_BEFORE" = 'SIM' && "$HAS_WD_LIMITS_BEFORE" = 'SIM' ]] || fail '(d) premissa quebrada: RPCs pos-serie sem send_weekdays'
NO_DROP="$(grep -n '^drop function' "$TMP/rollback.sql" | cut -d: -f1)"
NO_DRAFT="$(grep -n 'save_talkx_campaign_draft' "$TMP/rollback.sql" | cut -d: -f1)"
echo "ordem no bloco: drop window_open na linha $NO_DROP; restaura draft na linha $NO_DRAFT"
(( NO_DROP < NO_DRAFT )) || fail '(d) ordem errada: drop de window_open deveria vir antes das RPCs'
set +e
RB_OUT="$(q -f "$TMP/rollback.sql" 2>&1)"; RB_STATUS=$?
set -e
echo "exit do psql ao executar o rollback: $RB_STATUS"
(( RB_STATUS == 0 )) || fail "(d) o bloco de rollback NAO executou (status $RB_STATUS)"
[[ -z "$RB_OUT" ]] || fail "(d) rollback emitiu saida inesperada: $RB_OUT"
ST_D="$(q -c "select case when value = '$FOREIGN_VAL'::jsonb and description='$FOREIGN_DESC' then 'INTACTO' else 'SOBRESCRITO' end from public.talkx_settings where key='dnd_hours'")"
COL="$(q -c "select count(*) from information_schema.columns where table_schema='public' and table_name='talkx_campaigns' and column_name in ('send_weekdays','respect_dnd')")"
FNO="$(q -c "select count(*) from pg_proc where proname='talkx_campaign_window_open'")"
FRPC="$(q -c "select count(*) from pg_proc where proname in ('save_talkx_campaign_draft','update_talkx_campaign_limits')")"
MD_DRAFT_AFTER="$(q -c "select md5(pg_get_functiondef('public.save_talkx_campaign_draft(uuid,bigint,uuid,jsonb)'::regprocedure))")"
MD_LIMITS_AFTER="$(q -c "select md5(pg_get_functiondef('public.update_talkx_campaign_limits(uuid,bigint,jsonb)'::regprocedure))")"
HAS_WD_DRAFT_AFTER="$(q -c "select case when pg_get_functiondef('public.save_talkx_campaign_draft(uuid,bigint,uuid,jsonb)'::regprocedure) like '%send_weekdays%' then 'SIM' else 'NAO' end")"
HAS_WD_LIMITS_AFTER="$(q -c "select case when pg_get_functiondef('public.update_talkx_campaign_limits(uuid,bigint,jsonb)'::regprocedure) like '%send_weekdays%' then 'SIM' else 'NAO' end")"
ACL_D="$(q -c "select has_function_privilege('authenticated','public.save_talkx_campaign_draft(uuid,bigint,uuid,jsonb)','EXECUTE') and not has_function_privilege('anon','public.save_talkx_campaign_draft(uuid,bigint,uuid,jsonb)','EXECUTE')")"
ACL_L="$(q -c "select has_function_privilege('authenticated','public.update_talkx_campaign_limits(uuid,bigint,jsonb)','EXECUTE') and not has_function_privilege('anon','public.update_talkx_campaign_limits(uuid,bigint,jsonb)','EXECUTE')")"
echo "down: alheio=$ST_D colunas=$COL window_open=$FNO rpcs=$FRPC draft_trocou=$([ "$MD_DRAFT_BEFORE" != "$MD_DRAFT_AFTER" ] && echo SIM || echo NAO) limits_trocou=$([ "$MD_LIMITS_BEFORE" != "$MD_LIMITS_AFTER" ] && echo SIM || echo NAO) wd_draft_depois=$HAS_WD_DRAFT_AFTER wd_limits_depois=$HAS_WD_LIMITS_AFTER acl_draft=$ACL_D acl_limits=$ACL_L"
[[ "$ST_D" = 'INTACTO' ]] || fail '(d) o down tocou no dnd_hours alheio'
[[ "$COL" = '0' ]] || fail "(d) colunas da serie nao voltaram ($COL)"
[[ "$FNO" = '0' ]] || fail '(d) window_open nao foi dropada'
[[ "$FRPC" = '2' ]] || fail "(d) RPCs anteriores nao voltaram ($FRPC)"
[[ "$MD_DRAFT_BEFORE" != "$MD_DRAFT_AFTER" && "$MD_LIMITS_BEFORE" != "$MD_LIMITS_AFTER" ]] || fail '(d) corpos das RPCs nao trocaram'
[[ "$HAS_WD_DRAFT_AFTER" = 'NAO' && "$HAS_WD_LIMITS_AFTER" = 'NAO' ]] || fail '(d) corpos restaurados ainda citam send_weekdays'
[[ "$ACL_D" = 't' && "$ACL_L" = 't' ]] || fail '(d) ACLs das RPCs restauradas divergiram (authenticated sim / anon nao)'
echo '[PASS] down: alheio INTACTO; colunas=0; window_open=0; 2 RPCs antigas de volta (md5 trocou, sem send_weekdays); ACLs iguais as pre-N-102'

echo
echo '=== (e) idempotencia: reaplica a migration ==='
q -f "$MIG" >/dev/null
ST_E="$(q -c "select case when value = '$FOREIGN_VAL'::jsonb then 'INTACTO' else 'SOBRESCRITO' end from public.talkx_settings where key='dnd_hours'")"
[[ "$ST_E" = 'INTACTO' ]] || fail '(e) reaplicar sobrescreveu o alheio'
echo "[PASS] reaplicacao preservou o valor alheio: $ST_E"

echo
echo 'TODOS OS BLOCOS PASSARAM: (a) defeito 2 na base versionada, (b) defeito 1 + mutante, (c) up preserva, (d) down restaura na ordem, (e) idempotente'
