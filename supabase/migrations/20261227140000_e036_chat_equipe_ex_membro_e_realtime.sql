-- E036 — chat de equipe: ex-membro nao altera mais e as exclusoes chegam ao vivo.
--
-- Problema (plano de pendencias, E036):
--   * UPDATE de `team_messages` exigia so `sender_id` (20260928480000:12) — quem saiu do time
--     continuava editando a propria mensagem na conversa de onde foi removido.
--   * DELETE fisico ja nao existe (20261227110000 revoga DELETE e soft_delete_team_message
--     congela a versao), mas o soft delete tambem so olhava a autoria.
--   * `team_message_reactions` nao estava na publicacao `supabase_realtime` — curtir/descurtir
--     nao aparecia na outra sessao sem recarregar.
--   * `team_messages` voltou para REPLICA IDENTITY DEFAULT (20260929410000) e a reacao nao tem
--     a identidade completa, entao UPDATE/DELETE chegam sem a chave antiga no payload.
--
-- Regra nova: participa do grupo quem tem linha em `team_conversation_members`. Editar/apagar a
-- propria mensagem e reagir exigem participacao ativa — nao basta ser o autor. Admin e supervisor
-- continuam com o poder de moderacao (apagar mensagem de terceiro pela RPC e remover reacao alheia).
--
-- Rollback: recriar as policies como estavam (ver blocos abaixo) e
--   ALTER PUBLICATION supabase_realtime DROP TABLE public.team_message_reactions;
--   ALTER TABLE public.team_messages REPLICA IDENTITY DEFAULT;
--   ALTER TABLE public.team_message_reactions REPLICA IDENTITY DEFAULT;
--
-- Sem BEGIN/COMMIT: o gateway aplica a migration numa unica transacao.

-- 1) Edicao da propria mensagem exige participacao ativa (dono ou moderacao segue igual).
DROP POLICY IF EXISTS "team_messages_update_own" ON public.team_messages;

CREATE POLICY "team_messages_update_own" ON public.team_messages
  FOR UPDATE TO authenticated
  USING (
    sender_id = public.current_profile_id()
    AND public.is_team_conversation_member(auth.uid(), conversation_id)
  )
  WITH CHECK (
    sender_id = public.current_profile_id()
    AND public.is_team_conversation_member(auth.uid(), conversation_id)
  );

-- 2) Reagir/desreagir exige participacao ativa na conversa da mensagem.
DROP POLICY IF EXISTS reactions_insert ON public.team_message_reactions;
DROP POLICY IF EXISTS team_message_reactions_insert ON public.team_message_reactions;
DROP POLICY IF EXISTS reactions_delete ON public.team_message_reactions;

CREATE POLICY team_message_reactions_insert ON public.team_message_reactions
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
       WHERE p.id = team_message_reactions.profile_id
         AND p.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.team_messages tm
       WHERE tm.id = team_message_reactions.message_id
         AND public.is_team_conversation_member(auth.uid(), tm.conversation_id)
    )
  );

CREATE POLICY reactions_delete ON public.team_message_reactions
  FOR DELETE TO authenticated
  USING (
    profile_id = public.current_profile_id()
    AND (
      public.is_admin_or_supervisor(auth.uid())
      OR EXISTS (
      SELECT 1 FROM public.team_messages tm
       WHERE tm.id = team_message_reactions.message_id
         AND public.is_team_conversation_member(auth.uid(), tm.conversation_id)
      )
    )
  );

-- 3) Reacao enxerga a conversa so de quem participa (moderacao continua vendo tudo).
DROP POLICY IF EXISTS reactions_select ON public.team_message_reactions;

CREATE POLICY reactions_select ON public.team_message_reactions
  FOR SELECT TO authenticated
  USING (
    public.is_admin_or_supervisor(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.team_messages tm
       WHERE tm.id = team_message_reactions.message_id
         AND public.is_team_conversation_member(auth.uid(), tm.conversation_id)
    )
  );

-- 4) Exclusao/edicao ao vivo: payload com a chave antiga completa.
ALTER TABLE public.team_messages REPLICA IDENTITY FULL;
ALTER TABLE public.team_message_reactions REPLICA IDENTITY FULL;

-- 5) A reacao passa a ser transmitida pelo Realtime.
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.team_message_reactions;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END;
$$;

-- 6) A RPC de apagar mensagem passa a exigir participacao ativa (moderacao preservada).
CREATE OR REPLACE FUNCTION public.soft_delete_team_message(p_message_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_row public.team_messages%ROWTYPE;
  v_moderador boolean := public.is_admin_or_supervisor(auth.uid());
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_row FROM public.team_messages WHERE id = p_message_id FOR UPDATE;
  -- Mensagem alheia responde igual a inexistente.
  IF NOT FOUND OR (v_row.sender_id IS DISTINCT FROM v_profile_id AND NOT v_moderador) THEN
    RAISE EXCEPTION 'not_found_or_not_author' USING ERRCODE = '42501';
  END IF;

  -- E036: quem saiu do grupo nao apaga mais nada ali; a moderacao segue podendo.
  IF NOT v_moderador
     AND NOT public.is_team_conversation_member(auth.uid(), v_row.conversation_id) THEN
    RAISE EXCEPTION 'not_member' USING ERRCODE = '42501';
  END IF;

  IF v_row.deleted_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already_deleted', true, 'message_id', p_message_id);
  END IF;

  INSERT INTO public.team_messages_apagadas (
    message_id, conversation_id, sender_id, content, message_type,
    media_url, media_type, media_bucket, media_path, deleted_by
  ) VALUES (
    v_row.id, v_row.conversation_id, v_row.sender_id, v_row.content, v_row.message_type,
    v_row.media_url, v_row.media_type, v_row.media_bucket, v_row.media_path, v_profile_id
  );

  UPDATE public.team_messages
     SET deleted_at = now(), deleted_by = v_profile_id,
         content = 'Mensagem apagada', message_type = 'text',
         media_url = NULL, media_type = NULL, media_bucket = NULL, media_path = NULL
   WHERE id = p_message_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'team_message_soft_deleted', 'team_messages', p_message_id,
          jsonb_build_object('conversation_id', v_row.conversation_id,
                             'message_type', v_row.message_type,
                             'moderacao'::text, v_moderador));

  RETURN jsonb_build_object('ok', true, 'already_deleted', false, 'message_id', p_message_id);
END;
$f$;

REVOKE ALL ON FUNCTION public.soft_delete_team_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_team_message(uuid) TO authenticated;