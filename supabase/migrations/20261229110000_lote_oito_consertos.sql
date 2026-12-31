-- Lote de 29/12/2026: oito consertos ja conferidos, um por um, numa migration so.
-- Um arquivo so porque cada aplicacao no banco pede uma aprovacao. Cada parte entre ">>> PARTE" e "<<< PARTE" e
-- igual, byte a byte, ao arquivo conferido; o sha256 dele esta na linha de abertura.
-- Fora das partes so ha duas linhas de codigo: a primeira parte termina soltando a espera maxima por trava, e o lote
-- a repoe em 5 segundos para as outras sete e solta no fim.
-- Rollback: desfazer as partes na ordem contraria, com o que cada uma diz no proprio cabecalho.

-- >>> PARTE PERFIL_E_CONVITE | 20261227063000_alteracao_de_perfil_pelo_app.sql | sha256 525416846317af10aa009e7e8c2508db8cb8e49a55cd93bb6b988e15db06274d
-- Alteracao de perfil pelo app volta a funcionar.
--
-- CAUSA
-- A regra "Block sensitive field changes by non-admins" consultava a propria tabela profiles. O Postgres
-- recusa toda alteracao feita por pessoa logada com "infinite recursion detected in policy" (42P17), antes
-- de olhar quem pede: trocar ou tirar a foto e, no painel do administrador, editar, ativar e desativar conta.
--
-- O QUE MUDA
--   1. A mesma comparacao de campos protegidos passa para uma funcao. A regra nao afrouxa.
--   2. Um gatilho novo limita a alteracao feita por pessoa logada:
--      a) por qualquer caminho, inclusive as funcoes de departamento, supervisor nao altera perfil de
--         administrador nem de outro supervisor, em campo nenhum;
--      b) direto pela tabela, o vinculo entre perfil e login (id e user_id) nao muda para ninguem, nem
--         administrador;
--      c) direto pela tabela, atendente altera so o proprio nome, foto, telefone, assinatura e aniversario, os
--         mesmos campos de update_own_profile; o resto e recusado, inclusive coluna criada depois.
--   3. Aceitar convite de departamento volta a funcionar para atendente: a trava de departamento recusava a
--      propria funcao do convite. O corpo e o que esta no banco, com a marca de operacao interna em volta da
--      unica gravacao no perfil, como sync_profile_role_from_user_roles ja faz.
--
-- O QUE NAO MUDA
-- As travas de papel, nivel de acesso, permissoes, situacao, departamento e download continuam iguais.
-- Criacao de conta, servidor e sincronia interna de papel nao sao limitados. Nenhuma linha e tocada.
--
-- Idempotente.
--
-- ROLLBACK (volta a recusar toda alteracao pelo app e o aceite de convite)
--   DROP TRIGGER IF EXISTS trg_perfil_alteracao_pela_tabela ON public.profiles;
--   DROP FUNCTION IF EXISTS public.perfil_alteracao_pela_tabela();
--   recriar a regra "Block sensitive field changes by non-admins" e accept_department_invite com o texto
--   anterior; so depois
--   DROP FUNCTION IF EXISTS public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean);

SET lock_timeout = '5s';

-- O gatilho vem antes da regra: em nenhum momento a alteracao fica liberada sem ele.
CREATE OR REPLACE FUNCTION public.perfil_alteracao_pela_tabela()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  c_livres constant text[] := ARRAY['name', 'avatar_url', 'phone', 'signature', 'birthday', 'updated_at'];
  v_quem uuid;
BEGIN
  -- authenticated: direto pela tabela. postgres: dentro de funcao do banco. Os demais sao o servidor.
  IF current_user NOT IN ('authenticated', 'postgres') THEN
    RETURN NEW;
  END IF;
  v_quem := auth.uid();

  -- Por qualquer caminho: supervisor nao altera administrador nem outro supervisor.
  IF v_quem IS NOT NULL
     AND OLD.user_id IS DISTINCT FROM v_quem
     AND coalesce(current_setting('app.internal_role_sync', true), '') <> 'true'
     AND public.is_admin_or_supervisor(v_quem)
     AND NOT public.is_admin(v_quem) THEN
    -- Separado de proposito: so quem e supervisor chega a consultar os papeis do outro.
    IF OLD.role IN ('admin', 'supervisor')
       OR EXISTS (SELECT 1 FROM public.user_roles r
                   WHERE r.user_id = OLD.user_id AND r.role::text IN ('admin', 'supervisor')) THEN
      RAISE EXCEPTION 'Supervisor não altera perfil de administrador nem de outro supervisor.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Daqui em diante, so o caminho direto pela tabela.
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'profile_link_forbidden' USING ERRCODE = '42501';
  END IF;

  IF public.is_admin_or_supervisor(v_quem) THEN
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - c_livres) IS DISTINCT FROM (to_jsonb(OLD) - c_livres) THEN
    RAISE EXCEPTION 'profile_field_forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.perfil_alteracao_pela_tabela() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_perfil_alteracao_pela_tabela ON public.profiles;
CREATE TRIGGER trg_perfil_alteracao_pela_tabela
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.perfil_alteracao_pela_tabela();

CREATE OR REPLACE FUNCTION public.perfil_mantem_campos_protegidos(
  p_role text, p_access_level text, p_permissions jsonb, p_is_active boolean
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
     WHERE p.user_id = auth.uid()
       AND p.role IS NOT DISTINCT FROM p_role
       AND p.access_level IS NOT DISTINCT FROM p_access_level
       AND p.permissions IS NOT DISTINCT FROM p_permissions
       AND p.is_active IS NOT DISTINCT FROM p_is_active
  );
$$;

REVOKE ALL ON FUNCTION public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.perfil_mantem_campos_protegidos(text, text, jsonb, boolean) TO authenticated;

DROP POLICY IF EXISTS "Block sensitive field changes by non-admins" ON public.profiles;
CREATE POLICY "Block sensitive field changes by non-admins" ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated
  WITH CHECK (
    public.is_admin_or_supervisor((SELECT auth.uid()))
    OR public.perfil_mantem_campos_protegidos(role, access_level, permissions, is_active)
  );

-- Convite de departamento: o corpo do banco mais as duas linhas da marca interna.
CREATE OR REPLACE FUNCTION public.accept_department_invite(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_invite     public.department_invitations%rowtype;
  v_profile_id uuid;
  v_dept_atual uuid;
begin
  v_profile_id := public.current_profile_id();
  if v_profile_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select * into v_invite
  from public.department_invitations
  where code = upper(trim(p_code))
    and status = 'pending'
    and (expires_at is null or expires_at > now())
  limit 1
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_or_expired_code');
  end if;

  if v_invite.use_count >= v_invite.max_uses then
    return jsonb_build_object('ok', false, 'error', 'invite_exhausted');
  end if;

  select department_id into v_dept_atual
  from public.profiles
  where id = v_profile_id;

  if v_dept_atual is not null and v_dept_atual = v_invite.department_id then
    return jsonb_build_object('ok', false, 'error', 'already_member');
  end if;

  update public.department_invitations
  set use_count = use_count + 1,
      used_at   = case when use_count + 1 >= max_uses then now() else used_at end,
      used_by   = case when use_count + 1 >= max_uses then v_profile_id else used_by end,
      status    = case when use_count + 1 >= max_uses then 'accepted' else status end
  where id = v_invite.id;

  -- Toca UMA linha: o perfil de quem aceita (o mesmo UPDATE que a RPC antiga já
  -- fazia). O gatilho do ambiente `update_profiles_updated_at` (BEFORE UPDATE, por
  -- linha) regrava o updated_at só dessa linha — não é backfill de tabela inteira.
  -- Provado linha a linha no teste deste cartão (asserts B.7f–B.7i).
  perform set_config('app.internal_role_sync', 'true', true);
  update public.profiles
  set department_id = v_invite.department_id
  where id = v_profile_id;
  perform set_config('app.internal_role_sync', 'false', true);

  insert into public.department_audit_logs(department_id, action, profile_id, details)
  values (
    v_invite.department_id,
    'invite_accepted',
    v_profile_id,
    jsonb_build_object('invite_id', v_invite.id)
  );

  return jsonb_build_object('ok', true, 'department_id', v_invite.department_id);
end;
$function$;

RESET lock_timeout;

DO $confere$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles'
                 AND policyname = 'Block sensitive field changes by non-admins'
                 AND permissive = 'RESTRICTIVE' AND with_check LIKE '%perfil_mantem_campos_protegidos%')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.profiles'::regclass
                    AND tgname = 'trg_perfil_alteracao_pela_tabela' AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'alteracao de perfil: regra ou gatilho ausente';
  END IF;
END;
$confere$;
-- <<< PARTE PERFIL_E_CONVITE

SET lock_timeout = '5s';

-- >>> PARTE ROTINAS_NO_RELOGIO | 20261227180000_rotinas_espalhadas_no_relogio.sql | sha256 8d209d91bdccf2271e1bf2b22eb2118ccbbce7716ca6bd8d1dfc2b17d6b1adbe
-- O banco do Zapp caiu por 55 minutos em 22/12: máquina pequena, 60 conexões, e nos minutos 0, 15, 30 e
-- 45 mais de 20 rotinas disparavam no mesmo segundo. Aqui elas se espalham pelo relógio, cinco que não
-- precisam de minuto a minuto passam a cada 5, e uma que chama função inexistente é desligada.
-- Nenhuma rotina é apagada e nenhum comando muda: só o horário e o ligado/desligado.
-- Horários anteriores, para voltar: ao lado de cada linha.
DO $$
DECLARE
  r record;
  v_jobid bigint;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      -- mesma frequência, outro minuto
      ('slamon-monitor',                   '3,18,33,48 * * * *'),   -- */15 * * * *
      ('sla-escalation-5min',              '1-56/5 * * * *'),       -- */5 * * * *
      ('ce35-ops-alertas',                 '6-56/10 * * * *'),      -- */10 * * * *
      ('ia058-alerta-consumo',             '9,24,39,54 * * * *'),   -- */15 * * * *
      ('run_queue_rebalance',              '3-58/5 * * * *'),       -- */5 * * * *
      ('talkx-data-jobs-sync-attrs',       '12,27,42,57 * * * *'),  -- */15 * * * *
      ('sla-mon-servidor',                 '4-59/5 * * * *'),       -- */5 * * * *
      ('close-stale-calls',                '2-57/5 * * * *'),       -- */5 * * * *
      ('auto-close-conversations-trigger', '11,26,41,56 * * * *'),  -- */15 * * * *
      -- de 1 ou 2 minutos para 5
      ('csat-dispatch-tick',               '4-59/5 * * * *'),       -- * * * * *
      ('csat-reply-capture-tick',          '1-56/5 * * * *'),       -- */2 * * * *
      ('promo-tarefas-robos',              '3-58/5 * * * *'),       -- * * * * *
      ('send-scheduled-report-trigger',    '2-57/5 * * * *'),       -- */2 * * * *
      ('expire-stale-agent-presence',      '4-59/5 * * * *')        -- 1-59/2 * * * *
    ) AS t(jobname, schedule)
  LOOP
    SELECT j.jobid INTO v_jobid FROM cron.job j WHERE j.jobname = r.jobname;
    IF v_jobid IS NULL THEN
      RAISE NOTICE 'rotina % não existe neste banco: nada a mudar', r.jobname;
      CONTINUE;
    END IF;
    PERFORM cron.alter_job(v_jobid, schedule := r.schedule);
  END LOOP;

  -- Retoma fluxos de robô parados em "Aguardar", mas a função chatbot-engine ainda não foi publicada
  -- (PR #4011): são 60 chamadas por hora que respondem 404. Religar junto com a publicação dela.
  SELECT j.jobid INTO v_jobid FROM cron.job j WHERE j.jobname = 'chatbot-engine-resume';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.alter_job(v_jobid, active := false);
  END IF;
END
$$;
-- <<< PARTE ROTINAS_NO_RELOGIO

-- >>> PARTE DOCUMENTOS | 20261227130000_whatsapp_media_aceita_documento.sql | sha256 7102f18c55ac9e0503633e27891ccaf5564ed965412beb973ad530a13dd3648a
-- Bucket whatsapp-media volta a aceitar documento (pdf, docx, xlsx, zip, cdr, ai e qualquer outro).
--
-- CAUSA
-- A lista de tipos aceitos do bucket ficou so com image/jpeg, image/png, image/webp, video/mp4,
-- audio/ogg e audio/mpeg. Ela nao veio de nenhuma migration: foi mudada direto na configuracao
-- entre 04/09 e 08/09/2026. Desde entao o Storage recusa todo documento recebido com 415
-- ("mime type application/pdf is not supported") e a mensagem fica so com o link temporario.
-- Nenhum objeto fora desses seis tipos entrou no bucket depois de 04/09/2026.
--
-- O QUE MUDA
-- Qualquer tipo de arquivo, ate 100 MB (o limite de 25 MB veio da 20261010130000; antes dela ja
-- havia documento de 52 MB guardado). O bucket continua privado: quem le continua sendo decidido
-- pelas politicas de storage.objects, que nao mudam.
--
-- Idempotente: se a configuracao ja estiver assim, nao faz nada. Nao toca em nenhum arquivo.
--
-- ROLLBACK (volta a recusar documento)
--   UPDATE storage.buckets
--      SET allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','video/mp4','audio/ogg','audio/mpeg'],
--          file_size_limit = 26214400
--    WHERE id = 'whatsapp-media';

UPDATE storage.buckets
   SET allowed_mime_types = NULL,
       file_size_limit = 104857600
 WHERE id = 'whatsapp-media'
   AND (allowed_mime_types IS NOT NULL OR file_size_limit IS DISTINCT FROM 104857600);

DO $confere$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'whatsapp-media' AND public) THEN
    RAISE EXCEPTION 'whatsapp-media precisa ser privado para aceitar qualquer tipo de arquivo';
  END IF;
END
$confere$;
-- <<< PARTE DOCUMENTOS

-- >>> PARTE COPILOTO_CONVERSA_ABERTA | 20261229085000_copiloto_so_conversa_aberta.sql | sha256 e00367dba9d3ee4ed7c82d16bcd62279dea4a414a185cccedeab3806c64454c3
-- O copiloto so analisa conversa que uma pessoa abriu no dia.
--
-- Causa: cada mensagem recebida agendava uma analise, com ou sem alguem na tela. Em dezembro
-- foram 22 mil chamadas sem nenhuma avaliacao do resultado.
-- Mudanca:
--  * `copilot_sessions` guarda quem abriu a conversa e quando;
--  * a tela avisa a abertura por `copilot_conversa_aberta`, que pede a analise do que chegou
--    enquanto ninguem olhava;
--  * o gatilho de mensagem so agenda se alguem abriu a conversa hoje (America/Sao_Paulo);
--  * a analise fica em nome de quem abriu (`ai_jobs.user_id`), que e quem paga o credito de IA.
-- A capacidade `ai.capability.copilot_live` e o opt-out do vendedor continuam valendo.
-- Rollback: CREATE OR REPLACE do gatilho de antes (20261030200000 e seguintes) e REVOKE EXECUTE em
-- copilot_conversa_aberta. As colunas podem ficar.

ALTER TABLE public.copilot_sessions
  ADD COLUMN IF NOT EXISTS aberta_por uuid,
  ADD COLUMN IF NOT EXISTS aberta_em timestamptz;
COMMENT ON COLUMN public.copilot_sessions.aberta_por IS
  'auth.users.id de quem abriu a conversa por ultimo: dono das analises pedidas.';
COMMENT ON COLUMN public.copilot_sessions.aberta_em IS
  'Ultima abertura da conversa por uma pessoa. Sem abertura no dia, mensagem nova nao gera analise.';

-- O vendedor pode alterar a propria sessao pela API. Estas duas colunas dizem quem paga a analise:
-- so a funcao abaixo as muda. SECURITY INVOKER de proposito, para enxergar o papel de quem chamou.
CREATE OR REPLACE FUNCTION public.copilot_sessions_protege_dono()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.aberta_por := NULL;
      NEW.aberta_em := NULL;
    ELSE
      NEW.aberta_por := OLD.aberta_por;
      NEW.aberta_em := OLD.aberta_em;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.copilot_sessions_protege_dono() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE TRIGGER copilot_sessions_protege_dono_trig
  BEFORE INSERT OR UPDATE ON public.copilot_sessions
  FOR EACH ROW EXECUTE FUNCTION public.copilot_sessions_protege_dono();

-- A tela chama ao abrir a conversa e ao assumi-la. Conversa que estava na fila nao tem sessao (o
-- gatilho so a cria para contato com dono): quem assume ganha a sessao e a analise na hora.
CREATE OR REPLACE FUNCTION public.copilot_conversa_aberta(p_contact_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid     uuid := auth.uid();
  v_sessao  record;
  v_dono    uuid;
  v_ultima  timestamptz;
BEGIN
  IF v_uid IS NULL OR public.is_contact_visible_to_user(p_contact_id, v_uid) IS NOT TRUE THEN
    RAISE EXCEPTION 'sem_acesso_ao_contato' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.feature_flags
              WHERE key = 'ai.capability.copilot_live' AND enabled = false)
     OR EXISTS (SELECT 1 FROM public.copilot_seller_settings s
                 WHERE s.seller_id = v_uid AND s.opted_in = false) THEN
    RETURN 'desligado';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.copilot_sessions WHERE conversation_id = p_contact_id) THEN
    -- Mesmas condicoes do gatilho de mensagem: cliente, com dono, nao excluido.
    SELECT p.user_id INTO v_dono
      FROM public.contacts c JOIN public.profiles p ON p.id = c.assigned_to
     WHERE c.id = p_contact_id AND c.deleted_at IS NULL
       AND NOT coalesce(c.is_lid_legacy, false)
       AND coalesce(c.contact_type, 'cliente') = 'cliente'
       AND NOT EXISTS (SELECT 1 FROM public.copilot_seller_settings s
                        WHERE s.seller_id = p.user_id AND s.opted_in = false);
    SELECT max(m.created_at) INTO v_ultima
      FROM public.messages m WHERE m.contact_id = p_contact_id AND m.sender = 'contact';
    IF v_dono IS NULL OR v_ultima IS NULL THEN
      RETURN 'sem_sessao';
    END IF;
    INSERT INTO public.copilot_sessions (conversation_id, contact_id, profile_id, last_contact_message_at)
    VALUES (p_contact_id, p_contact_id, v_dono, v_ultima)
    ON CONFLICT (conversation_id) DO NOTHING;
  END IF;

  UPDATE public.copilot_sessions
     SET aberta_por = v_uid, aberta_em = now()
   WHERE conversation_id = p_contact_id
  RETURNING id, profile_id, last_contact_message_at, last_processed_message_at INTO v_sessao;
  IF NOT FOUND THEN
    RETURN 'sem_sessao';
  END IF;
  IF v_sessao.last_contact_message_at IS NULL
     OR v_sessao.last_contact_message_at <= coalesce(v_sessao.last_processed_message_at, '-infinity') THEN
    RETURN 'em_dia';
  END IF;

  -- Reabrir varias vezes nao empilha pedido: um por conversa enquanto houver outro esperando.
  IF EXISTS (SELECT 1 FROM public.ai_jobs j
              WHERE j.kind = 'copilot.tick' AND j.status IN ('queued', 'running')
                AND j.payload ->> 'contact_id' = p_contact_id::text) THEN
    RETURN 'ja_pedida';
  END IF;
  INSERT INTO public.ai_jobs (idempotency_key, kind, function_name, user_id, payload, priority, available_at, max_attempts)
  VALUES (
    'copilot.tick:' || p_contact_id::text || ':' || floor(extract(epoch FROM now()) / 4)::bigint::text,
    'copilot.tick', 'copilot-live', v_uid,
    jsonb_build_object('session_id', v_sessao.id, 'contact_id', p_contact_id, 'profile_id', v_sessao.profile_id,
                       'aberta_por', v_uid),
    50, now(), 3)
  ON CONFLICT (idempotency_key) DO NOTHING;
  RETURN 'pedida';
END;
$function$;
REVOKE ALL ON FUNCTION public.copilot_conversa_aberta(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copilot_conversa_aberta(uuid) TO authenticated, service_role;

-- Gatilho: o corpo e o de producao em 27/12/2026; muda o trecho comentado e o dono do pedido.
CREATE OR REPLACE FUNCTION public.enqueue_copilot_tick_on_contact_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_contact  record;
  v_user_id  uuid;
  v_session  uuid;
  v_aberta_por uuid;
  v_aberta_em  timestamptz;
BEGIN
  BEGIN
    IF EXISTS (
      SELECT 1 FROM public.feature_flags
       WHERE key = 'ai.capability.copilot_live' AND enabled = false
    ) THEN
      RETURN NEW;
    END IF;

    SELECT c.id, c.assigned_to, c.deleted_at, c.is_lid_legacy, c.contact_type
      INTO v_contact
      FROM public.contacts c
     WHERE c.id = NEW.contact_id;
    IF NOT FOUND
       OR v_contact.deleted_at IS NOT NULL
       OR coalesce(v_contact.is_lid_legacy, false)
       -- copiloto de VENDAS: só cliente (colaborador, fornecedor, transportadora… ficam fora)
       OR coalesce(v_contact.contact_type, 'cliente') <> 'cliente'
       OR v_contact.assigned_to IS NULL THEN
      RETURN NEW;
    END IF;

    -- contacts.assigned_to guarda profiles.id; as tabelas do copiloto usam auth.users.id.
    SELECT p.user_id INTO v_user_id FROM public.profiles p WHERE p.id = v_contact.assigned_to;
    IF v_user_id IS NULL THEN
      RETURN NEW;
    END IF;

    -- Opt-out do vendedor (CV-116): desligado = nenhuma sessao e nenhum tick de IA.
    IF EXISTS (
      SELECT 1 FROM public.copilot_seller_settings s
       WHERE s.seller_id = v_user_id AND s.opted_in = false
    ) THEN
      RETURN NEW;
    END IF;

    INSERT INTO public.copilot_sessions (conversation_id, contact_id, profile_id, last_contact_message_at)
    VALUES (NEW.contact_id, NEW.contact_id, v_user_id, NEW.created_at)
    ON CONFLICT (conversation_id) DO UPDATE
      SET last_contact_message_at = GREATEST(
            coalesce(public.copilot_sessions.last_contact_message_at, EXCLUDED.last_contact_message_at),
            EXCLUDED.last_contact_message_at),
          profile_id = EXCLUDED.profile_id
    RETURNING id, aberta_por, aberta_em INTO v_session, v_aberta_por, v_aberta_em;

    -- So se analisa conversa que uma pessoa abriu hoje: a analise tem dono, e e dele o credito.
    -- A sessao fica registrada; quem abrir depois pede a analise do que ficou para tras.
    IF v_aberta_por IS NULL
       OR v_aberta_em IS NULL
       OR v_aberta_em < date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo' THEN
      RETURN NEW;
    END IF;

    INSERT INTO public.ai_jobs (idempotency_key, kind, function_name, user_id, payload, priority, available_at, max_attempts)
    VALUES (
      'copilot.tick:' || NEW.contact_id::text || ':' || floor(extract(epoch FROM now()) / 4)::bigint::text,
      'copilot.tick',
      'copilot-live',
      v_aberta_por,
      jsonb_build_object(
        'session_id', v_session,
        'contact_id', NEW.contact_id,
        'profile_id', v_user_id,
        'aberta_por', v_aberta_por,
        'trigger_message_id', NEW.id
      ),
      50,
      now() + interval '4 seconds',
      3
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'copilot tick nao agendado para a mensagem %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.enqueue_copilot_tick_on_contact_message() FROM PUBLIC, anon, authenticated;
-- <<< PARTE COPILOTO_CONVERSA_ABERTA

-- >>> PARTE COPILOTO_TRANSFERENCIA | 20261229085100_copiloto_conversa_transferida.sql | sha256 c0ae09d18a96e019cbdabe590d0c69b85bdf76298b3cb64766be032e315e91b6
-- Conversa transferida: a sessao do copiloto acompanha o novo atendente na hora.
--
-- Causa: a sessao so trocava de atendente na mensagem seguinte e guardava quem a abriu antes. No
-- mesmo dia, a analise dessa mensagem saia em nome de quem ja nao atendia o contato.
-- Mudanca: ao mudar o atendente do contato, a sessao passa para ele. A abertura so continua valendo
-- se foi dele (quem abre da fila e assume); senao, a analise espera ele abrir.
-- Rollback: DROP TRIGGER copilot_sessao_segue_atendente_trig ON public.contacts.

CREATE OR REPLACE FUNCTION public.copilot_sessao_segue_atendente()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_novo uuid;
BEGIN
  BEGIN
    SELECT p.user_id INTO v_novo FROM public.profiles p WHERE p.id = NEW.assigned_to;
    UPDATE public.copilot_sessions s
       SET profile_id = coalesce(v_novo, s.profile_id),
           aberta_por = CASE WHEN s.aberta_por = v_novo THEN s.aberta_por END,
           aberta_em  = CASE WHEN s.aberta_por = v_novo THEN s.aberta_em END
     WHERE s.conversation_id = NEW.id;
  EXCEPTION WHEN OTHERS THEN
    -- O copiloto nunca impede uma transferencia.
    RAISE WARNING 'copiloto: sessao do contato % nao acompanhou a transferencia: %', NEW.id, SQLERRM;
  END;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.copilot_sessao_segue_atendente() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER copilot_sessao_segue_atendente_trig
  AFTER UPDATE OF assigned_to ON public.contacts
  FOR EACH ROW WHEN (NEW.assigned_to IS DISTINCT FROM OLD.assigned_to)
  EXECUTE FUNCTION public.copilot_sessao_segue_atendente();
-- <<< PARTE COPILOTO_TRANSFERENCIA

-- >>> PARTE RANKING | 20261227220000_ranking_resolvidas_por_encerramentos.sql | sha256 db3696c8728e02b54dd284570f9618c333bf29dbbaa5b39b078e81521ad6b00f
-- O ranking mostrava 0 resolvidas: dashboard_leaderboard contava
-- as linhas 'resolution' de agent_achievements, que nada mais grava (ultima em
-- 27/09/2026). A contagem passa a vir de conversation_closures, por closed_by, dentro
-- do periodo, com a mesma regra de warroom_agent_today. XP continua
-- vindo de agent_achievements; assinatura, SECURITY INVOKER, search_path, trava de
-- papel e grants nao mudam (CREATE OR REPLACE preserva a ACL).
--
-- Rollback: reaplicar o CREATE OR REPLACE FUNCTION public.dashboard_leaderboard de
-- 20261003272707_reconcile_local_replay_with_canonical.sql.

CREATE OR REPLACE FUNCTION public.dashboard_leaderboard(p_period text DEFAULT 'week'::text, p_limit integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_since  timestamptz;
  v_result jsonb;
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RETURN '[]'::jsonb;
  END IF;

  v_since := CASE p_period
    WHEN 'today' THEN date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'
    WHEN 'month' THEN (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '29 days') AT TIME ZONE 'America/Sao_Paulo'
    WHEN 'all'   THEN '-infinity'::timestamptz
    ELSE              (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - interval '6 days') AT TIME ZONE 'America/Sao_Paulo'
  END;

  WITH xp_period AS MATERIALIZED (
    SELECT profile_id,
           coalesce(sum(xp_earned), 0) AS xp
    FROM public.agent_achievements
    WHERE earned_at >= v_since
    GROUP BY profile_id
  ),
  resolved_period AS MATERIALIZED (
    -- Mesma regra do dashboard_kpi / warroom_agent_today: DISTINCT contact_id
    -- (reabrir e encerrar de novo nao conta 2x). Encerramento sem autor
    -- (rotina automatica, closed_by NULL) nao conta para ninguem.
    SELECT closed_by AS profile_id, count(DISTINCT contact_id) AS resolved
    FROM public.conversation_closures
    WHERE closed_by IS NOT NULL AND created_at >= v_since
    GROUP BY closed_by
  ),
  messages_period AS MATERIALIZED (
    SELECT agent_id AS profile_id, count(*) AS messages_handled
    FROM public.messages
    WHERE created_at >= v_since AND sender = 'agent' AND agent_id IS NOT NULL
    GROUP BY agent_id
  ),
  response_period AS MATERIALIZED (
    SELECT ct.assigned_to AS profile_id,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (cs.first_response_at - cs.first_message_at))) AS median_response_seconds
    FROM public.conversation_sla cs
    JOIN public.contacts ct ON ct.id = cs.contact_id
    WHERE cs.first_message_at >= v_since AND cs.first_response_at IS NOT NULL AND ct.assigned_to IS NOT NULL
    GROUP BY ct.assigned_to
  ),
  csat_period AS MATERIALIZED (
    SELECT agent_id AS profile_id,
           (count(*) FILTER (WHERE rating >= 4))::numeric / count(*) * 100 AS csat_percent
    FROM public.csat_surveys
    WHERE created_at >= v_since AND agent_id IS NOT NULL
    GROUP BY agent_id
  ),
  ranked AS (
    SELECT
      ast.profile_id,
      p.name,
      p.avatar_url AS avatar,
      p.is_active AS is_online,
      ast.level,
      ast.current_streak AS streak,
      ast.achievements_count,
      coalesce(x.xp, 0) AS xp,
      coalesce(rs.resolved, 0) AS conversations_resolved,
      coalesce(m.messages_handled, 0) AS messages_handled,
      coalesce(round(r.median_response_seconds)::int, 0) AS avg_response_time,
      coalesce(round(c.csat_percent)::int, 0) AS satisfaction
    FROM public.agent_stats ast
    JOIN public.profiles p ON p.id = ast.profile_id
    LEFT JOIN xp_period x ON x.profile_id = ast.profile_id
    LEFT JOIN resolved_period rs ON rs.profile_id = ast.profile_id
    LEFT JOIN messages_period m ON m.profile_id = ast.profile_id
    LEFT JOIN response_period r ON r.profile_id = ast.profile_id
    LEFT JOIN csat_period c ON c.profile_id = ast.profile_id
  )
  SELECT coalesce(jsonb_agg(t), '[]'::jsonb) INTO v_result
  FROM (
    SELECT *, row_number() OVER (ORDER BY xp DESC, conversations_resolved DESC) AS rank
    FROM ranked
    ORDER BY xp DESC, conversations_resolved DESC
    LIMIT p_limit
  ) t;

  RETURN v_result;
END;
$function$;
-- <<< PARTE RANKING

-- >>> PARTE BACKUP_PARADO | 20261227230000_ce35_alerta_backup_wal_e_reincidencia.sql | sha256 5d7a6ac031e64c98948db6de7d0f346bc54c98f78bb7a034fa0dc2202e63e4d8
-- 20261227230000_ce35_alerta_backup_wal_e_reincidencia
--
-- Dois defeitos do monitor operacional C-E35 (20261205200000), medidos no banco oficial
-- em 27/12/2026. So CREATE OR REPLACE: assinatura, SECURITY DEFINER, search_path e grants
-- ficam como estavam.
--
-- 1) `ops_health_snapshot` lia `pg_stat_archiver.archived_time`, coluna que nao existe (o nome
--    e `last_archived_time`). O handler de `undefined_column` engolia o erro, entao
--    `minutos_sem_wal` saia sempre nulo e o alerta de backup parado nunca disparava. O
--    `undefined_column` sai do handler: nome de coluna errado tem de falhar alto.
--
-- 2) `ops_alert_check`, no sinal normalizado, marcava o alerta como lido mas mantinha o
--    `dedupe_key`. O indice unico `ux_warroom_alerts_dedupe_key` nao olha `is_read`, entao a
--    reincidencia caia em `on conflict do nothing`: cada sinal so avisava UMA vez na vida.
--    No banco oficial `ops:conexoes` e `ops:conexao_whatsapp` estavam presos assim. A chave
--    agora e solta (mesma convencao de connection-health-check); as linhas presas sao
--    liberadas pela primeira rodada do cron em que o sinal estiver normal.
--
-- Rollback: reaplicar os dois CREATE OR REPLACE da 20261205200000.

set search_path = public;

create or replace function public.ops_health_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_tamanho_bytes bigint;
  v_max_bytes numeric;
  v_conexoes int;
  v_max_conexoes int;
  v_ultimo_wal timestamptz;
  v_seg_whatsapp int;
begin
  select pg_database_size(current_database()) into v_tamanho_bytes;

  -- Tamanho maximo assumido do plano: sem `pg_database_size` de teto no proprio
  -- Postgres, o limiar e percentual sobre este valor e fica em ops_alert_thresholds.
  -- Teto assumido do banco: 10 GB (o limite e percentual sobre ele).
  v_max_bytes := 10737418240;

  begin
    select count(*) into v_conexoes from pg_stat_activity where backend_type = 'client backend';
    select setting::int into v_max_conexoes from pg_settings where name = 'max_connections';
  exception when insufficient_privilege then
    v_conexoes := null;
    v_max_conexoes := null;
  end;

  begin
    select max(last_archived_time) into v_ultimo_wal from pg_stat_archiver;
  exception when insufficient_privilege or undefined_table then
    v_ultimo_wal := null;
  end;

  begin
    select count(*) into v_seg_whatsapp
      from (
        select status
          from public.connection_health_logs
         where checked_at > now() - interval '60 minutes'
         order by checked_at desc
         limit 3
      ) ultimas
     where ultimas.status in ('disconnected', 'unhealthy', 'error', 'timeout', 'unknown');
  exception when undefined_table then
    v_seg_whatsapp := 0;
  end;

  return jsonb_build_object(
    'disco_bytes',   v_tamanho_bytes,
    'disco_limite',  v_max_bytes,
    'conexoes',      v_conexoes,
    'max_conexoes',  v_max_conexoes,
    'ultimo_wal',    v_ultimo_wal,
    'minutos_sem_wal', case when v_ultimo_wal is null then null
                            else floor(extract(epoch from (now() - v_ultimo_wal)) / 60)::int end,
    'whatsapp_caido', v_seg_whatsapp
  );
end
$fn$;

create or replace function public.ops_alert_check()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_snap jsonb;
  v_criados text[] := array[]::text[];
  v_resolvidos text[] := array[]::text[];
  v_t text;
  v_sinal text;
  v_titulo text;
  v_habilitado boolean;
  v_limiar numeric;
  v_acima boolean;
  v_msg text;
  v_ok text;
  v_gravou int;
  v_fechados int;
begin
  v_snap := public.ops_health_snapshot();

  for v_t, v_sinal, v_titulo in
    select 'disco', 'disco', 'Banco de dados perto do limite de espaco'
    union all select 'conexoes', 'conexoes', 'Conexoes do banco perto do limite'
    union all select 'backup', 'backup', 'Backup do banco (WAL) parado'
    union all select 'whatsapp', 'conexao_whatsapp', 'Conexao de WhatsApp caida sem retorno'
  loop
    select t.habilitado, t.limiar into v_habilitado, v_limiar
      from public.ops_alert_thresholds t where t.sinal = v_sinal;
    if v_habilitado is not true then
      continue;
    end if;
    -- Limiar sem sentido (nulo ou negativo) desliga o sinal: nunca alarma, nunca fecha.
    if v_limiar is null or v_limiar < 0 then
      continue;
    end if;

    v_acima := false;
    v_msg := '';
    if v_t = 'disco' then
      if (v_snap->>'disco_limite')::numeric > 0 then
        v_acima := round((v_snap->>'disco_bytes')::numeric * 100 / (v_snap->>'disco_limite')::numeric, 2) >= v_limiar;
      end if;
      v_msg := format('Uso atual %s MB de %s MB.',
        round((v_snap->>'disco_bytes')::numeric / 1048576),
        round((v_snap->>'disco_limite')::numeric / 1048576));
    elsif v_t = 'conexoes' then
      if (v_snap->>'max_conexoes')::numeric > 0 then
        v_acima := round((v_snap->>'conexoes')::numeric * 100 / (v_snap->>'max_conexoes')::numeric, 2) >= v_limiar;
      end if;
      v_msg := format('%s de %s conexoes em uso.',
        coalesce(v_snap->>'conexoes', '?'), coalesce(v_snap->>'max_conexoes', '?'));
    elsif v_t = 'backup' then
      if v_snap->>'minutos_sem_wal' is not null then
        v_acima := (v_snap->>'minutos_sem_wal')::numeric >= v_limiar;
        v_msg := format('Ultimo WAL arquivado ha %s min.', v_snap->>'minutos_sem_wal');
      else
        -- Sem pg_stat_archiver legivel nao ha como provar atraso: nao alarma.
        v_acima := false;
        v_msg := 'Nenhum WAL arquivado registrado.';
      end if;
    elsif v_t = 'whatsapp' then
      v_acima := (v_snap->>'whatsapp_caido')::numeric >= v_limiar;
      v_msg := format('%s amostras seguidas de conexao caida na ultima hora.', v_snap->>'whatsapp_caido');
    end if;

    v_acima := coalesce(v_acima, false);
    v_ok := 'ops:' || v_sinal;

    if v_acima then
      insert into public.warroom_alerts (alert_type, title, message, source, dedupe_key)
      values ('critical', v_titulo, v_msg, 'ops-monitor', v_ok)
      on conflict (dedupe_key) where dedupe_key is not null do nothing
      returning 1 into v_gravou;
      if v_gravou is not null then
        v_criados := array_append(v_criados, v_sinal);
      end if;
    else
      -- Sinal normalizado: fecha o alerta e solta a chave para a proxima reincidencia ser um
      -- incidente novo. Vale tambem para o alerta que alguem ja marcou como lido: com a chave
      -- presa, o `on conflict do nothing` acima calaria o sinal para sempre.
      with fechados as (
        update public.warroom_alerts
           set is_read = true,
               dedupe_key = null
         where dedupe_key = v_ok
        returning 1
      )
      select count(*) into v_fechados from fechados;
      if v_fechados > 0 then
        v_resolvidos := array_append(v_resolvidos, v_sinal);
      end if;
    end if;
  end loop;

  return jsonb_build_object('criados', to_jsonb(v_criados), 'resolvidos', to_jsonb(v_resolvidos), 'snapshot', v_snap);
end
$fn$;
-- <<< PARTE BACKUP_PARADO

-- >>> PARTE CONQUISTA | 20261227250000_conquista_encerramento_xp_integer.sql | sha256 bd155229e794b854e7426da1417e764776dd6cfe94e372ae05ae482a6bc6c5c5
-- Conquista de encerramento nunca era concedida (bigint x integer).
--
-- DEFEITO: handle_conversation_closure_gamification declara v_resolved bigint, entao
-- LEAST(100, v_resolved) e bigint. public.grant_agent_achievement so existe com
-- p_xp_reward integer e bigint -> integer nao e conversao implicita: a chamada falha com
-- 42883 (function does not exist) e o EXCEPTION do bloco aninhado transforma em WARNING.
-- Nenhuma conquista 'resolution_milestone' (1/10/50/100/500) era gravada.
--
-- CORRECAO: cast ::integer no argumento. Resto do corpo identico ao de 20261013044500;
-- CREATE OR REPLACE preserva dono e ACL.
--
-- SEM RETROATIVO: a migration so redefine a funcao (nao toca dados nem dispara gatilho).
-- Os marcos sao por igualdade (conversations_resolved = 1/10/50/100/500), entao quem ja
-- passou de um marco nao o recebe depois; so o proximo marco alcancado e concedido.
--
-- Rollback: reaplicar a definicao da funcao em
-- 20261013044500_gamification_streak_dias_seguidos.sql.

CREATE OR REPLACE FUNCTION public.handle_conversation_closure_gamification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_resolved  bigint;
  v_day       date;
BEGIN
  -- Para UPDATE: só contar quando closed_by muda de NULL para NOT NULL
  IF TG_OP = 'UPDATE' AND (OLD.closed_by IS NOT NULL OR NEW.closed_by IS NULL) THEN
    RETURN NEW;
  END IF;

  IF NEW.closed_by IS NOT NULL THEN
    INSERT INTO public.agent_stats (
      profile_id, messages_sent, messages_received,
      conversations_resolved, current_streak, best_streak, updated_at
    )
    VALUES (NEW.closed_by, 0, 0, 1, 0, 0, now())
    ON CONFLICT (profile_id) DO UPDATE
    SET conversations_resolved = public.agent_stats.conversations_resolved + 1,
        updated_at              = now()
    RETURNING conversations_resolved INTO v_resolved;

    v_day := (COALESCE(NEW.created_at, now()) AT TIME ZONE 'America/Sao_Paulo')::date;
    PERFORM public.register_agent_active_day(NEW.closed_by, v_day);

    IF v_resolved = ANY (ARRAY[1, 10, 50, 100, 500]) THEN
      -- Bloco aninhado: se a conquista falhar, o dia ativo (e conversations_resolved)
      -- ja gravados ACIMA continuam valendo. Sem isto, o EXCEPTION WHEN OTHERS do
      -- bloco externo desfazia tudo o que a funcao tinha escrito naquele fechamento
      -- (o gancho de streak se perdia junto).
      BEGIN
        PERFORM public.grant_agent_achievement(
          NEW.closed_by,
          'resolution_milestone',
          v_resolved || ' Conversas Encerradas',
          'Você encerrou ' || v_resolved || ' conversas!',
          LEAST(100, v_resolved)::integer
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'gamification achievement error in closure (closure_id=%): % [%]',
          NEW.id, SQLERRM, SQLSTATE;
      END;
    END IF;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Gamificação NUNCA pode reverter fechamento de conversa
  RAISE WARNING 'gamification error in handle_conversation_closure_gamification (closure_id=%): % [%]',
    NEW.id, SQLERRM, SQLSTATE;
  RETURN NEW;
END;
$function$;
-- <<< PARTE CONQUISTA

RESET lock_timeout;
