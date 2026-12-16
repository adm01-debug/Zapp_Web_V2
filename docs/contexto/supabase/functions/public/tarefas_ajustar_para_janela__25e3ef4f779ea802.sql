CREATE OR REPLACE FUNCTION public.tarefas_ajustar_para_janela(p_instante timestamp with time zone, p_feriados date[] DEFAULT '{}'::date[], p_abre time without time zone DEFAULT '08:00:00'::time without time zone, p_fecha time without time zone DEFAULT '18:00:00'::time without time zone, p_fuso text DEFAULT 'America/Sao_Paulo'::text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_local timestamp;
  v_dia   date;
  v_hora  time;
begin
  if p_instante is null then
    return null;
  end if;
  if p_abre is null or p_fecha is null or p_abre >= p_fecha or p_fuso is null then
    raise exception 'janela_invalida: % a % (%)', p_abre, p_fecha, p_fuso using errcode = '22023';
  end if;
  v_local := p_instante at time zone p_fuso;
  v_dia := v_local::date;
  v_hora := v_local::time;
  if public.tarefas_dia_util(v_dia, p_feriados) then
    if v_hora >= p_abre and v_hora < p_fecha then
      return p_instante;
    end if;
    if v_hora < p_abre then
      return (v_dia + p_abre) at time zone p_fuso;
    end if;
  end if;
  return (public.tarefas_proximo_dia_util(v_dia + 1, p_feriados) + p_abre) at time zone p_fuso;
end;
$function$
