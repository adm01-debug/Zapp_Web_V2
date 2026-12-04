CREATE OR REPLACE FUNCTION public.backoff_scheduled_report(p_config_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
  v_failures integer;
  v_minutes integer;
  v_next timestamptz;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para reagendar relatorio.' using errcode = 'insufficient_privilege';
  end if;

  select consecutive_failures into v_failures
    from public.scheduled_report_configs
   where id = p_config_id
   for update;

  if not found then
    return null;
  end if;

  -- 2, 4, 8, 16 minutos... com teto de 30: a falha nunca vira tempestade.
  v_minutes := least(30, (2 ^ least(greatest(v_failures, 1), 5))::integer);
  v_next := now() + make_interval(mins => v_minutes);

  update public.scheduled_report_configs
     set next_send_at = v_next
   where id = p_config_id;

  return v_next;
end;
$function$
