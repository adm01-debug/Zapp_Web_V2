CREATE OR REPLACE FUNCTION public.tarefas_robo_antes_de_gravar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.coluna_id is not null and not exists (
       select 1 from public.tarefa_colunas c where c.id = new.coluna_id and c.quadro_id = new.quadro_id) then
    raise exception 'coluna % não é do quadro % do robô', new.coluna_id, new.quadro_id
      using errcode = '23514', hint = 'robo_coluna_de_outro_quadro';
  end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'versao' - 'atualizado_em') is distinct from (to_jsonb(old) - 'versao' - 'atualizado_em') then
      new.versao := old.versao + 1;
      new.atualizado_em := now();
    else
      new.versao := old.versao;
    end if;
  end if;
  return new;
end;
$function$
