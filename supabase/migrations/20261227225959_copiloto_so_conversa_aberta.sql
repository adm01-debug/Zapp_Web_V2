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
