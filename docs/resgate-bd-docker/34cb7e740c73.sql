-- Resgatado de volume Docker orfao (esquema 34cb7e740c73); NAO e migration.
-- Itens: FUNCTION:dbg
-- Bancos de origem (exemplos): e2eeea061cbd/postgres (+0)

CREATE FUNCTION public.dbg(p numeric) RETURNS jsonb
    LANGUAGE plpgsql
    AS $$
declare v_sinal text; v_ok text; v_limiar numeric; v_hab boolean; v_f int; v_r text[] := array[]::text[]; v_snap jsonb;
begin
  v_snap := public.ops_health_snapshot();
  for v_sinal in select 'disco' union all select 'conexoes' loop
    select habilitado, limiar into v_hab, v_limiar from public.ops_alert_thresholds where sinal = v_sinal;
    v_ok := 'ops:' || v_sinal;
    with f as (
      update public.warroom_alerts set is_read = true
       where dedupe_key = v_ok and is_read is not true
      returning 1
    ) select count(*) into v_f from f;
    v_r := array_append(v_r, v_sinal || '=' || v_f::text || '/' || v_hab::text || '/' || v_limiar::text);
  end loop;
  return jsonb_build_object('r', to_jsonb(v_r));
end $$;
