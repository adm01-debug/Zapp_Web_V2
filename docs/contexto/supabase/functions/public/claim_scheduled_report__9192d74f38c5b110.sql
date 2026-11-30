CREATE OR REPLACE FUNCTION public.claim_scheduled_report(p_config_id uuid, p_occurrence_key text, p_lease_seconds integer DEFAULT 300)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_row public.scheduled_report_configs;
  v_now timestamptz := now();
  v_jwt_role text;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para disparar relatorio agendado.' using errcode = 'insufficient_privilege';
  end if;

  if p_config_id is null or p_occurrence_key is null or length(trim(p_occurrence_key)) = 0 then
    raise exception 'claim_scheduled_report: p_config_id e p_occurrence_key obrigatorios' using errcode = '22023';
  end if;
  if p_lease_seconds is null or p_lease_seconds < 10 or p_lease_seconds > 3600 then
    raise exception 'claim_scheduled_report: p_lease_seconds fora da faixa 10..3600' using errcode = '22023';
  end if;

  select * into v_row
    from public.scheduled_report_configs
   where id = p_config_id
   for update;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'not_found');
  end if;

  if not v_row.is_active then
    return jsonb_build_object('claimed', false, 'reason', 'inactive');
  end if;

  -- Já concluída: o mesmo ciclo não roda duas vezes.
  if v_row.last_occurrence_key = p_occurrence_key then
    return jsonb_build_object('claimed', false, 'reason', 'already_sent');
  end if;

  -- Outra execução está com a chave e o lease ainda vale.
  if v_row.occurrence_key = p_occurrence_key
     and v_row.claimed_until is not null
     and v_row.claimed_until > v_now then
    return jsonb_build_object(
      'claimed', false,
      'reason', 'in_progress',
      'claimed_until', v_row.claimed_until
    );
  end if;

  update public.scheduled_report_configs
     set occurrence_key = p_occurrence_key,
         claimed_at = v_now,
         claimed_until = v_now + make_interval(secs => p_lease_seconds)
   where id = p_config_id;

  return jsonb_build_object('claimed', true, 'occurrence_key', p_occurrence_key);
end;
$function$
