CREATE OR REPLACE FUNCTION public.tarefas_responsavel_valido(p_resp jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select jsonb_typeof(p_resp) = 'object'
     and case coalesce(p_resp->>'tipo', '')
           when 'fila' then true
           when 'fixo' then coalesce(p_resp->>'colaborador_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           when 'campo' then length(btrim(coalesce(p_resp->>'campo', ''))) > 0
           when 'papel' then length(btrim(coalesce(p_resp->>'papel', ''))) > 0
           when 'chefe_imediato' then true
           when 'rodizio' then true
           when 'carteira' then true
           else false
         end
     and coalesce(p_resp->>'criterio', 'vez') in ('vez', 'menor_carga')
$function$
