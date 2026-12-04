CREATE OR REPLACE FUNCTION public.record_scheduled_report_attempt(p_config_id uuid, p_occurrence_key text, p_status text, p_delivered integer DEFAULT 0, p_total integer DEFAULT 0, p_failed integer DEFAULT 0, p_http_status integer DEFAULT NULL::integer, p_error text DEFAULT NULL::text, p_advance_occurrence boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
  v_attempt_id uuid;
  v_success boolean := p_status IN ('sent', 'duplicate');
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para registrar envio de relatorio.' using errcode = 'insufficient_privilege';
  end if;

  if p_config_id is null or p_occurrence_key is null then
    raise exception 'record_scheduled_report_attempt: p_config_id e p_occurrence_key obrigatorios' using errcode = '22023';
  end if;
  if p_status not in ('sent', 'partial', 'failed', 'duplicate') then
    raise exception 'record_scheduled_report_attempt: p_status invalido (%)', p_status using errcode = '22023';
  end if;

  insert into public.scheduled_report_attempts (
    config_id, occurrence_key, status, delivered, total, failed, http_status, error
  ) values (
    p_config_id, p_occurrence_key, p_status,
    coalesce(p_delivered, 0), coalesce(p_total, 0), coalesce(p_failed, 0),
    p_http_status, left(nullif(p_error, ''), 500)
  )
  returning id into v_attempt_id;

  update public.scheduled_report_configs
     set last_attempt_at = now(),
         last_attempt_status = p_status,
         last_attempt_error = left(nullif(p_error, ''), 500),
         consecutive_failures = case when v_success then 0 else consecutive_failures + 1 end,
         occurrence_key = case when p_advance_occurrence then null else occurrence_key end,
         claimed_at = case when p_advance_occurrence then null else claimed_at end,
         claimed_until = case when p_advance_occurrence then null else claimed_until end,
         last_occurrence_key = case when p_advance_occurrence then p_occurrence_key else last_occurrence_key end
   where id = p_config_id;

  return jsonb_build_object('attempt_id', v_attempt_id, 'status', p_status, 'success', v_success);
end;
$function$
