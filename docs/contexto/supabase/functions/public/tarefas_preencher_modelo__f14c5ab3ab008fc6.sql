CREATE OR REPLACE FUNCTION public.tarefas_preencher_modelo(p_modelo text, p_dados jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_saida text := p_modelo;
  v_marcador text;
  v_valor jsonb;
begin
  if p_modelo is null then return null; end if;
  for v_marcador in select distinct m[1] from regexp_matches(p_modelo, '\{([A-Za-z0-9_.]+)\}', 'g') as m loop
    v_valor := public.tarefas_valor(p_dados, v_marcador);
    v_saida := replace(v_saida, '{' || v_marcador || '}',
                       coalesce(case jsonb_typeof(v_valor) when 'string' then v_valor #>> '{}' else v_valor::text end, ''));
  end loop;
  return v_saida;
end;
$function$
