CREATE OR REPLACE FUNCTION public.tarefas_admin_config_listar()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_itens jsonb;
begin
  if not public.is_admin((select auth.uid())) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', c.chave,
           'valor', c.valor,
           'descricao', c.descricao,
           'atualizado_em', c.atualizado_em) order by c.chave), '[]'::jsonb)
    into v_itens
    from public.tarefa_config c;
  return jsonb_build_object('ok', true, 'itens', v_itens);
end;
$function$
