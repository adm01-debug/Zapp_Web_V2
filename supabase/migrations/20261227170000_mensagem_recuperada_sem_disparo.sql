-- Mensagem de cliente que o Zapp não recebeu volta para a conversa a partir da cópia do outro canal, na
-- data original e sem disparar nada: nem automação, nem robô, nem prazo de atendimento, nem reabertura,
-- nem evento para outro sistema. Só acrescenta linhas; não altera nem apaga mensagem existente.
--
-- 1. TODO gatilho que age depois de entrar mensagem passa a consultar a marca `app.mensagem_recuperada`,
--    que só a função daqui liga, e só na própria transação. Não é uma lista: o bloco percorre os que
--    existirem. E a função se recusa a gravar se achar algum gatilho que não consulta a marca, então
--    gatilho novo sem a marca para a recuperação em vez de disparar.
-- 2. Cada rodada é registrada com período e teto, e cada mensagem gravada fica ligada à sua rodada.

DO $$
DECLARE
  t record;
  v_mark constant text := $c$current_setting('app.mensagem_recuperada'::text, true) IS DISTINCT FROM 'sim'::text$c$;
  v_def text;
BEGIN
  -- O lote de telas (20261227100000) cria o gatilho do prazo de atendimento. Aplicado depois desta, ele
  -- entraria sem a marca.
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.messages'::regclass AND tgname = 'trg_messages_sla_open_cycle') THEN
    RAISE EXCEPTION 'aplique antes a 20261227100000: falta o gatilho trg_messages_sla_open_cycle';
  END IF;

  FOR t IN
    SELECT tg.tgname, tg.tgenabled, pg_get_triggerdef(tg.oid) AS def
    FROM pg_trigger tg
    WHERE tg.tgrelid = 'public.messages'::regclass AND NOT tg.tgisinternal
      AND (tg.tgtype & 4) <> 0    -- INSERT
      AND (tg.tgtype & 2) = 0     -- não BEFORE
      AND pg_get_triggerdef(tg.oid) NOT LIKE '%app.mensagem_recuperada%'
    ORDER BY tg.tgname
  LOOP
    IF t.def NOT LIKE 'CREATE TRIGGER %' THEN
      RAISE EXCEPTION 'gatilho % não pode ser recriado aqui: %', t.tgname, left(t.def, 80);
    END IF;
    v_def := regexp_replace(t.def, '^CREATE TRIGGER', 'CREATE OR REPLACE TRIGGER');
    -- Só a primeira ocorrência: a condição do gatilho vem antes de qualquer CASE WHEN dentro dela.
    v_def := CASE WHEN position(' WHEN (' IN v_def) > 0
      THEN regexp_replace(v_def, ' WHEN \(', ' WHEN (' || v_mark || ' AND ')
      ELSE regexp_replace(v_def, ' EXECUTE FUNCTION ', ' WHEN (' || v_mark || ') EXECUTE FUNCTION ')
    END;
    EXECUTE v_def;
    IF t.tgenabled = 'D' THEN
      EXECUTE format('ALTER TABLE public.messages DISABLE TRIGGER %I', t.tgname);
    END IF;
  END LOOP;
END
$$;

CREATE TABLE IF NOT EXISTS public.message_recovery_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source ~ '^[a-z0-9_-]{1,30}$'),
  connection_id uuid NOT NULL,
  window_from timestamptz NOT NULL,
  window_to timestamptz NOT NULL,
  max_messages integer NOT NULL CHECK (max_messages BETWEEN 1 AND 300),
  recovered integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  report jsonb,
  CONSTRAINT message_recovery_runs_window CHECK (window_from < window_to AND window_to <= started_at)
);
COMMENT ON TABLE public.message_recovery_runs IS
  'Rodadas de recuperação de mensagem: período, teto e resultado. Só o servidor grava; administrador lê.';

CREATE TABLE IF NOT EXISTS public.message_recovery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.message_recovery_runs(id) ON DELETE RESTRICT,
  source_id text NOT NULL,
  message_id uuid NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('recuperada', 'ja_existe')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, source_id)
);
CREATE INDEX IF NOT EXISTS message_recovery_items_message_idx ON public.message_recovery_items (message_id);
COMMENT ON TABLE public.message_recovery_items IS
  'Cada mensagem gravada por uma rodada de recuperação, ou que já existia quando ela chegou. Sem chave estrangeira para messages: o registro não pode sumir nem travar a tabela de mensagens.';

ALTER TABLE public.message_recovery_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_recovery_items ENABLE ROW LEVEL SECURITY;
-- service_role entra no REVOKE porque o padrão do schema já lhe dá tudo, inclusive apagar.
REVOKE ALL ON public.message_recovery_runs, public.message_recovery_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.message_recovery_runs, public.message_recovery_items TO authenticated;
GRANT SELECT, INSERT, UPDATE (recovered, report) ON public.message_recovery_runs TO service_role;
GRANT SELECT, INSERT ON public.message_recovery_items TO service_role;
DROP POLICY IF EXISTS message_recovery_runs_admin_le ON public.message_recovery_runs;
CREATE POLICY message_recovery_runs_admin_le ON public.message_recovery_runs
  FOR SELECT TO authenticated USING (public.is_admin((SELECT auth.uid())));
DROP POLICY IF EXISTS message_recovery_items_admin_le ON public.message_recovery_items;
CREATE POLICY message_recovery_items_admin_le ON public.message_recovery_items
  FOR SELECT TO authenticated USING (public.is_admin((SELECT auth.uid())));

-- O registro não some nem muda, seja quem for: rodada encerrada e mensagem registrada ficam como estão.
CREATE OR REPLACE FUNCTION public.message_recovery_record_is_final()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION '%: registro de recuperação não se altera nem se apaga', TG_TABLE_NAME USING ERRCODE = '42501';
END;
$function$;
REVOKE ALL ON FUNCTION public.message_recovery_record_is_final() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER message_recovery_items_final BEFORE UPDATE OR DELETE ON public.message_recovery_items
  FOR EACH ROW EXECUTE FUNCTION public.message_recovery_record_is_final();
CREATE OR REPLACE TRIGGER message_recovery_runs_no_delete BEFORE DELETE ON public.message_recovery_runs
  FOR EACH ROW EXECUTE FUNCTION public.message_recovery_record_is_final();
CREATE OR REPLACE TRIGGER message_recovery_runs_closed BEFORE UPDATE ON public.message_recovery_runs
  FOR EACH ROW WHEN (OLD.report IS NOT NULL) EXECUTE FUNCTION public.message_recovery_record_is_final();

-- Abre a rodada. O número que a cópia diz ter tem de ser o da conexão ligada: cópia de outro número não
-- entra nesta conversa.
CREATE OR REPLACE FUNCTION public.start_message_recovery(
  p_source text, p_source_phone text, p_from timestamptz, p_to timestamptz, p_max_messages integer
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_connection_id uuid;
  v_run_id uuid;
BEGIN
  -- Primeiro atendimento da cópia do WhaTicket.
  IF p_from < '2023-08-22 19:26:29+00'::timestamptz THEN
    RAISE EXCEPTION 'start_message_recovery: antes do começo da cópia' USING ERRCODE = '22023';
  END IF;
  SELECT w.id INTO v_connection_id
  FROM public.whatsapp_connections w
  WHERE w.status = 'connected' AND public.phone_variants(w.phone_number) && public.phone_variants(p_source_phone);
  IF v_connection_id IS NULL THEN
    RAISE EXCEPTION 'start_message_recovery: a cópia não é do número conectado' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.message_recovery_runs (source, connection_id, window_from, window_to, max_messages)
  VALUES (p_source, v_connection_id, p_from, p_to, p_max_messages)
  RETURNING id INTO v_run_id;
  RETURN v_run_id;
END;
$function$;

-- p_paired_ids: mensagens do Zapp que a comparação já casou, uma a uma, com OUTRAS da cópia. Sem isso, o
-- segundo "ok" do cliente seria confundido com o primeiro.
CREATE OR REPLACE FUNCTION public.import_recovered_message(
  p_run_id uuid, p_source_id text, p_phone text, p_name text, p_content text, p_message_type text,
  p_created_at timestamptz, p_paired_ids uuid[] DEFAULT '{}'
)
RETURNS TABLE(contact_id uuid, message_id uuid, outcome text)
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_run public.message_recovery_runs%ROWTYPE;
  v_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_external_id text;
  v_contact_id uuid;
  v_message_id uuid;
  v_unmarked text;
BEGIN
  SELECT * INTO v_run FROM public.message_recovery_runs r WHERE r.id = p_run_id FOR UPDATE;
  IF v_run.id IS NULL OR v_run.report IS NOT NULL OR v_run.started_at < now() - interval '6 hours' THEN
    RAISE EXCEPTION 'import_recovered_message: rodada inexistente ou encerrada' USING ERRCODE = '22023';
  END IF;
  IF coalesce(p_source_id, '') !~ '^[A-Za-z0-9_-]{1,80}$' THEN
    RAISE EXCEPTION 'import_recovered_message: origem invalida' USING ERRCODE = '22023';
  END IF;
  IF p_message_type IS NULL OR p_message_type NOT IN ('text', 'image', 'audio', 'video', 'document') OR btrim(coalesce(p_content, '')) = '' THEN
    RAISE EXCEPTION 'import_recovered_message: tipo ou conteudo invalido' USING ERRCODE = '22023';
  END IF;
  -- O período da rodada já exclui futuro e data anterior ao começo da cópia.
  IF length(v_clean) NOT BETWEEN 8 AND 15 OR p_created_at IS NULL OR p_created_at < v_run.window_from OR p_created_at > v_run.window_to THEN
    RAISE EXCEPTION 'import_recovered_message: telefone invalido ou data fora do periodo da rodada' USING ERRCODE = '22023';
  END IF;

  v_external_id := v_run.source || ':' || p_source_id;
  SELECT m.contact_id, m.id INTO v_contact_id, v_message_id FROM public.messages m WHERE m.external_id = v_external_id;
  IF v_message_id IS NOT NULL THEN
    RETURN QUERY SELECT v_contact_id, v_message_id, 'ja_importada'::text;
    RETURN;
  END IF;

  IF v_run.recovered >= v_run.max_messages THEN
    RAISE EXCEPTION 'import_recovered_message: teto da rodada' USING ERRCODE = '54000';
  END IF;
  -- Falha fechada: gatilho que não consulta a marca dispararia para mensagem antiga.
  SELECT string_agg(tg.tgname, ', ') INTO v_unmarked
  FROM pg_trigger tg
  WHERE tg.tgrelid = 'public.messages'::regclass AND NOT tg.tgisinternal
    AND (tg.tgtype & 4) <> 0 AND (tg.tgtype & 2) = 0
    AND pg_get_triggerdef(tg.oid) NOT LIKE '%app.mensagem_recuperada%';
  IF v_unmarked IS NOT NULL THEN
    RAISE EXCEPTION 'import_recovered_message: gatilho sem a marca de recuperada: %', v_unmarked USING ERRCODE = '55000';
  END IF;

  -- Mesma trava da entrada normal: contato novo não nasce duas vezes.
  PERFORM pg_advisory_xact_lock(hashtext('ingest_inbound_message:' || CASE
    WHEN v_clean LIKE '55%' AND length(v_clean) = 13 AND substr(v_clean, 5, 1) = '9'
      THEN substr(v_clean, 1, 4) || substr(v_clean, 6)
    ELSE v_clean END));

  -- Contato existente fica como está; só nasce quem nunca chegou ao Zapp.
  SELECT c.id INTO v_contact_id
  FROM public.contacts c
  WHERE c.phone = ANY(public.phone_variants(p_phone))
  ORDER BY (c.whatsapp_connection_id IS NOT DISTINCT FROM v_run.connection_id) DESC, c.created_at
  LIMIT 1;

  IF v_contact_id IS NOT NULL THEN
    -- Entrou pelo caminho normal depois da comparação (reenvio do servidor, espera por telefone). Mesmas
    -- folgas da comparação (match.ts): texto igual em 30 min, mesmo instante, ou arquivo do tipo em 15 min.
    SELECT m.id INTO v_message_id
    FROM public.messages m
    WHERE m.contact_id = v_contact_id AND m.sender = 'contact' AND NOT (m.id = ANY(coalesce(p_paired_ids, '{}')))
      AND coalesce(m.external_id, '') NOT LIKE v_run.source || ':%'
      AND m.created_at BETWEEN p_created_at - interval '30 minutes' AND p_created_at + interval '30 minutes'
      AND (
        regexp_replace(lower(m.content), '\s+', '', 'g') = regexp_replace(lower(p_content), '\s+', '', 'g')
        OR m.created_at BETWEEN p_created_at - interval '5 seconds' AND p_created_at + interval '5 seconds'
        OR (p_message_type <> 'text' AND m.message_type = p_message_type
            AND m.created_at BETWEEN p_created_at - interval '15 minutes' AND p_created_at + interval '15 minutes')
      )
    ORDER BY abs(extract(epoch FROM m.created_at - p_created_at))
    LIMIT 1;
    IF v_message_id IS NOT NULL THEN
      INSERT INTO public.message_recovery_items (run_id, source_id, message_id, outcome)
      VALUES (p_run_id, p_source_id, v_message_id, 'ja_existe') ON CONFLICT (run_id, source_id) DO NOTHING;
      RETURN QUERY SELECT v_contact_id, v_message_id, 'ja_existe'::text;
      RETURN;
    END IF;
  END IF;

  PERFORM set_config('app.mensagem_recuperada', 'sim', true);
  IF v_contact_id IS NULL THEN
    INSERT INTO public.contacts AS c (phone, name, whatsapp_connection_id)
    VALUES (v_clean, coalesce(nullif(btrim(p_name), ''), v_clean), v_run.connection_id)
    RETURNING c.id INTO v_contact_id;
  END IF;
  -- Entra como lida: é registro do que passou, não aviso de mensagem nova.
  INSERT INTO public.messages AS m (
    contact_id, whatsapp_connection_id, content, message_type, sender, external_id, status, is_read, created_at, media_meta
  ) VALUES (
    v_contact_id, v_run.connection_id, p_content, p_message_type, 'contact', v_external_id, 'received', true, p_created_at,
    jsonb_build_object('recuperacao', jsonb_build_object(
      'status', 'mensagem_recuperada', 'origem', v_run.source, 'origem_id', p_source_id, 'rodada', p_run_id, 'em', now()))
  ) RETURNING m.id INTO v_message_id;
  PERFORM set_config('app.mensagem_recuperada', '', true);

  INSERT INTO public.message_recovery_items (run_id, source_id, message_id, outcome) VALUES (p_run_id, p_source_id, v_message_id, 'recuperada');
  UPDATE public.message_recovery_runs SET recovered = recovered + 1 WHERE id = p_run_id;
  RETURN QUERY SELECT v_contact_id, v_message_id, 'recuperada'::text;
END;
$function$;

COMMENT ON FUNCTION public.import_recovered_message(uuid, text, text, text, text, text, timestamptz, uuid[]) IS
  'Grava, na data original e sem disparar gatilho de mensagem nova, a mensagem de cliente que faltava, dentro de uma rodada com período e teto. Repetir não duplica. Só service_role.';
COMMENT ON FUNCTION public.start_message_recovery(text, text, timestamptz, timestamptz, integer) IS
  'Abre uma rodada de recuperação para o número conectado. Só service_role.';

REVOKE ALL ON FUNCTION public.start_message_recovery(text, text, timestamptz, timestamptz, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.import_recovered_message(uuid, text, text, text, text, text, timestamptz, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_message_recovery(text, text, timestamptz, timestamptz, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.import_recovered_message(uuid, text, text, text, text, text, timestamptz, uuid[]) TO service_role;
