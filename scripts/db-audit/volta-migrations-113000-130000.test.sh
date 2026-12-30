#!/usr/bin/env bash
# Ida e volta das duas migrations com banco (20261229113000 e 20261229130000):
#   - a ida aplica as duas sobre a estrutura real (sem dado) e muda funcoes, acessos e coluna;
#   - cada desfazer de supabase/volta/ devolve o que a migration dele acrescentou;
#   - ao fim da volta, funcoes, acessos, coluna e tabela voltam a ser os do original.
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration="$repo_root/supabase/migrations/20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta.sql"
por_conversa="$repo_root/supabase/migrations/20261229130000_automacao_uma_vez_por_conversa.sql"
volta113000="$repo_root/supabase/volta/20261229113000_acompanhamento_pesquisa_e_automacao_por_etiqueta.volta.sql"
volta130000="$repo_root/supabase/volta/20261229130000_automacao_uma_vez_por_conversa.volta.sql"
postgres_image="${ENCERRAMENTO_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-volta-test-$$"
cleanup() {
  if [[ "$container_name" =~ ^zapp-v2-volta-test-[0-9]+$ ]]; then docker rm -f -v "$container_name" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT INT TERM
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_in() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 --set=client_min_messages=error -U postgres -d postgres "$@"; }

command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
for f in "$migration" "$por_conversa" "$volta113000" "$volta130000"; do [[ -f "$f" ]] || fail "nao encontrado: $f"; done
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec "$container_name" pg_isready -q -h 127.0.0.1 -U postgres; then ready=1; break; fi
  sleep 1
done
(( ready == 1 )) || fail 'PostgreSQL nao ficou pronto'

psql_in <<'SQL'
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.role', true), '') $$;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid UNIQUE, name text);
CREATE TABLE public.queues (id uuid PRIMARY KEY, name text);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, name text, phone text UNIQUE, assigned_to uuid, queue_id uuid, deleted_at timestamptz, tags text[], whatsapp_connection_id uuid, conversation_status text DEFAULT 'open', updated_at timestamptz);
CREATE TABLE public.user_roles (user_id uuid, role text);
CREATE TABLE public.conversation_closures (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, closed_by uuid, close_reason text, created_at timestamptz DEFAULT now());
CREATE TABLE public.followup_sequences (id uuid PRIMARY KEY, name text, trigger_event text, is_active boolean);
CREATE TABLE public.followup_steps (sequence_id uuid, step_order int, delay_hours int, is_active boolean);
CREATE TABLE public.followup_executions (sequence_id uuid, contact_id uuid, current_step int, status text, started_at timestamptz, next_step_at timestamptz);
CREATE TABLE public.csat_auto_config (id uuid DEFAULT gen_random_uuid(), is_enabled boolean, delay_minutes int, message_template text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.csat_surveys (contact_id uuid, agent_id uuid, conversation_id uuid UNIQUE, conversation_resolved_at timestamptz, status text, send_at timestamptz, message_text text);
CREATE TABLE public.automations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, is_active boolean, trigger_type text, trigger_config jsonb, actions jsonb, last_triggered_at timestamptz, trigger_count int DEFAULT 0, created_at timestamptz DEFAULT now());
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, whatsapp_connection_id uuid, sender text, content text, message_type text, status text, client_message_id uuid);
CREATE TABLE public.automation_executions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), automation_id uuid, contact_id uuid, trigger_type text, event_key text, matched_keyword text, actions_planned jsonb, actions_applied jsonb, actions_skipped jsonb, created_at timestamptz DEFAULT now(), UNIQUE (automation_id, event_key));
CREATE TABLE public.notifications (user_id uuid, title text, message text, type text, metadata jsonb, dedupe_key text);
CREATE UNIQUE INDEX ux_notifications_user_dedupe_key ON public.notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE FUNCTION public.run_automation_time_inactive() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION public.run_automation_time_inactive_tick() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
REVOKE ALL ON FUNCTION public.run_automation_time_inactive_tick() FROM PUBLIC;
CREATE FUNCTION public.close_conversation_atomic(p_contact_id uuid, p_operation_id uuid, p_reason text, p_outcome text, p_class text, p_notes text)
RETURNS void LANGUAGE sql SECURITY DEFINER AS $$
  INSERT INTO public.conversation_closures (contact_id, closed_by, close_reason)
  VALUES (p_contact_id, (SELECT id FROM public.profiles WHERE user_id = auth.uid()), p_reason);
  UPDATE public.contacts SET conversation_status = 'resolved' WHERE id = p_contact_id $$;
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
  AS $$ SELECT EXISTS (SELECT 1 FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to WHERE c.id = _contact_id AND p.user_id = _user_id) $$;
INSERT INTO public.profiles VALUES ('aa000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Atende'),
  ('bb000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Nao atende');
INSERT INTO public.followup_sequences VALUES ('5e000000-0000-0000-0000-000000000001', 'Pos-venda', 'ticket_resolved', true);
INSERT INTO public.followup_steps VALUES ('5e000000-0000-0000-0000-000000000001', 1, 24, true);
INSERT INTO public.csat_auto_config (is_enabled, delay_minutes) VALUES (true, 5);
INSERT INTO public.user_roles VALUES ('22222222-2222-2222-2222-222222222222', 'admin');
INSERT INTO public.automations (name, is_active, trigger_type, trigger_config, actions) VALUES
  ('encerra', true, 'tag_added', '{"tag_id":"Resolvido"}', '[{"type":"close_conversation","config":{"reason":"resolved"}}]'),
  ('mensagem', true, 'tag_added', '{"tag_id":"lead"}', '[{"type":"send_message","config":{"message":"Ola"}}]'),
  ('falha', true, 'tag_added', '{"tag_id":"falha"}', '[{"type":"nao_existe","config":{}}]'),
  ('para', true, 'tag_added', '{"tag_id":"para"}', '{"nao":"e lista"}'),
  ('desligada', false, 'tag_added', '{"tag_id":"desligada"}', '[]');
SQL

# O executor vigente antes da 20261229130000: a volta tem de trazer esta versao de volta.
executor="$repo_root/supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql"
awk '/^CREATE OR REPLACE FUNCTION public[.]run_automations[(]/ { dentro = 1 } dentro { print } dentro && /^[$](function)?[$];/ { exit }' "$executor" | psql_in
# Os acessos que a migration de origem tirou: sem isto o dono fica executando no original e o
# antes x depois acusa diferenca so por causa do banco de teste.
psql_in <<'ACL'
REVOKE ALL ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automations(text, uuid, text, text, uuid, uuid) TO service_role;
ACL

# As funcoes que a migration substitui ja existiam, com o acesso fechado: e esse o estado que a volta devolve.
psql_in <<'BASE'
CREATE OR REPLACE FUNCTION public.trg_enroll_followup_on_close()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  PERFORM public.enroll_followup_sequence(NEW.contact_id, 'ticket_resolved');
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'trg_enroll_followup_on_close: %', SQLERRM;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.automation_trigger_matches(
  p_trigger_type text,
  p_trigger_config jsonb,
  p_content text,
  p_contact_id uuid,
  p_connection_id uuid,
  p_at timestamptz
) RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_keywords text[];
  v_horario record;
  v_local timestamp;
  v_aberto boolean;
BEGIN
  CASE p_trigger_type
    WHEN 'new_message' THEN
      RETURN true;

    WHEN 'keyword' THEN
      -- `keywords` é a chave que a UI grava (automationConstants.TRIGGER_CONFIG_FIELDS).
      -- Aceita string única por retrocompatibilidade.
      IF jsonb_typeof(p_trigger_config->'keywords') = 'array' THEN
        SELECT array_agg(lower(btrim(value)))
          INTO v_keywords
          FROM jsonb_array_elements_text(p_trigger_config->'keywords') AS value
         WHERE btrim(value) <> '';
      ELSIF jsonb_typeof(p_trigger_config->'keywords') = 'string' THEN
        SELECT array_agg(lower(btrim(part)))
          INTO v_keywords
          FROM unnest(string_to_array(p_trigger_config->>'keywords', ',')) AS part
         WHERE btrim(part) <> '';
      END IF;

      IF v_keywords IS NULL OR array_length(v_keywords, 1) IS NULL THEN
        RETURN false;
      END IF;
      IF p_content IS NULL OR btrim(p_content) = '' THEN
        RETURN false;
      END IF;
      RETURN EXISTS (
        SELECT 1 FROM unnest(v_keywords) AS k WHERE lower(p_content) LIKE '%' || k || '%'
      );

    WHEN 'time_inactive' THEN
      -- Depende de relógio e de última mensagem: o disparo real é feito pelo job
      -- public.run_automation_time_inactive(); aqui só validamos a configuração.
      RETURN COALESCE((p_trigger_config->>'minutes')::integer > 0, false);

    WHEN 'tag_added' THEN
      -- O chamador é o caminho que adicionou a tag; o executor confere a tag
      -- contra o contato no momento do disparo.
      RETURN COALESCE(btrim(p_trigger_config->>'tag_id'), '') <> '';

    WHEN 'business_hours' THEN
      IF p_connection_id IS NULL THEN
        RETURN false;
      END IF;
      SELECT * INTO v_horario
        FROM public.business_hours bh
       WHERE bh.whatsapp_connection_id = p_connection_id
         AND bh.day_of_week = EXTRACT(DOW FROM p_at)::integer
       LIMIT 1;
      IF NOT FOUND THEN
        RETURN false;  -- sem horário declarado não há como dizer que é fora do expediente
      END IF;
      IF NOT v_horario.is_open THEN
        RETURN true;
      END IF;
      v_local := p_at AT TIME ZONE 'America/Sao_Paulo';
      v_aberto := v_local::time >= v_horario.open_time AND v_local::time < v_horario.close_time;
      RETURN NOT v_aberto;

    ELSE
      RETURN false;
  END CASE;
EXCEPTION
  WHEN OTHERS THEN
    -- Configuração malformada nunca derruba o webhook: a automação apenas não casa.
    RETURN false;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_run_automations_on_tag_added()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_nova text;
BEGIN
  IF NEW.tags IS NULL OR NEW.tags IS NOT DISTINCT FROM OLD.tags THEN
    RETURN NEW;
  END IF;

  FOR v_nova IN
    SELECT DISTINCT t FROM unnest(NEW.tags) AS t
     WHERE t <> ALL (COALESCE(OLD.tags, '{}'::text[]))
  LOOP
    PERFORM public.run_automations(
      'tag_added', NEW.id, NULL,
      'tag_added:' || v_nova || ':' || NEW.id::text,
      NEW.whatsapp_connection_id, NEW.assigned_to
    );
  END LOOP;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'trg_run_automations_on_tag_added: %', SQLERRM;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_enqueue_csat_on_closure()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cfg        public.csat_auto_config%ROWTYPE;
  v_contact    RECORD;
  v_agent_id   uuid;
  v_agent_name text;
  v_queue_name text;
  v_template   text;
  v_delay      integer;
BEGIN
  -- Encerramento em que o cliente não foi atendido não gera pesquisa.
  IF NEW.close_reason IN ('spam', 'duplicate', 'transferred', 'no_response', 'inactivity') THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_cfg
  FROM public.csat_auto_config
  ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST
  LIMIT 1;
  IF NOT FOUND OR COALESCE(v_cfg.is_enabled, false) IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  -- assigned_to ainda está preenchido: close_conversation_atomic insere o
  -- encerramento ANTES de atualizar o contato. Fallback: quem encerrou.
  SELECT c.name, c.assigned_to, c.queue_id
    INTO v_contact
  FROM public.contacts c
  WHERE c.id = NEW.contact_id AND c.deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  v_agent_id := COALESCE(v_contact.assigned_to, NEW.closed_by);
  IF v_agent_id IS NOT NULL THEN
    SELECT p.name INTO v_agent_name FROM public.profiles p WHERE p.id = v_agent_id;
  END IF;
  IF v_contact.queue_id IS NOT NULL THEN
    SELECT q.name INTO v_queue_name FROM public.queues q WHERE q.id = v_contact.queue_id;
  END IF;

  v_template := COALESCE(
    NULLIF(btrim(v_cfg.message_template), ''),
    E'Olá {name}! Como foi seu atendimento? Avalie de 1 a 5 ⭐\n\n1️⃣ Péssimo\n2️⃣ Ruim\n3️⃣ Regular\n4️⃣ Bom\n5️⃣ Excelente'
  );
  v_template := replace(v_template, '{name}',  COALESCE(NULLIF(btrim(v_contact.name), ''), 'cliente'));
  v_template := replace(v_template, '{agent}', COALESCE(NULLIF(btrim(v_agent_name), ''), 'nosso time'));
  v_template := replace(v_template, '{queue}', COALESCE(NULLIF(btrim(v_queue_name), ''), 'atendimento'));

  v_delay := LEAST(GREATEST(COALESCE(v_cfg.delay_minutes, 0), 0), 1440);

  INSERT INTO public.csat_surveys (
    contact_id, agent_id, conversation_id, conversation_resolved_at,
    status, send_at, message_text
  ) VALUES (
    NEW.contact_id, v_agent_id, NEW.id, NEW.created_at,
    'scheduled', NEW.created_at + make_interval(mins => v_delay), v_template
  )
  ON CONFLICT (conversation_id) WHERE conversation_id IS NOT NULL DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- A pesquisa é acessória: jamais impede o encerramento da conversa.
  RAISE WARNING 'fn_enqueue_csat_on_closure: convite nao gravado (%): %', SQLSTATE, SQLERRM;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_enroll_followup_on_close() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trg_enroll_followup_on_close() TO authenticated;
REVOKE ALL ON FUNCTION public.automation_trigger_matches(text, jsonb, text, uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.automation_trigger_matches(text, jsonb, text, uuid, uuid, timestamptz) TO service_role;
REVOKE ALL ON FUNCTION public.trg_run_automations_on_tag_added() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trg_run_automations_on_tag_added() TO authenticated;
REVOKE ALL ON FUNCTION public.fn_enqueue_csat_on_closure() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_enqueue_csat_on_closure() TO service_role;

BASE

# A 20261205170000 tambem criou esta funcao com o acesso fechado: e esse o estado que a volta tem de devolver.
psql_in <<'ENROLL'
CREATE OR REPLACE FUNCTION public.enroll_followup_sequence(
  p_contact_id uuid,
  p_trigger_event text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_seq record;
  v_primeiro record;
  v_inscritos integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'enroll_followup_sequence: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  IF p_contact_id IS NULL OR p_trigger_event IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'p_contact_id e p_trigger_event sao obrigatorios');
  END IF;

  FOR v_seq IN
    SELECT s.id, s.name
      FROM public.followup_sequences s
     WHERE s.is_active AND s.trigger_event = p_trigger_event
  LOOP
    -- Uma inscrição ativa por contato e sequência: reentrar não reinicia o envio
    -- nem duplica os passos já entregues.
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.followup_executions fe
       WHERE fe.sequence_id = v_seq.id
         AND fe.contact_id = p_contact_id
         AND fe.status IN ('pending', 'running')
    );

    SELECT st.step_order, st.delay_hours
      INTO v_primeiro
      FROM public.followup_steps st
     WHERE st.sequence_id = v_seq.id AND st.is_active
     ORDER BY st.step_order
     LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    INSERT INTO public.followup_executions (
      sequence_id, contact_id, current_step, status, started_at, next_step_at
    ) VALUES (
      v_seq.id, p_contact_id, 0, 'pending', now(),
      now() + make_interval(hours => v_primeiro.delay_hours)
    );

    v_inscritos := v_inscritos + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'inscritos', v_inscritos);
END;
$function$;
REVOKE ALL ON FUNCTION public.enroll_followup_sequence(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_followup_sequence(uuid, text) TO service_role;
ENROLL

foto() {
  psql_in <<'FOTO'
SELECT string_agg(assinatura, ' | ' ORDER BY assinatura) FROM (
  SELECT 'F:' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || coalesce(':' || array_to_string(p.proacl, ','), '') AS assinatura
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
  UNION ALL
  SELECT 'C:' || table_name || '.' || column_name FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'automation_executions'
  UNION ALL
  SELECT 'T:' || c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = 'automation_tag_events') s;
FOTO
}

antes="$(foto)"
psql_in < "$migration" || fail '113000 nao aplicou'
psql_in < "$por_conversa" || fail '130000 nao aplicou'
depois_ida="$(foto)"
psql_in < "$volta130000" || fail 'a volta da 130000 nao aplicou'
psql_in < "$volta113000" || fail 'a volta da 113000 nao aplicou'
depois_volta="$(foto)"

if [[ "$antes" == "$depois_ida" ]]; then fail 'a ida nao mudou nada'; fi
if [[ "$antes" != "$depois_volta" ]]; then
  printf '[FAIL] a volta nao devolveu o original\n  antes:  %s\n  depois: %s\n' "$antes" "$depois_volta" >&2
  exit 1
fi
printf '[PASS] desfazer devolve a estrutura do original (funcoes, acessos, coluna e tabela)\n'
printf '[OK] ida e volta de 20261229113000 + 20261229130000 verificadas\n'
