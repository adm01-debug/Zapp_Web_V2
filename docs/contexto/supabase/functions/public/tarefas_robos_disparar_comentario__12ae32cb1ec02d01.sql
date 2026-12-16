CREATE OR REPLACE FUNCTION public.tarefas_robos_disparar_comentario()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_quadro uuid;
  rb public.tarefa_robos%rowtype;
begin
  select coalesce(t.quadro_id, c.quadro_id) into v_quadro
    from public.tarefas t left join public.tarefa_colunas c on c.id = t.coluna_id
   where t.id = new.tarefa_id;
  for rb in select * from public.tarefa_robos r
             where r.ativo and r.gatilho = 'comentario' and r.quadro_id = v_quadro order by r.criado_em, r.id loop
    perform public.tarefas_robo_enfileirar(rb.id, rb.versao, new.tarefa_id, 'comentario',
      'robo:' || rb.id || ':' || new.tarefa_id || ':comentario:' || new.id,
      jsonb_build_object('comentario', jsonb_build_object('id', new.id, 'texto', new.texto, 'autor_tipo', new.autor_tipo)));
  end loop;
  return null;
end;
$function$
