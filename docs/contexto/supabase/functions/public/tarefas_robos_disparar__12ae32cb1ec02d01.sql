CREATE OR REPLACE FUNCTION public.tarefas_robos_disparar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_quadro uuid := coalesce(new.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = new.coluna_id));
  v_quadro_antes uuid;
  rb public.tarefa_robos%rowtype;
  v_chave text;
begin
  if tg_op = 'UPDATE' then
    v_quadro_antes := coalesce(old.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = old.coluna_id));
  end if;
  if v_quadro is null and v_quadro_antes is null then
    return null;
  end if;
  for rb in
    select * from public.tarefa_robos r
     where r.ativo and r.quadro_id in (v_quadro, v_quadro_antes)
       and r.gatilho in ('entrar_coluna', 'sair_coluna', 'criada', 'campo_mudou')
     order by r.criado_em, r.id
  loop
    v_chave := null;
    if rb.gatilho = 'entrar_coluna' and new.coluna_id = rb.coluna_id
       and (tg_op = 'INSERT' or old.coluna_id is distinct from new.coluna_id) then
      v_chave := 'entrar:v' || new.versao;
    elsif rb.gatilho = 'sair_coluna' and tg_op = 'UPDATE' and old.coluna_id = rb.coluna_id
          and new.coluna_id is distinct from old.coluna_id then
      v_chave := 'sair:v' || new.versao;
    elsif rb.gatilho = 'criada' and tg_op = 'INSERT' and rb.quadro_id = v_quadro then
      v_chave := 'criada';
    elsif rb.gatilho = 'campo_mudou' and tg_op = 'UPDATE' and rb.quadro_id = v_quadro
          and (to_jsonb(new) -> rb.campo) is distinct from (to_jsonb(old) -> rb.campo) then
      v_chave := 'campo:' || rb.campo || ':v' || new.versao;
    end if;
    continue when v_chave is null;
    perform public.tarefas_robo_enfileirar(rb.id, rb.versao, new.id, rb.gatilho,
                                           'robo:' || rb.id || ':' || new.id || ':' || v_chave);
  end loop;
  return null;
end;
$function$
