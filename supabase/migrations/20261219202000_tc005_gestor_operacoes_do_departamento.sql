-- TC-005 / F47 — o GESTOR do departamento opera o proprio departamento.
--
-- DEFEITO: o papel de gestor (20261219201000) abria a tela de gestao, mas as RPCs
-- que a tela chama continuavam exigindo admin/supervisor GLOBAL:
--   * set_department_whatsapp_config / get_department_whatsapp_config
--     (20261006213734, guarda public.is_admin_or_supervisor);
--   * create_department_invite (20261108090000, guarda public.is_admin).
-- Resultado: o gestor abria WhatsApp e Convites e recebia not_authorized. Acesso na
-- tela sem acesso no banco e permissao decorativa.
--
-- CORRECAO: as tres funcoes passam a aceitar `public.is_department_manager_or_admin`
-- DO DEPARTAMENTO PEDIDO (a autorizacao continua decidida por UMA funcao do banco;
-- nao existe regra de papel no front). Ampliacao estrita: quem ja podia continua
-- podendo — admin/supervisor global segue autorizado pelo mesmo predicado.
-- Assinaturas, retornos e o registro de auditoria NAO mudam.
--
-- Rollback: reexecutar o corpo original de cada funcao no arquivo que a criou
-- (20261006213734 para as duas de WhatsApp, 20261108090000 para o convite).

CREATE OR REPLACE FUNCTION public.get_department_whatsapp_config(p_department_id uuid)
RETURNS TABLE (mode text, instance_id text, has_api_key boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_department_manager_or_admin(auth.uid(), p_department_id) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT d.whatsapp_mode,
           d.whatsapp_instance_id,
           (NULLIF(d.whatsapp_api_key, '') IS NOT NULL)
    FROM public.departments d
    WHERE d.id = p_department_id;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_config(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_config(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_department_whatsapp_config(
  p_department_id uuid,
  p_whatsapp_mode text,
  p_api_key text DEFAULT NULL::text,
  p_instance_id text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_profile_id   uuid := public.current_profile_id();
  v_has_api_key  boolean;
BEGIN
  IF NOT public.is_department_manager_or_admin(auth.uid(), p_department_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;
  IF p_whatsapp_mode NOT IN ('none','evolution','official') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_mode');
  END IF;
  UPDATE public.departments
  SET
    whatsapp_mode        = p_whatsapp_mode,
    whatsapp_api_key     = COALESCE(p_api_key, whatsapp_api_key),
    whatsapp_instance_id = COALESCE(p_instance_id, whatsapp_instance_id),
    updated_at           = now()
  WHERE id = p_department_id
  RETURNING (NULLIF(whatsapp_api_key, '') IS NOT NULL) INTO v_has_api_key;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'department_not_found');
  END IF;
  INSERT INTO public.department_audit_logs(department_id, action, profile_id, details)
  VALUES (
    p_department_id,
    'whatsapp_updated',
    v_profile_id,
    jsonb_build_object('mode', p_whatsapp_mode, 'instance_id', p_instance_id, 'has_api_key', v_has_api_key)
  );
  RETURN jsonb_build_object('ok', true);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.set_department_whatsapp_config(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_department_whatsapp_config(uuid, text, text, text) TO authenticated;

-- Convite: mesma assinatura e mesmo corpo da 20261108090000; so a guarda muda.
CREATE OR REPLACE FUNCTION public.create_department_invite(p_department_id uuid, p_max_uses integer DEFAULT 1, p_expires_hours integer DEFAULT 72)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
declare
  v_profile_id uuid;
  v_code       text;
  v_invite_id  uuid;
  v_attempt    integer;
begin
  v_profile_id := public.current_profile_id();
  if v_profile_id is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  -- AMPLIACAO: antes so admin global; agora admin global OU gestor DESTE departamento.
  if not public.is_department_manager_or_admin(auth.uid(), p_department_id) then
    return jsonb_build_object('ok', false, 'error', 'not_authorized');
  end if;
  for v_attempt in 1..5 loop
    v_code := upper(substr(translate(encode(gen_random_bytes(16), 'base64'), '+/=', ''), 1, 8));
    begin
      insert into public.department_invitations(
        department_id, code, max_uses, expires_at, created_by, status
      ) values (
        p_department_id,
        v_code,
        greatest(1, p_max_uses),
        now() + (greatest(1, p_expires_hours) || ' hours')::interval,
        v_profile_id,
        'pending'
      )
      returning id into v_invite_id;
      exit;
    exception when unique_violation then
      v_invite_id := null;
    end;
  end loop;
  if v_invite_id is null then
    return jsonb_build_object('ok', false, 'error', 'code_generation_failed');
  end if;
  insert into public.department_audit_logs(department_id, action, profile_id, details)
  values (
    p_department_id,
    'invite_created',
    v_profile_id,
    jsonb_build_object('invite_id', v_invite_id, 'max_uses', greatest(1, p_max_uses))
  );
  return jsonb_build_object('ok', true, 'invite_id', v_invite_id, 'code', v_code);
end;
$function$;
