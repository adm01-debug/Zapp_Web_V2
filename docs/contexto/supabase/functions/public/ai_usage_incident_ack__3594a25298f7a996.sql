CREATE OR REPLACE FUNCTION public.ai_usage_incident_ack(p_incident_id uuid, p_motivo text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row public.ai_usage_incidents;
begin
  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'ai_usage_incident_ack: sem permissao' using errcode = '42501';
  end if;
  update public.ai_usage_incidents
     set status = 'reconhecido',
         reconhecido_por = auth.uid(),
         reconhecido_em = now(),
         detalhe = coalesce(detalhe, '{}'::jsonb)
                   || case when p_motivo is null then '{}'::jsonb
                           else jsonb_build_object('reconhecimento', p_motivo) end
   where id = p_incident_id
     and status <> 'resolvido'
  returning * into v_row;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado_ou_resolvido');
  end if;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status);
end;
$function$
