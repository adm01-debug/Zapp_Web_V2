-- ZAPP-21 (auditoria de saida de informacao, secao 2.7): a exclusao de mensagem do chat
-- interno passa a ser "mensagem apagada", nunca `DELETE`.
--
-- Antes: `useDeleteTeamMessage` chamava `team_messages.delete()`; nao existe policy de
-- DELETE na tabela no estado final das migrations, entao a exclusao falhava em silencio e
-- o texto original ficava no banco sem ninguem saber.
-- Depois: a linha continua, com `deleted_at`/`deleted_by`, o conteudo e a midia preservados
-- para auditoria, e a RPC de pagina devolve o registro como "mensagem apagada".
-- Nada e apagado de verdade: nem linha, nem objeto do storage.

-- 1. Marcacao de mensagem apagada ---------------------------------------------------------
ALTER TABLE public.team_messages
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.team_messages.deleted_at IS
  'ZAPP-21: quando o autor apagou a mensagem. A linha e o conteudo ficam para auditoria.';
COMMENT ON COLUMN public.team_messages.deleted_by IS
  'ZAPP-21: quem apagou (sempre o autor, por policy).';

CREATE INDEX IF NOT EXISTS idx_team_messages_conversation_ativas
  ON public.team_messages (conversation_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- 2. UPDATE do autor: so pela RPC abaixo -----------------------------------------------
-- A marca de "apagada" nao pode ser escrita direto pela API: quem manda e
-- `soft_delete_team_message`, que checa autoria, congela o conteudo e registra auditoria.
CREATE OR REPLACE FUNCTION public.team_messages_guard_soft_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
BEGIN
  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by THEN
    IF current_setting('zapp.soft_delete_team_message', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'soft_delete_only_via_rpc' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$f$;

REVOKE ALL ON FUNCTION public.team_messages_guard_soft_delete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_team_messages_guard_soft_delete ON public.team_messages;
CREATE TRIGGER trg_team_messages_guard_soft_delete
  BEFORE UPDATE OF deleted_at, deleted_by ON public.team_messages
  FOR EACH ROW EXECUTE FUNCTION public.team_messages_guard_soft_delete();

-- 3. RPC unica de exclusao logica -------------------------------------------------------
CREATE OR REPLACE FUNCTION public.soft_delete_team_message(p_message_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_row        public.team_messages%ROWTYPE;
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_row FROM public.team_messages WHERE id = p_message_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;

  IF v_row.sender_id <> v_profile_id THEN
    RAISE EXCEPTION 'not_author' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.team_conversation_members tcm
     WHERE tcm.conversation_id = v_row.conversation_id AND tcm.profile_id = v_profile_id
  ) THEN
    RAISE EXCEPTION 'not_member';
  END IF;

  IF v_row.deleted_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already_deleted', true, 'message_id', p_message_id);
  END IF;

  -- O conteudo e a midia ficam como estao: a auditoria precisa do que foi enviado.
  PERFORM set_config('zapp.soft_delete_team_message', 'on', true);
  UPDATE public.team_messages
     SET deleted_at = now(),
         deleted_by = v_profile_id
   WHERE id = p_message_id;
  PERFORM set_config('zapp.soft_delete_team_message', 'off', true);

  -- entity_id e uuid em audit_logs; p_message_id ja e uuid.
  BEGIN
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
    VALUES (v_profile_id, 'team_message_soft_deleted', 'team_messages', p_message_id,
            jsonb_build_object(
              'conversation_id', v_row.conversation_id,
              'sender_id', v_row.sender_id,
              'message_type', v_row.message_type,
              'had_media', (v_row.media_url IS NOT NULL OR v_row.media_path IS NOT NULL)
            ));
  EXCEPTION WHEN others THEN
    -- A marca de apagada ja foi gravada: falha na trilha nao desfaz a exclusao logica,
    -- mas tambem nao pode ficar muda para quem for auditar.
    RAISE WARNING 'audit_logs falhou em soft_delete_team_message %: %', p_message_id, SQLERRM;
  END;

  RETURN jsonb_build_object('ok', true, 'already_deleted', false, 'message_id', p_message_id);
END;
$f$;

REVOKE ALL ON FUNCTION public.soft_delete_team_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_team_message(uuid) TO authenticated;

-- 4. Pagina da conversa: a mensagem apagada aparece como "mensagem apagada" ---------------
-- ZAPP-21: a coluna deleted_at entra no RETURNS TABLE, e CREATE OR REPLACE nao muda tipo
-- de retorno (ERROR 42P13). A funcao precisa cair antes de ser recriada.
DROP FUNCTION IF EXISTS public.get_team_messages_page(uuid, uuid, integer);
CREATE OR REPLACE FUNCTION public.get_team_messages_page(p_conversation_id uuid, p_before_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, conversation_id uuid, sender_id uuid, content text, message_type text, reply_to_id uuid, media_url text, media_type text, media_bucket text, media_path text, is_edited boolean, created_at timestamp with time zone, updated_at timestamp with time zone, sender_name text, sender_avatar text, deleted_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_before_at  timestamptz;
  v_before_id  uuid;
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  IF p_limit IS NULL OR p_limit <= 0 THEN
    RAISE EXCEPTION 'invalid_limit';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.team_conversation_members tcm
     WHERE tcm.conversation_id = p_conversation_id AND tcm.profile_id = v_profile_id
  ) THEN
    RAISE EXCEPTION 'not_member';
  END IF;

  IF p_before_id IS NOT NULL THEN
    SELECT tm.created_at, tm.id INTO v_before_at, v_before_id
      FROM public.team_messages tm WHERE tm.id = p_before_id;
  END IF;

  RETURN QUERY
  SELECT
    m.id, m.conversation_id, m.sender_id,
    -- A marca textual evita que o cliente receba midia de mensagem apagada.
    CASE WHEN m.deleted_at IS NOT NULL THEN 'Mensagem apagada' ELSE m.content END,
    m.message_type, m.reply_to_id,
    CASE WHEN m.deleted_at IS NOT NULL THEN NULL ELSE m.media_url END,
    CASE WHEN m.deleted_at IS NOT NULL THEN NULL ELSE m.media_type END,
    CASE WHEN m.deleted_at IS NOT NULL THEN NULL ELSE m.media_bucket END,
    CASE WHEN m.deleted_at IS NOT NULL THEN NULL ELSE m.media_path END,
    m.is_edited, m.created_at, m.updated_at,
    p.name, p.avatar_url,
    m.deleted_at
  FROM public.team_messages m
  LEFT JOIN public.profiles p ON p.id = m.sender_id
  WHERE m.conversation_id = p_conversation_id
    AND (
      v_before_at IS NULL
      OR m.created_at < v_before_at
      OR (m.created_at = v_before_at AND m.id < v_before_id)
    )
  ORDER BY m.created_at DESC, m.id DESC
  LIMIT LEAST(p_limit, 200);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_team_messages_page(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_messages_page(uuid, uuid, integer) TO authenticated;

-- 5. Previa da conversa e inbox do chat interno: "Mensagem apagada" no lugar do texto ---
-- (os corpos abaixo sao os que estao em producao; muda so o `content` da ultima mensagem)
CREATE OR REPLACE FUNCTION public.get_team_conversation_previews()
 RETURNS TABLE(conversation_id uuid, last_message_id uuid, last_message_content text, last_message_type text, last_message_sender_id uuid, last_message_created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    tc.id AS conversation_id,
    lm.id AS last_message_id,
    CASE WHEN lm.deleted_at IS NOT NULL THEN 'Mensagem apagada' ELSE lm.content END AS last_message_content,
    lm.message_type AS last_message_type,
    lm.sender_id AS last_message_sender_id,
    lm.created_at AS last_message_created_at
  FROM public.team_conversations tc
  JOIN public.team_conversation_members mem
    ON mem.conversation_id = tc.id
   AND mem.profile_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
  LEFT JOIN LATERAL (
    SELECT id, content, message_type, sender_id, created_at, deleted_at
    FROM public.team_messages
    WHERE conversation_id = tc.id
    ORDER BY created_at DESC
    LIMIT 1
  ) lm ON true;
$function$;

CREATE OR REPLACE FUNCTION public.get_team_inbox()
 RETURNS TABLE(conversation_id uuid, conversation_type text, conversation_name text, department_id uuid, last_message_at timestamp with time zone, last_message_text text, last_sender_id uuid, unread_count bigint, is_muted boolean, member_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.type,
    c.name,
    c.department_id,
    c.updated_at,
    CASE WHEN lm.deleted_at IS NOT NULL THEN 'Mensagem apagada' ELSE lm.content END,
    lm.sender_id,
    COALESCE(unread.cnt, 0)::bigint,
    COALESCE(m.is_muted, false),
    COALESCE(mc.cnt, 0)::bigint
  FROM public.team_conversations c
  JOIN public.team_conversation_members m
    ON m.conversation_id = c.id AND m.profile_id = v_profile_id
  LEFT JOIN LATERAL (
    SELECT msg.content, msg.sender_id, msg.deleted_at
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
     ORDER BY msg.created_at DESC
     LIMIT 1
  ) lm ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
       AND msg.sender_id <> v_profile_id
       AND NOT EXISTS (
         SELECT 1 FROM public.team_message_receipts r
          WHERE r.message_id = msg.id
            AND r.profile_id = v_profile_id
            AND r.status = 'read'
       )
  ) unread ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_conversation_members mc2
     WHERE mc2.conversation_id = c.id
  ) mc ON true
  ORDER BY c.updated_at DESC NULLS LAST;
END;
$function$;
