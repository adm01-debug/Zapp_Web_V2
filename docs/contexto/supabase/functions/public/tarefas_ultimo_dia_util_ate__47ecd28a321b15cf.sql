CREATE OR REPLACE FUNCTION public.tarefas_ultimo_dia_util_ate(p_data date, p_feriados date[])
 RETURNS date
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_dia date := p_data;
begin
  if p_data is null then
    return null;
  end if;
  for i in 1..3700 loop
    if public.tarefas_dia_util(v_dia, p_feriados) then
      return v_dia;
    end if;
    v_dia := v_dia - 1;
  end loop;
  raise exception 'sem_dia_util_em_10_anos: %', p_data using errcode = '22023';
end;
$function$
