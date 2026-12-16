CREATE OR REPLACE FUNCTION public.tarefas_conferir_coluna()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c public.tarefa_colunas%rowtype;
  v_quadro uuid;
  v_limite int;
  v_n int;
begin
  if tg_op = 'UPDATE' and new.coluna_id is not null and new.coluna_id is not distinct from old.coluna_id
     and new.status is distinct from old.status then
    select * into c from public.tarefa_colunas where id = new.coluna_id;
    if found and c.status <> new.status then
      new.coluna_id := (select c2.id from public.tarefa_colunas c2
                         where c2.quadro_id = c.quadro_id and c2.ativo and c2.status = new.status
                         order by c2.posicao, c2.nome, c2.id limit 1);
    end if;
  end if;

  if new.coluna_id is not null then
    select * into c from public.tarefa_colunas where id = new.coluna_id;
    if not found or c.status <> new.status or (new.quadro_id is not null and c.quadro_id <> new.quadro_id) then
      raise exception 'coluna % nao pertence ao quadro % ou tem status diferente de %',
        new.coluna_id, new.quadro_id, new.status
        using errcode = 'P0001', hint = 'coluna_incoerente';
    end if;
    if (tg_op = 'INSERT' or new.coluna_id is distinct from old.coluna_id)
       and c.limite_cartoes is not null and c.status not in ('done', 'cancelled') then
      perform pg_advisory_xact_lock(hashtextextended('promo_tarefas:coluna:' || new.coluna_id::text, 0));
      select count(*) into v_n from public.tarefas t where t.coluna_id = new.coluna_id and t.id <> new.id;
      if v_n >= c.limite_cartoes then
        raise exception 'coluna % (%) cheia: % de % cartoes', c.nome, new.coluna_id, v_n, c.limite_cartoes
          using errcode = 'P0001', hint = 'coluna_cheia';
      end if;
    end if;
    new.coluna_retida_id := null;                  -- o cartão retido entrou numa coluna
  end if;

  v_quadro := coalesce(new.quadro_id, c.quadro_id);
  if tg_op = 'UPDATE' and new.status = 'doing' and new.responsavel_id is not null and v_quadro is not null
     and (old.status <> 'doing' or new.responsavel_id is distinct from old.responsavel_id
          or new.quadro_id is distinct from old.quadro_id) then
    select q.limite_por_pessoa into v_limite from public.tarefa_quadros q where q.id = v_quadro;
    if v_limite is not null then
      perform pg_advisory_xact_lock(
        hashtextextended('promo_tarefas:pessoa:' || v_quadro::text || ':' || new.responsavel_id::text, 0));
      select count(*) into v_n
        from public.tarefas t
       where t.id <> new.id and t.status = 'doing' and t.responsavel_id = new.responsavel_id
         and (t.quadro_id = v_quadro
              or t.coluna_id in (select c3.id from public.tarefa_colunas c3 where c3.quadro_id = v_quadro));
      if v_n >= v_limite then
        raise exception 'responsavel % ja tem % de % cartoes em andamento no quadro %',
          new.responsavel_id, v_n, v_limite, v_quadro
          using errcode = 'P0001', hint = 'limite_por_pessoa';
      end if;
    end if;
  end if;
  return new;
end;
$function$
