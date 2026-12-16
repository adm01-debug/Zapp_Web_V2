CREATE OR REPLACE FUNCTION public.eventos_receber(p_evento_id uuid, p_tipo text, p_origem text, p_ocorrido_em timestamp with time zone, p_ids jsonb, p_dados jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.evento_inbox (evento_id, tipo, origem, ocorrido_em, ids, dados)
  values (p_evento_id, p_tipo, p_origem, p_ocorrido_em, coalesce(p_ids, '{}'::jsonb), coalesce(p_dados, '{}'::jsonb))
  on conflict (evento_id) do nothing;
  return found;
end;
$function$
