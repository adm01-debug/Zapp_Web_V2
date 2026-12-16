CREATE OR REPLACE FUNCTION public.tarefas_aplicar_acesso(p_tipo text, p_evento_id uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id      uuid := coalesce(nullif(p_dados->>'dp_colaborador_id', ''), nullif(p_dados->>'colaborador_id', ''))::uuid;
  v_sistema text := nullif(btrim(p_dados->>'sistema'), '');
  v_papel   text := nullif(btrim(p_dados->>'perfil'), '');
  v_n       int;
begin
  if v_id is null or v_sistema is null or (p_tipo = 'acesso.provisionar' and v_papel is null) then
    raise exception 'acesso_sem_colaborador_sistema_ou_perfil' using errcode = '22023';
  end if;
  if p_tipo = 'acesso.provisionar' then
    insert into public.acesso_usuario (colaborador_id, email) values (v_id, '') on conflict (colaborador_id) do nothing;
    insert into public.acesso_papeis (colaborador_id, sistema, papel, ativo, desde, valido_ate, origem_evento_id)
    values (v_id, v_sistema, v_papel, true,
            nullif(p_dados #>> '{vigencia,inicio}', '')::timestamptz,
            nullif(p_dados #>> '{vigencia,fim}', '')::timestamptz, p_evento_id)
    on conflict (colaborador_id, sistema, papel) do update set
      ativo = true, desde = excluded.desde, valido_ate = excluded.valido_ate,
      origem_evento_id = excluded.origem_evento_id, atualizado_em = now();
    return jsonb_build_object('colaborador_id', v_id, 'papel', v_papel, 'aplicado', true);
  end if;
  update public.acesso_papeis set ativo = false, atualizado_em = now(), origem_evento_id = p_evento_id
   where colaborador_id = v_id and sistema = v_sistema and (v_papel is null or papel = v_papel) and ativo;
  get diagnostics v_n = row_count;
  return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_id, 'papel', v_papel, 'revogados', v_n));
end;
$function$
