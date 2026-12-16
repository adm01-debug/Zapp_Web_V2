CREATE OR REPLACE FUNCTION public.tarefas_horas_uteis_entre(p_inicio timestamp with time zone, p_fim timestamp with time zone)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  c_abre  constant interval := interval '8 hours';   -- 08:00
  c_fecha constant interval := interval '18 hours';  -- 18:00
  v_ini   timestamp;
  v_fim   timestamp;
begin
  if p_inicio is null or p_fim is null or not isfinite(p_inicio) or not isfinite(p_fim) then
    return null;
  end if;
  if p_fim <= p_inicio then
    return 0;
  end if;
  v_ini := p_inicio at time zone c_fuso;
  v_fim := p_fim at time zone c_fuso;
  if v_fim::date - v_ini::date > 4000 then
    raise exception 'horas_uteis_entre_longe_demais: % a %', p_inicio, p_fim using errcode = '22023';
  end if;
  if not exists (select 1 from public.tarefa_feriados f where f.removido_em is null) then
    return extract(epoch from (p_fim - p_inicio)) / 3600;
  end if;

  return coalesce((
    select sum(greatest(0, extract(epoch from (least(v_fim, g.dia + c_fecha) - greatest(v_ini, g.dia + c_abre))) / 3600))
      from (select d::date as dia from generate_series(v_ini::date, v_fim::date, interval '1 day') as d) g
     where public.tarefas_eh_dia_util(g.dia)
  ), 0);
end;
$function$
