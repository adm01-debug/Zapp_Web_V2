CREATE OR REPLACE FUNCTION public.tarefas_fechar_papeis_preenchidos(p_tipo text)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v record;
  v_fechadas uuid[] := '{}';
begin
  for v in select pv.* from public.tarefa_papeis_vagos pv where pv.fechada_em is null order by pv.aberta_em loop
    continue when cardinality(public.tarefas_ocupantes(v.papel, nullif(v.escopo, '*'), v.sistema)) = 0;
    perform set_config('promo_tarefas.via_evento', 'sim', true);
    update public.tarefas t
       set status = 'done',
           resultado = coalesce(nullif(btrim(t.resultado), ''), 'Papel ' || v.papel || ' ganhou ocupante (evento ' || p_tipo || ')')
     where t.id = v.tarefa_id and t.status not in ('done', 'cancelled');
    perform set_config('promo_tarefas.via_evento', '', true);
    update public.tarefa_papeis_vagos set fechada_em = now() where tarefa_id = v.tarefa_id;
    v_fechadas := v_fechadas || v.tarefa_id;
  end loop;
  return v_fechadas;
end;
$function$
