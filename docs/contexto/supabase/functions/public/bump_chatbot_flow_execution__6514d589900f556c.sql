CREATE OR REPLACE FUNCTION public.bump_chatbot_flow_execution(p_flow_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF p_flow_id IS NULL THEN
    RAISE EXCEPTION 'flow_id_obrigatorio' USING ERRCODE = '22023';
  END IF;
  UPDATE public.chatbot_flows
     SET execution_count = COALESCE(execution_count, 0) + 1,
         last_executed_at = now()
   WHERE id = p_flow_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'fluxo_inexistente' USING ERRCODE = '22023';
  END IF;
END;
$function$
