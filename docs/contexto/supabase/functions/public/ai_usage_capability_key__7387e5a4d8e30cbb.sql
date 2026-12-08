CREATE OR REPLACE FUNCTION public.ai_usage_capability_key(p_function_name text, p_metadata jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select jsonb_build_object(
    'modality', coalesce(nullif(p_metadata ->> 'modality', ''), 'text'),
    'purpose',  coalesce(nullif(p_metadata ->> 'purpose', ''), p_function_name, '*')
  );
$function$
