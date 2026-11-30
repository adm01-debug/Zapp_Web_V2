-- IA-108 — "Assumir" e "Devolver à fila" passam a registrar a posse da conversa.
--
-- As duas RPCs abaixo foram entregues em 20261011094027 e são a porta de
-- ASSUMIR/DEVOLVER do produto (autorização por fila, auditoria em audit_logs,
-- compare-and-set). Nenhuma delas avisava o bot L1: o atendente assumia pela
-- tela e o bot continuava respondendo. Esta migration reemite as duas,
-- IDÊNTICAS na assinatura, no retorno, nas permissões e nas validações,
-- acrescentando apenas o registro em `conversation_ownership` (20261129160000):
--   - assume_conversation        → posse 'agent' por 30 min (hold_conversation);
--   - return_conversation_to_queue → posse liberada (release_conversation_ownership).
--
-- As RPCs de posse recebem o contato e leem a conexão sozinhas, para as duas
-- funções originais não precisarem mudar de assinatura nem de contrato.

create or replace function public.hold_conversation(p_contact_id uuid, p_minutes integer default 30)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
  v_conn uuid;
  v_until timestamptz;
begin
  if v_uid is null then
    raise exception 'hold_conversation: sem usuário autenticado' using errcode = '42501';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 720 then
    raise exception 'hold_conversation: p_minutes fora de 1..720' using errcode = '22023';
  end if;
  if not public.is_contact_visible_to_user(p_contact_id, v_uid) then
    raise exception 'hold_conversation: contato fora do escopo do usuário' using errcode = '42501';
  end if;

  v_profile := public.get_profile_id_for_user(v_uid);
  if v_profile is null then
    raise exception 'hold_conversation: perfil não encontrado' using errcode = '42501';
  end if;

  select whatsapp_connection_id into v_conn from public.contacts where id = p_contact_id;
  if v_conn is null then
    return null;
  end if;

  v_until := now() + make_interval(mins => p_minutes);

  insert into public.conversation_ownership
    (contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
  values (p_contact_id, v_conn, 'agent', v_profile, v_until, now())
  on conflict (contact_id, whatsapp_connection_id) do update
    set owner_kind = 'agent',
        owner_user_id = excluded.owner_user_id,
        held_until = excluded.held_until,
        updated_at = now();

  return v_until;
end;
$$;

create or replace function public.release_conversation_ownership(p_contact_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_conn uuid;
begin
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

revoke all on function public.hold_conversation(uuid, integer) from public, anon;
grant execute on function public.hold_conversation(uuid, integer) to authenticated, service_role;
revoke all on function public.release_conversation_ownership(uuid) from public, anon;
grant execute on function public.release_conversation_ownership(uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assume_conversation(p_contact_id uuid)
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

  -- Assumir conversa resolved reabre o atendimento; archived continua bloqueado.
  IF v_contact.conversation_status = 'archived' THEN
    RAISE EXCEPTION 'conversation_not_active' USING ERRCODE = 'P0001';
  END IF;

  -- Quem pode assumir: qualquer papel precisa pertencer ativamente a fila do contato.
  -- Admin/supervisor podem tomar por cima, mas nao fora das suas filas nem sem fila.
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

  -- Ja tem responsavel e nao sou eu: so admin/supervisor assume por cima.
  v_expected := v_contact.assigned_to;
  IF v_expected IS NOT NULL AND v_expected <> v_profile_id AND NOT v_is_admin THEN
    RAISE EXCEPTION 'already_assigned' USING ERRCODE = 'P0001';
  END IF;

  -- Concorrencia otimista: so grava se o responsavel ainda for o que li.
  UPDATE public.contacts
     SET assigned_to = v_profile_id,
         conversation_status = 'open',
         conversation_status_changed_at = now()
   WHERE id = p_contact_id
     AND assigned_to IS NOT DISTINCT FROM v_expected;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'concurrent_assignment' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_user_id,
    'conversation_assumed',
    'contact',
    p_contact_id,
    jsonb_build_object(
      'queue_id', v_contact.queue_id,
      'previous_assigned_to', v_expected,
      'assigned_to', v_profile_id,
      'previous_status', v_contact.conversation_status,
      'status', 'open'
    )
  );

  -- IA-108 — registra a posse junto com a atribuição. Sem isso o bot L1 não
  -- sabia que um humano assumiu e respondia por cima da conversa.
  PERFORM public.hold_conversation(p_contact_id, 30);

  RETURN jsonb_build_object(
    'ok', true,
    'contact_id', p_contact_id,
    'assigned_to', v_profile_id,
    'queue_id', v_contact.queue_id,
    'conversation_status', 'open'
  );
END;
$f$;

CREATE OR REPLACE FUNCTION public.return_conversation_to_queue(p_contact_id uuid, p_reason text DEFAULT NULL)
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

  -- IA-108 — devolver à fila libera a posse: o bot L1 volta a poder responder.
  PERFORM public.release_conversation_ownership(p_contact_id);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'concurrent_update' USING ERRCODE = 'P0001';
  END IF;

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

REVOKE EXECUTE ON FUNCTION public.assume_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assume_conversation(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.return_conversation_to_queue(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.return_conversation_to_queue(uuid, text) TO authenticated;
