CREATE OR REPLACE FUNCTION public.ai_capability_unblock(p_modality text, p_purpose text, p_motivo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row public.ai_capability_blocks;
begin
  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'ai_capability_unblock: sem permissao' using errcode = '42501';
  end if;
  if p_motivo is null or btrim(p_motivo) = '' then
    raise exception 'ai_capability_unblock: motivo obrigatorio' using errcode = '22023';
  end if;
  update public.ai_capability_blocks
     set status = 'liberada',
         liberado_por = auth.uid(),
         liberado_em = now(),
         motivo = p_motivo
   where modality = p_modality
     and purpose = p_purpose
     and status = 'bloqueada'
  returning * into v_row;
  if v_row.modality is null then
    return jsonb_build_object('ok', false, 'motivo', 'nao_estava_bloqueada');
  end if;
  update public.ai_usage_incidents
     set status = 'resolvido', resolvido_em = now()
   where id = v_row.incident_id
     and status <> 'resolvido';
  return jsonb_build_object('ok', true, 'modality', v_row.modality, 'purpose', v_row.purpose,
                            'liberado_em', v_row.liberado_em);
end;
$function$
