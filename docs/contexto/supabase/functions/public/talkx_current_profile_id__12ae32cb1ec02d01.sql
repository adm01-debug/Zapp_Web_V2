CREATE OR REPLACE FUNCTION public.talkx_current_profile_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.id from public.profiles p where p.user_id = auth.uid() limit 1
$function$
