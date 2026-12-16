CREATE OR REPLACE FUNCTION public.tarefas_condicao_data(p_valor jsonb)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if jsonb_typeof(p_valor) = 'object' and p_valor ? 'hoje_mais_horas_uteis' then
    return public.tarefas_prazo_horas_uteis(now(), (p_valor->>'hoje_mais_horas_uteis')::numeric);
  elsif jsonb_typeof(p_valor) = 'string' then
    return (p_valor #>> '{}')::timestamptz;
  end if;
  return null;
exception when others then
  return null;                                         -- texto que não é data: a folha não vale
end;
$function$
