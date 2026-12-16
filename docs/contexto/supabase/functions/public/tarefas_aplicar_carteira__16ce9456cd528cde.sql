CREATE OR REPLACE FUNCTION public.tarefas_aplicar_carteira(p_evento_id uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_empresa text := coalesce(nullif(p_dados->>'singu_empresa_id', ''), nullif(p_dados->>'empresa_id', ''));
  v_vend    uuid := nullif(p_dados->>'vendedor_colaborador_id', '')::uuid;
  v_em      timestamptz := coalesce(nullif(p_dados->>'transferida_em', '')::timestamptz, now());
  v_n       int;
begin
  if v_empresa is null then
    raise exception 'carteira_sem_empresa' using errcode = '22023';
  end if;
  insert into public.tarefa_carteira (singu_empresa_id, vendedor_colaborador_id, transferida_em, origem_evento_id)
  values (v_empresa, v_vend, v_em, p_evento_id)
  on conflict (singu_empresa_id) do update set
    vendedor_colaborador_id = excluded.vendedor_colaborador_id, transferida_em = excluded.transferida_em,
    origem_evento_id = excluded.origem_evento_id, atualizado_em = now()
  where public.tarefa_carteira.transferida_em <= excluded.transferida_em;
  get diagnostics v_n = row_count;
  return jsonb_build_object('singu_empresa_id', v_empresa, 'aplicado', v_n > 0);
end;
$function$
