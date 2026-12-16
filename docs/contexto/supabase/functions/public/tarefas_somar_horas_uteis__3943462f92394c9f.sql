CREATE OR REPLACE FUNCTION public.tarefas_somar_horas_uteis(p_inicio timestamp with time zone, p_horas numeric, p_feriados date[] DEFAULT '{}'::date[], p_abre time without time zone DEFAULT '08:00:00'::time without time zone, p_fecha time without time zone DEFAULT '18:00:00'::time without time zone, p_fuso text DEFAULT 'America/Sao_Paulo'::text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_local  timestamp;
  v_dia    date;
  v_hora   time;
  v_resta  interval;
  v_livre  interval;
begin
  if p_inicio is null or p_horas is null then
    return null;
  end if;
  if p_horas < 0 or p_horas > 20000 then
    raise exception 'horas_uteis_fora_da_faixa: %', p_horas using errcode = '22023';
  end if;
  if p_abre is null or p_fecha is null or p_abre >= p_fecha or p_fuso is null then
    raise exception 'janela_invalida: % a % (%)', p_abre, p_fecha, p_fuso using errcode = '22023';
  end if;
  if p_horas = 0 then
    return p_inicio;
  end if;

  v_local := p_inicio at time zone p_fuso;
  v_dia := v_local::date;
  v_hora := v_local::time;
  v_resta := p_horas * interval '1 hour';

  for i in 1..3700 loop
    if v_hora < p_fecha and public.tarefas_dia_util(v_dia, p_feriados) then
      if v_hora < p_abre then
        v_hora := p_abre;
      end if;
      v_livre := p_fecha - v_hora;
      if v_resta <= v_livre then
        return (v_dia + v_hora + v_resta) at time zone p_fuso;
      end if;
      v_resta := v_resta - v_livre;
    end if;
    v_dia := v_dia + 1;
    v_hora := p_abre;
  end loop;
  raise exception 'horas_uteis_longe_demais: % horas', p_horas using errcode = '22023';
end;
$function$
