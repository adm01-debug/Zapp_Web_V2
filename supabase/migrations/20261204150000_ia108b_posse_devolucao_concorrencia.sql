-- IA-108b — dois defeitos nas RPCs de posse/devolução da conversa, lidos em
-- 06/12/2026 com pg_get_functiondef no banco oficial. Esta migration reemite as
-- duas funções IDÊNTICAS na assinatura, no retorno e nas permissões; muda só o
-- que está descrito abaixo.
--
-- 1) public.release_conversation_ownership(uuid) é SECURITY DEFINER com EXECUTE
--    para `authenticated` e não checava quem chamava: qualquer usuário logado
--    liberava a posse de QUALQUER conversa, inclusive de contato que ele não
--    pode ver. A irmã public.hold_conversation(uuid, integer), criada na mesma
--    20261129162000, já exige auth.uid() e is_contact_visible_to_user. Aqui a
--    release ganha as mesmas duas checagens, com o mesmo errcode 42501.
--    O único chamador dentro do banco é return_conversation_to_queue, que já
--    exige fila ativa do usuário — a checagem passa para ele.
--
-- 2) public.return_conversation_to_queue(uuid, text) chamava
--    `PERFORM public.release_conversation_ownership(p_contact_id)` ENTRE o
--    UPDATE condicional e o `IF NOT FOUND THEN RAISE 'concurrent_update'`.
--    PERFORM de função escalar devolve uma linha e sobrescreve FOUND com true,
--    então o compare-and-set virava código morto: com outro atendente tomando a
--    conversa no meio, o UPDATE casava 0 linhas e a RPC ainda respondia
--    ok=true. O PERFORM passa para DEPOIS do guard — a posse é liberada só
--    quando a devolução realmente gravou.
--
-- Contrato em scripts/db-audit/ia108b-posse-devolucao.test.sh (Postgres
-- descartável): prova os dois defeitos nas funções antigas e a correção nesta.

create or replace function public.release_conversation_ownership(p_contact_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_conn uuid;
begin
  if v_uid is null then
    raise exception 'release_conversation_ownership: sem usuário autenticado' using errcode = '42501';
  end if;
  if not public.is_contact_visible_to_user(p_contact_id, v_uid) then
    raise exception 'release_conversation_ownership: contato fora do escopo do usuário' using errcode = '42501';
  end if;

  select whatsapp_connection_id into v_conn from public.contacts where id = p_contact_id;
  if v_conn is null then
    return false;
  end if;

  update public.conversation_ownership
     set held_until = now(), updated_at = now()
   where contact_id = p_contact_id
     and whatsapp_connection_id = v_conn;

  return found;
end;
$$;

revoke all on function public.release_conversation_ownership(uuid) from public, anon;
grant execute on function public.release_conversation_ownership(uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.return_conversation_to_queue(p_contact_id uuid, p_reason text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $f$
DECLARE
  v_user_id    uuid := auth.uid();
  v_profile_id uuid;
  v_contact    record;
  v_expected   uuid;
  v_is_admin   boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  v_profile_id := public.get_profile_id_for_user(v_user_id);
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = '42501';
  END IF;

  v_is_admin := public.is_admin_or_supervisor(v_user_id);

  SELECT id, assigned_to, queue_id, conversation_status
    INTO v_contact
    FROM public.contacts
   WHERE id = p_contact_id;

  IF v_contact.id IS NULL THEN
    RAISE EXCEPTION 'contact_not_found' USING ERRCODE = 'P0001';
  END IF;

  IF v_contact.conversation_status IN ('resolved', 'archived') THEN
    RAISE EXCEPTION 'conversation_not_active' USING ERRCODE = 'P0001';
  END IF;

  -- Devolver a fila tambem e restrito a fila: nem admin/supervisor atua fora
  -- das suas filas, e contato sem fila nao pode ser devolvido "a fila".
  IF v_contact.queue_id IS NULL
     OR NOT EXISTS (
       SELECT 1
         FROM public.queue_members qm
        WHERE qm.queue_id = v_contact.queue_id
          AND qm.profile_id = v_profile_id
          AND qm.is_active IS TRUE
     ) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  -- Idempotente para usuario autorizado da fila: sem responsavel, ja esta na fila.
  IF v_contact.assigned_to IS NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'contact_id', p_contact_id,
      'assigned_to', NULL,
      'queue_id', v_contact.queue_id,
      'conversation_status', v_contact.conversation_status
    );
  END IF;

  -- So o responsavel atual ou admin/supervisor (ja validado na fila) devolvem a fila.
  IF v_contact.assigned_to <> v_profile_id AND NOT v_is_admin THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  v_expected := v_contact.assigned_to;

  UPDATE public.contacts
     SET assigned_to = NULL,
         conversation_status = 'waiting',
         conversation_status_changed_at = now()
   WHERE id = p_contact_id
     AND assigned_to = v_expected;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'concurrent_update' USING ERRCODE = 'P0001';
  END IF;

  -- IA-108 — devolver à fila libera a posse: o bot L1 volta a poder responder.
  -- IA-108b — depois do guard: PERFORM sobrescreve FOUND e matava o
  -- compare-and-set acima.
  PERFORM public.release_conversation_ownership(p_contact_id);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_user_id,
    'conversation_returned_to_queue',
    'contact',
    p_contact_id,
    jsonb_build_object(
      'queue_id', v_contact.queue_id,
      'previous_assigned_to', v_expected,
      'reason', p_reason,
      'previous_status', v_contact.conversation_status,
      'status', 'waiting'
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'contact_id', p_contact_id,
    'assigned_to', NULL,
    'queue_id', v_contact.queue_id,
    'conversation_status', 'waiting'
  );
END;
$f$;

REVOKE EXECUTE ON FUNCTION public.return_conversation_to_queue(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.return_conversation_to_queue(uuid, text) TO authenticated;
