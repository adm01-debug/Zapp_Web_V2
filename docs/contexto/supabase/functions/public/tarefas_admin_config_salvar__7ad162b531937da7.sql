CREATE OR REPLACE FUNCTION public.tarefas_admin_config_salvar(p_itens jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_item   jsonb;
  v_chave  text;
  v_valor  jsonb;
  v_n      integer := 0;
begin
  if not public.is_admin((select auth.uid())) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    return jsonb_build_object('ok', false, 'error', 'sem_item');
  end if;
  if jsonb_array_length(p_itens) > 50 then
    return jsonb_build_object('ok', false, 'error', 'itens_demais');
  end if;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_chave := nullif(btrim(coalesce(v_item->>'chave', '')), '');
    v_valor := v_item->'valor';
    if v_chave is null or v_valor is null then
      return jsonb_build_object('ok', false, 'error', 'item_incompleto');
    end if;

    -- Lista branca: so as chaves que o modulo le de fato, cada uma com o tipo
    -- que as funcoes do kit esperam. Chave nova exige migration, de proposito.
    if v_chave in ('papeis_configuram_regra', 'papeis_aprovam_aviso') then
      if jsonb_typeof(v_valor) <> 'array' then
        return jsonb_build_object('ok', false, 'error', 'valor_invalido', 'chave', v_chave);
      end if;
      if exists (select 1 from jsonb_array_elements(v_valor) e
                  where jsonb_typeof(e) <> 'string'
                     or btrim(e #>> '{}') = '') then
        return jsonb_build_object('ok', false, 'error', 'papel_invalido', 'chave', v_chave);
      end if;
    elsif v_chave = 'papel_coordenador' then
      if jsonb_typeof(v_valor) <> 'string' or btrim(v_valor #>> '{}') = '' then
        return jsonb_build_object('ok', false, 'error', 'valor_invalido', 'chave', v_chave);
      end if;
    elsif v_chave in ('papel_vago_sla_horas_uteis', 'robo_parado_sla_horas_uteis') then
      if jsonb_typeof(v_valor) <> 'number' or (v_valor #>> '{}')::numeric <= 0 then
        return jsonb_build_object('ok', false, 'error', 'valor_invalido', 'chave', v_chave);
      end if;
    else
      return jsonb_build_object('ok', false, 'error', 'chave_desconhecida', 'chave', v_chave);
    end if;

    update public.tarefa_config
       set valor = v_valor, atualizado_em = now()
     where chave = v_chave;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'chave_nao_encontrada', 'chave', v_chave);
    end if;
    v_n := v_n + 1;
  end loop;

  return jsonb_build_object('ok', true, 'salvos', v_n);
end;
$function$
