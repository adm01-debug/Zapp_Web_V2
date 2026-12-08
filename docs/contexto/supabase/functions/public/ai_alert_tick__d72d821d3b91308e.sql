CREATE OR REPLACE FUNCTION public.ai_alert_tick(p_janela_minutos integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_janela_min integer := greatest(coalesce(p_janela_minutos, 60), 1);
  v_ate   timestamptz := date_trunc('hour', now());
  v_desde timestamptz := v_ate - make_interval(mins => v_janela_min);
  v_snap  jsonb;
  v_novos jsonb := '[]'::jsonb;
  v_item  jsonb;
  v_res   jsonb;
  v_limiar numeric;
  v_concorrencia_record integer;
begin
  v_snap := public.ai_usage_snapshot(v_desde, v_ate, 50);

  -- Gasto por usuario: tokens REAIS da janela (settled), nao estimativa.
  select t.limiar into v_limiar
    from public.ai_alert_thresholds t
   where t.escopo = 'usuario' and t.sinal = 'gasto' and t.alvo_id = '*' and t.habilitado;
  if v_limiar is not null then
    for v_item in select jsonb_array_elements(coalesce(v_snap -> 'usuarios', '[]'::jsonb))
    loop
      v_res := public.ai_usage_incident_register(
        'usuario',
        v_item ->> 'alvo_id',
        'gasto',
        v_ate,
        coalesce((v_item ->> 'tokens_reais')::numeric, 0),
        v_item,
        coalesce((v_item ->> 'chamadas')::integer, 0)
      );
      if coalesce((v_res ->> 'created')::boolean, false) then
        v_novos := v_novos || jsonb_build_array(v_res || jsonb_build_object('escopo', 'usuario', 'sinal', 'gasto'));
      end if;
    end loop;
  end if;

  -- Erros por capacidade: alvo = function_name; a capacidade vira (text, function_name)
  -- quando a funcao nao declara `modality/purpose` no metadata (ver
  -- `ai_usage_capability_key`), para que o bloqueio tenha uma chave real.
  select t.limiar into v_limiar
    from public.ai_alert_thresholds t
   where t.escopo = 'capacidade' and t.sinal = 'erros' and t.alvo_id = '*' and t.habilitado;
  if v_limiar is not null then
    for v_item in select jsonb_array_elements(coalesce(v_snap -> 'capacidades', '[]'::jsonb))
    loop
      v_res := public.ai_usage_incident_register(
        'capacidade',
        v_item ->> 'alvo_id',
        'erros',
        v_ate,
        coalesce((v_item ->> 'taxa_erro')::numeric, 0),
        v_item || jsonb_build_object('capacidade',
          coalesce(v_snap -> 'capacidade_por_funcao' -> (v_item ->> 'alvo_id'),
                   jsonb_build_object('modality', 'text', 'purpose', v_item ->> 'alvo_id'))),
        coalesce((v_item ->> 'chamadas')::integer, 0)
      );
      if coalesce((v_res ->> 'created')::boolean, false) then
        v_novos := v_novos || jsonb_build_array(v_res || jsonb_build_object('escopo', 'capacidade', 'sinal', 'erros'));
      end if;
    end loop;
  end if;

  -- Concorrencia: quantos ticks seguidos ja estavam rodando (nao e anomalia de consumo,
  -- e saturacao do proprio medidor). Fica de fora do alerta por nao ter medidor confiavel.
  v_concorrencia_record := 0;

  return jsonb_build_object(
    'janela', jsonb_build_object('since', v_desde, 'until', v_ate),
    'notificar', v_novos,
    'total_novos', jsonb_array_length(v_novos),
    'concorrencia_medida', v_concorrencia_record
  );
end;
$function$
