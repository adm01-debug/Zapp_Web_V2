CREATE OR REPLACE FUNCTION public.tarefas_andar_dias_uteis(p_dia date, p_n integer, p_sentido integer, p_feriados date[])
 RETURNS date
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_dia    date := p_dia;
  v_falta  integer := p_n;
  v_voltas integer := 0;
begin
  if p_dia is null or p_n is null then
    return null;
  end if;
  if p_n < 0 or p_n > 3700 or p_sentido not in (1, -1) then
    raise exception 'dias_uteis_fora_da_faixa: % (sentido %)', p_n, p_sentido using errcode = '22023';
  end if;
  while v_falta > 0 loop
    v_voltas := v_voltas + 1;
    if v_voltas > 11100 then
      raise exception 'sem_dia_util_em_30_anos: %', p_dia using errcode = '22023';
    end if;
    v_dia := v_dia + p_sentido;
    if public.tarefas_dia_util(v_dia, p_feriados) then
      v_falta := v_falta - 1;
    end if;
  end loop;
  return v_dia;
end;
$function$
