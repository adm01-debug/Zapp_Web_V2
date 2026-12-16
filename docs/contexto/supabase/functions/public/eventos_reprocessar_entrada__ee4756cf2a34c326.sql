CREATE OR REPLACE FUNCTION public.eventos_reprocessar_entrada(p_evento_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.evento_inbox i set processado_em = null
   where i.evento_id = p_evento_id and i.processado_em is not null;
  return found;
end;
$function$
