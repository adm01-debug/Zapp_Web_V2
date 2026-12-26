-- Resgatado de volume Docker orfao (esquema 78a6dc2cc3ea); NAO e migration.
-- Itens: FUNCTION:dbg2
-- Bancos de origem (exemplos): d9629396f2e6/postgres (+0)

CREATE FUNCTION public.dbg2() RETURNS jsonb
    LANGUAGE plpgsql
    AS $$
declare v_sinal text; v_ok text; v_limiar numeric; v_hab boolean; v_f int; v_r text[] := array[]::text[]; v_acima boolean; v_snap jsonb; v_msg text;
begin
  v_snap := public.ops_health_snapshot();
  for v_sinal in select 'disco' union all select 'conexoes' loop
    select habilitado, limiar into v_hab, v_limiar from public.ops_alert_thresholds where sinal = v_sinal;
    v_acima := round((v_snap->>'disco_bytes')::numeric * 100 / (v_snap->>'disco_limite')::numeric, 2) >= v_limiar;
    v_msg := format('Uso atual %s MB de %s MB.',
        round((v_snap->>'disco_bytes')::numeric / 1048576),
        round((v_snap->>'disco_limite')::numeric / 1048576));
    v_acima := coalesce(v_acima, false);
    v_ok := 'ops:' || v_sinal;
    v_r := array_append(v_r, v_sinal || '|acima=' || v_acima::text || '|lim=' || v_limiar::text);
    if v_acima then
      v_r := array_append(v_r, 'entrou-no-if');
    else
      with fechados as (
        update public.warroom_alerts set is_read = true
         where dedupe_key = v_ok and is_read is not true
        returning 1
      ) select count(*) into v_f from fechados;
      v_r := array_append(v_r, 'fechados=' || v_f::text);
    end if;
  end loop;
  return jsonb_build_object('r', to_jsonb(v_r));
end $$;
