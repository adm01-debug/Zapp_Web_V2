CREATE OR REPLACE FUNCTION public.release_scheduled_report_claim(p_config_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para liberar relatorio agendado.' using errcode = 'insufficient_privilege';
  end if;

  update public.scheduled_report_configs
     set occurrence_key = null,
         claimed_at = null,
         claimed_until = null
   where id = p_config_id;

  return jsonb_build_object('released', found);
end;
$function$
