CREATE OR REPLACE FUNCTION public.ai_capability_blocked(p_modality text, p_purpose text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
      from public.ai_capability_blocks b
     where b.modality = p_modality
       and b.purpose = p_purpose
       and b.status = 'bloqueada'
  );
$function$
