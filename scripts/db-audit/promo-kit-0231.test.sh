#!/usr/bin/env bash
# Kit promo-tarefas 0.23.1 no banco do Zapp (20261227210000), em PostgreSQL descartavel.
#
# Parte do estado de producao: motor de tarefas e malha de eventos na versao anterior
# (as migrations reais) e o espelho `external_collaborators` no formato antigo (por
# projeto, sem dp_colaborador_id/source/synced_at). Aplica a migration DUAS vezes e
# prova o que mudou para o Zapp: troca de cargo e ferias chegam ao espelho de tarefas,
# colaborador chega ao espelho do chat, venda do Champions continua no Talk X, tipo sem
# tratador e falha ficam visiveis e voltam, e nada fica aberto ao app.

set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mig="$repo_root/supabase/migrations"
postgres_image="${PROMO_KIT_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-promo-kit-test-$$"

cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-promo-kit-test-[0-9]+$ ]]; then
    docker rm -f -v "$container_name" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_in() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
sql() { psql_in -c "$1" | tail -n1; }
expect() { [[ "$3" == "$2" ]] || fail "$1: esperado '$2', obtido '$3'"; printf '[PASS] %s\n' "$1"; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'

docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=postgres "$postgres_image" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec "$container_name" pg_isready -q -h 127.0.0.1 -U postgres; then ready=1; break; fi
  sleep 1
done
(( ready == 1 )) || fail 'PostgreSQL nao ficou pronto'

# --- Pre-estado: papeis, auth e o que as migrations anteriores do Zapp deixaram. ---
psql_in <<'SQL' >/dev/null
SET client_min_messages = warning;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE PUBLICATION supabase_realtime;
-- Como na Supabase: funcao e tabela novas em public nascem abertas; quem fecha e a migration.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
-- Formato de producao (o espelho nasceu por projeto; CREATE TABLE IF NOT EXISTS pulou o novo).
CREATE TABLE public.external_collaborators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project text NOT NULL, email text NOT NULL,
  full_name text, phone_e164 text, wa_jid text, instance_id text,
  active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- As regras como estao em producao (27/12): sem elas o ensaio nao via o evento ser recusado.
  CONSTRAINT external_collaborators_phone_e164_check CHECK (phone_e164 IS NULL OR phone_e164 ~ '^[0-9]{12,15}$'),
  CONSTRAINT external_collaborators_project_check CHECK (project = ANY (ARRAY['promo_gifts','promo_champions','promo_zapp','promo_supply'])),
  CONSTRAINT external_collaborators_project_email_key UNIQUE (project, email));
INSERT INTO public.external_collaborators (project, email, full_name)
VALUES ('promo_gifts', 'ana@exemplo.test', 'Ana'), ('promo_champions', 'ana@exemplo.test', 'Ana');
-- Porta da venda do Talk X: aqui basta registrar que foi chamada (e poder falhar).
CREATE TABLE public.vendas_teste (pedido text PRIMARY KEY, valor numeric, vezes int NOT NULL DEFAULT 1);
CREATE FUNCTION public.talkx_registrar_venda_pedido(text, text, text, timestamptz, numeric, text, jsonb)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF $1 = 'FALHA' THEN RAISE EXCEPTION 'venda_recusada'; END IF;
  INSERT INTO public.vendas_teste (pedido, valor) VALUES ($1, $5)
  ON CONFLICT (pedido) DO UPDATE SET vezes = vendas_teste.vezes + 1;
END $$;
SQL

psql_in -c 'SET client_min_messages = warning' -f - < "$mig/20261219150000_promo_tarefas_agendado.sql" >/dev/null
psql_in -c 'SET client_min_messages = warning' -f - < "$mig/20261219160000_promo_eventos.sql" >/dev/null
psql_in -c 'SET client_min_messages = warning' -f - < "$mig/20261219160300_eventos_inbox_colaborador.sql" >/dev/null
psql_in -c 'SET client_min_messages = warning' -f - < "$mig/20261219226000_promo_tarefas_rpcs_de_tela.sql" >/dev/null
# Da migration da venda, so a parte da inbox (o resto depende do esquema do Talk X).
sed -n '/^create or replace function public.eventos_aplicar_efeito_pedido_formalizado/,$p' \
  "$mig/20261221120000_integ_pedido_formalizado_atribui_conversao_talkx.sql" \
  | psql_in -c 'SET client_min_messages = warning' -f - >/dev/null

# Pessoas que o espelho ja tinha (em producao sao 15: so com o id da pessoa, sem conta).
JA='44444444-4444-4444-8444-444444444444'; INATIVA='55555555-5555-4555-8555-555555555555'
psql_in >/dev/null <<SQL
INSERT INTO public.acesso_usuario (colaborador_id, email, ativo, departamento_id, cargo_id, situacao)
VALUES ('$JA', 'caio@exemplo.test', true, 'dep-1', 'cargo-a', 'ativo'),
       ('$INATIVA', 'duda@exemplo.test', false, 'dep-1', NULL, 'afastado');
SQL

# Tela do de-para (27/12): o administrador escreve em tarefa_times_dp.
psql_in >/dev/null <<'SQL'
CREATE FUNCTION public.is_admin_or_supervisor(_u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT _u = '99999999-9999-4999-8999-999999999999'::uuid $$;
SQL
psql_in -c 'SET client_min_messages = warning' -f - < "$mig/20261227050000_tarefa_times_dp_escrita_admin.sql" >/dev/null

# Producao ja tem as funcoes antigas do kit fechadas para quem nao entrou.
psql_in -c 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon, PUBLIC' >/dev/null

receber() { # tipo, dados, [ids], [evento_id]
  sql "SET ROLE service_role; SELECT public.eventos_receber(coalesce(nullif('${4:-}','')::uuid, gen_random_uuid()), '$1', 'teste', now(), '${3:-{\}}'::jsonb, '$2'::jsonb)"
}
PESSOA='11111111-1111-4111-8111-111111111111'

# --- Antes: o defeito existe (senao o teste nao prova nada). ---
receber colaborador.criado "{\"colaborador_id\":\"$PESSOA\",\"nome\":\"Bia\",\"email_corporativo\":\"bia@exemplo.test\"}" "{\"dp_colaborador_id\":\"$PESSOA\"}" >/dev/null 2>&1 || true
expect 'antes: colaborador do DP nao chega ao espelho' '2' "$(sql 'SELECT count(*) FROM public.external_collaborators')"

# --- Migration, duas vezes, cada uma em UMA transacao (como o apply). ---
for vez in 1 2; do
  psql_in -1 -c 'SET client_min_messages = warning' -f - < "$mig/20261227210000_promo_kit_0231.sql" >/dev/null \
    || fail "migration falhou na ${vez}a vez"
  printf '[PASS] migration aplicada (%sa vez)\n' "$vez"
done

expect 'linhas antigas do espelho intactas' '2' "$(sql "SELECT count(*) FROM public.external_collaborators WHERE dp_colaborador_id IS NULL AND project <> 'departamento_pessoal'")"
expect 'inbox com um gatilho so' 'trg_evento_inbox_processar' "$(sql "SELECT string_agg(tgname, ',') FROM pg_trigger WHERE tgrelid = 'public.evento_inbox'::regclass AND NOT tgisinternal")"
expect 'nenhuma regra ligada pela semente' '0' "$(sql 'SELECT count(*) FROM public.regras_tarefa')"

# --- O evento que ficou para tras volta. ---
sql "SET ROLE service_role; SELECT public.eventos_reprocessar_entrada(evento_id) FROM public.evento_inbox" >/dev/null
expect 'colaborador antigo reprocessado chega ao espelho do chat' 'bia@exemplo.test|true' \
  "$(sql "SELECT email || '|' || active FROM public.external_collaborators WHERE dp_colaborador_id = '$PESSOA'")"
expect 'e ao espelho de tarefas' 'bia@exemplo.test' "$(sql "SELECT email FROM public.acesso_usuario WHERE dp_colaborador_id = '$PESSOA'")"

# --- E594: troca de cargo no DP muda o cargo no Zapp. ---
receber colaborador.atualizado "{\"colaborador_id\":\"$PESSOA\",\"nome\":\"Bia\",\"email_corporativo\":\"bia@exemplo.test\",\"cargo_id\":\"cargo-antigo\"}" "{\"dp_colaborador_id\":\"$PESSOA\"}" >/dev/null
expect 'cargo inicial' 'cargo-antigo' "$(sql "SELECT cargo_id FROM public.acesso_usuario WHERE dp_colaborador_id = '$PESSOA'")"
EV='22222222-2222-4222-8222-222222222222'
receber colaborador.cargo.alterado "{\"colaborador_id\":\"$PESSOA\",\"cargo_id\":\"cargo-novo\",\"cargo_id_anterior\":\"cargo-antigo\"}" "{\"dp_colaborador_id\":\"$PESSOA\"}" "$EV" >/dev/null
expect 'troca de cargo muda o espelho' 'cargo-novo' "$(sql "SELECT cargo_id FROM public.acesso_usuario WHERE dp_colaborador_id = '$PESSOA'")"
expect 'e o evento fica processado' 't' "$(sql "SELECT processado_em IS NOT NULL FROM public.evento_inbox WHERE evento_id = '$EV'")"
expect 'mesmo evento de novo nao entra' 'f' "$(receber colaborador.cargo.alterado "{\"colaborador_id\":\"$PESSOA\",\"cargo_id\":\"outro\"}" '{}' "$EV")"
expect 'e-mail preservado na troca de cargo' 'bia@exemplo.test' "$(sql "SELECT email FROM public.acesso_usuario WHERE dp_colaborador_id = '$PESSOA'")"

# --- Quem ja estava no espelho nao perde nada com um evento que traz so o cargo. ---
expect 'linhas antigas do espelho de tarefas intactas' 'caio@exemplo.test,duda@exemplo.test|true,false' \
  "$(sql "SELECT string_agg(email, ',' ORDER BY email) || '|' || string_agg(ativo::text, ',' ORDER BY email) FROM public.acesso_usuario WHERE colaborador_id IN ('$JA', '$INATIVA')")"
receber colaborador.cargo.alterado "{\"colaborador_id\":\"$JA\",\"cargo_id\":\"cargo-b\",\"cargo_id_anterior\":\"cargo-a\"}" "{\"dp_colaborador_id\":\"$JA\"}" >/dev/null
receber colaborador.cargo.alterado "{\"colaborador_id\":\"$INATIVA\",\"cargo_id\":\"cargo-c\"}" "{\"dp_colaborador_id\":\"$INATIVA\"}" >/dev/null
expect 'so o cargo muda; e-mail e situacao ficam' 'caio@exemplo.test|t|ativo|cargo-b' \
  "$(sql "SELECT concat_ws('|', email, ativo, situacao, cargo_id) FROM public.acesso_usuario WHERE colaborador_id = '$JA'")"
expect 'pessoa inativa nao e reativada' 'duda@exemplo.test|f|afastado|cargo-c' \
  "$(sql "SELECT concat_ws('|', email, ativo, situacao, cargo_id) FROM public.acesso_usuario WHERE colaborador_id = '$INATIVA'")"

# --- Chefe que ainda nao esta no espelho nao pode fazer o evento se perder. ---
EC='66666666-6666-4666-8666-666666666666'
receber colaborador.atualizado "{\"colaborador_id\":\"$JA\",\"nome\":\"Caio\",\"email_corporativo\":\"caio@exemplo.test\",\"cargo_id\":\"cargo-d\",\"chefe_id\":\"77777777-7777-4777-8777-777777777777\"}" "{\"dp_colaborador_id\":\"$JA\"}" "$EC" >/dev/null
expect 'chefe fora do espelho nao trava o evento' 't|cargo-d|77777777-7777-4777-8777-777777777777' \
  "$(sql "SELECT concat_ws('|', (SELECT processado_em IS NOT NULL FROM public.evento_inbox WHERE evento_id = '$EC'), cargo_id, chefe_id) FROM public.acesso_usuario WHERE colaborador_id = '$JA'")"

# --- Desligamento tira a pessoa dos dois espelhos, sem apagar. ---
receber colaborador.desligado "{\"colaborador_id\":\"$PESSOA\",\"nome\":\"Bia\",\"email_corporativo\":\"bia@exemplo.test\"}" "{\"dp_colaborador_id\":\"$PESSOA\"}" >/dev/null
expect 'desligado fica inativo nos dois' 'false|false' \
  "$(sql "SELECT (SELECT active FROM public.external_collaborators WHERE dp_colaborador_id = '$PESSOA') || '|' || (SELECT ativo FROM public.acesso_usuario WHERE dp_colaborador_id = '$PESSOA')")"

# --- Ficha de desligado editada depois, e aviso atrasado, nao reativam. ---
ficha() { # tipo, id, email, ativo, atualizado_em
  receber "$1" "{\"colaborador_id\":\"$2\",\"nome\":\"X\",\"email_corporativo\":\"$3\",\"ativo\":$4,\"atualizado_em\":\"$5\"}" "{\"dp_colaborador_id\":\"$2\"}" "${6:-}" >/dev/null
}
situacao() { sql "SELECT concat_ws('|', (SELECT active FROM public.external_collaborators WHERE dp_colaborador_id = '$1'), (SELECT ativo FROM public.acesso_usuario WHERE dp_colaborador_id = '$1'))"; }
ficha colaborador.atualizado "$PESSOA" bia@exemplo.test false 2026-12-27T12:00:00Z
expect 'ficha de desligado editada continua inativa' 'f|f' "$(situacao "$PESSOA")"
ficha colaborador.atualizado "$PESSOA" bia@exemplo.test true 2026-12-27T11:00:00Z
expect 'aviso atrasado nao reativa' 'f|f' "$(situacao "$PESSOA")"

# --- Recontratada: ficha nova no DP, mesmo e-mail. Entra, e a linha antiga fica. ---
NOVA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
ficha colaborador.criado "$NOVA" bia@exemplo.test true 2026-12-27T13:00:00Z
expect 'recontratada entra no espelho' 't|t' "$(situacao "$NOVA")"
expect 'a linha antiga continua guardada' '2' "$(sql "SELECT count(*) FROM public.external_collaborators WHERE lower(email) = 'bia@exemplo.test'")"

# --- Dois ativos com o mesmo e-mail: a falha aparece, o evento nao conta como tratado. ---
OUTRA='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; ED='dddddddd-dddd-4ddd-8ddd-dddddddddddd'
ficha colaborador.criado "$OUTRA" bia@exemplo.test true 2026-12-27T13:05:00Z "$ED"
expect 'e-mail repetido fica registrado e aberto' 't|t' \
  "$(sql "SELECT (e.erro LIKE '%espelho_email_em_uso%') || '|' || (i.processado_em IS NULL) FROM public.evento_inbox_erros e JOIN public.evento_inbox i USING (evento_id) WHERE evento_id = '$ED'" | sed 's/true/t/g')"

# --- Um efeito quebrado nao desfaz o outro. ---
sql "CREATE FUNCTION public.quebra_espelho() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''espelho_fora''; END'; CREATE TRIGGER quebra BEFORE INSERT OR UPDATE ON public.external_collaborators FOR EACH ROW EXECUTE FUNCTION public.quebra_espelho()" >/dev/null
EQ='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
ficha colaborador.desligado "$NOVA" bia@exemplo.test false 2026-12-27T14:00:00Z "$EQ"
expect 'espelho fora: o acesso sai assim mesmo' 'f' "$(sql "SELECT ativo FROM public.acesso_usuario WHERE dp_colaborador_id = '$NOVA'")"
expect 'e o evento fica aberto para o espelho' 't' "$(sql "SELECT processado_em IS NULL FROM public.evento_inbox WHERE evento_id = '$EQ'")"
sql 'DROP TRIGGER quebra ON public.external_collaborators' >/dev/null
sql "SET ROLE service_role; SELECT public.eventos_reprocessar_entrada('$EQ')" >/dev/null
expect 'na nova tentativa o espelho acompanha' 'f|f' "$(situacao "$NOVA")"
expect 'e o evento fecha' 't' "$(sql "SELECT processado_em IS NOT NULL FROM public.evento_inbox WHERE evento_id = '$EQ'")"

sql 'ALTER FUNCTION public.tarefas_processar_evento(uuid, text, text, jsonb) RENAME TO tarefas_processar_evento_fora' >/dev/null
receber pedido.formalizado '{"valor_total":70}' '{"champions_pedido_id":"PED-2"}' >/dev/null
expect 'tarefas fora: a venda conta assim mesmo' '70' "$(sql "SELECT valor FROM public.vendas_teste WHERE pedido = 'PED-2'")"
sql 'ALTER FUNCTION public.tarefas_processar_evento_fora(uuid, text, text, jsonb) RENAME TO tarefas_processar_evento' >/dev/null

# --- Venda do Champions continua no Talk X, uma vez so. ---
receber pedido.formalizado '{"valor_total":150.5}' '{"champions_pedido_id":"PED-1"}' >/dev/null
expect 'pedido vira venda uma vez' '150.5|1' "$(sql "SELECT valor || '|' || vezes FROM public.vendas_teste WHERE pedido = 'PED-1'")"

# --- Falha deixa de ser so aviso no log: fica registrada e volta. ---
EF='33333333-3333-4333-8333-333333333333'
receber pedido.formalizado '{"valor_total":1}' '{"champions_pedido_id":"FALHA"}' "$EF" >/dev/null
expect 'falha registrada, evento pendente' 't|true' \
  "$(sql "SELECT CASE WHEN e.erro LIKE '%venda_recusada%' THEN 't' END || '|' || (i.processado_em IS NULL) FROM public.evento_inbox_erros e JOIN public.evento_inbox i USING (evento_id) WHERE evento_id = '$EF'")"

# --- Tipo que ninguem trata: guardado com motivo, sem carimbo de processado. ---
receber assunto.desconhecido '{}' '{}' >/dev/null
expect 'tipo sem tratador fica visivel' 'sem_tratador|true' \
  "$(sql "SELECT motivo || '|' || (processado_em IS NULL) FROM public.evento_inbox WHERE tipo = 'assunto.desconhecido'")"

# --- Publicar sem destino devolve texto (pode-fechar.ts depende disso). ---
expect 'publicar sem destino' 'sem_destino_ativo' \
  "$(sql "SET ROLE service_role; SELECT public.eventos_publicar('teste.sem.destino', 'zapp', '{}'::jsonb, '{}'::jsonb, 'k1', 1)")"

# --- A tela do de-para continua gravando, e so para administrador. ---
depara() { psql_in -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$1', false); INSERT INTO public.tarefa_times_dp (dp_departamento, time_id) VALUES ('$2', 'time-x')" >/dev/null 2>&1 && echo gravou || echo recusado; }
expect 'administrador grava o de-para depois do kit' 'gravou' "$(depara 99999999-9999-4999-8999-999999999999 dep-admin)"
expect 'quem nao e administrador e recusado' 'recusado' "$(depara 88888888-8888-4888-8888-888888888888 dep-outro)"

# --- Administrador sem ficha no DP enxerga, altera e apaga; os outros nao veem nada. ---
como() { psql_in -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$1', false); $2" 2>&1 | tail -n1; }
ADM=99999999-9999-4999-8999-999999999999; COMUM=88888888-8888-4888-8888-888888888888
expect 'administrador ve o de-para' '1' "$(como $ADM 'SELECT count(*) FROM public.tarefa_times_dp')"
expect 'quem nao e administrador nao ve' '0' "$(como $COMUM 'SELECT count(*) FROM public.tarefa_times_dp')"
como $ADM "UPDATE public.tarefa_times_dp SET time_id = 'time-y' WHERE dp_departamento = 'dep-admin'" >/dev/null
expect 'administrador altera' 'time-y' "$(sql "SELECT time_id FROM public.tarefa_times_dp WHERE dp_departamento = 'dep-admin'")"
como $COMUM "DELETE FROM public.tarefa_times_dp" >/dev/null
expect 'quem nao e administrador nao apaga' '1' "$(sql 'SELECT count(*) FROM public.tarefa_times_dp')"
como $ADM "DELETE FROM public.tarefa_times_dp WHERE dp_departamento = 'dep-admin'" >/dev/null
expect 'administrador apaga' '0' "$(sql 'SELECT count(*) FROM public.tarefa_times_dp')"

# --- Permissao: usuario do app nao executa o motor nem le a inbox. ---
expect 'app sem execucao nas funcoes de servidor' '0' "$(sql "SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname IN ('eventos_tratador_do_sistema','evento_inbox_processar','eventos_receber','eventos_publicar','eventos_segredo_destino','eventos_cron_valido','eventos_reprocessar_sem_tratador','eventos_destino_salvar','eventos_destino_ativar','eventos_rota_testar','tarefas_processar_evento','tarefas_aplicar_colaborador','tarefas_aplicar_ferias','tarefas_regras_semear','tarefas_regras_ligar')
    AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))")"
expect 'nenhuma funcao privilegiada do kit aberta a quem nao entrou' '' "$(sql "SELECT coalesce(string_agg(p.proname, ',' ORDER BY p.proname), '') FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prosecdef AND p.proname ~ '^(acesso_|evento_|eventos_|tarefas_)' AND has_function_privilege('anon', p.oid, 'EXECUTE')")"
expect 'app nao le a inbox' 'f|f' "$(sql "SELECT has_table_privilege('authenticated', 'public.evento_inbox', 'SELECT')::text::char || '|' || has_table_privilege('anon', 'public.evento_inbox', 'SELECT')::text::char")"
expect 'toda tabela do kit com RLS' '0' "$(sql "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname ~ '^(acesso_|evento_|outbox|tarefa|regras_tarefa)' AND NOT c.relrowsecurity")"

echo 'kit promo-tarefas 0.23.1 no Zapp: contrato OK'
