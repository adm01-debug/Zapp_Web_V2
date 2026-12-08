CREATE OR REPLACE FUNCTION public.ai_usage_incident_resolve(p_incident_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row public.ai_usage_incidents;
begin
  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'ai_usage_incident_resolve: sem permissao' using errcode = '42501';
  end if;
  update public.ai_usage_incidents
     set status = 'resolvido', resolvido_em = now()
   where id = p_incident_id
  returning * into v_row;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrado');
  end if;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'status', v_row.status,
                            'capacidade_bloqueada', (v_row.modality is not null and exists (
                              select 1 from public.ai_capability_blocks b
                               where b.modality = v_row.modality and b.purpose = v_row.purpose
                                 and b.status = 'bloqueada')));
end;
$function$
