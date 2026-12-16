CREATE OR REPLACE FUNCTION public.tarefas_rodizio_escolher(p_chave text, p_membros uuid[], p_criterio text, p_quadro_id uuid, p_time_id text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ultimo uuid;
  v_escolhido uuid;
begin
  if coalesce(cardinality(p_membros), 0) = 0 then
    return null;
  end if;
  insert into public.tarefa_rodizio_posicao (chave) values (p_chave) on conflict (chave) do nothing;
  select r.ultimo_colaborador_id into v_ultimo
    from public.tarefa_rodizio_posicao r where r.chave = p_chave for update;
  select m.id into v_escolhido
    from unnest(p_membros) as m(id)
   order by case when p_criterio = 'menor_carga' then
              (select count(*) from public.tarefas t
                where t.responsavel_id = m.id and t.status not in ('done', 'cancelled')
                  and case when p_quadro_id is not null then t.quadro_id = p_quadro_id
                           else t.time_id is not distinct from p_time_id end)
            else 0 end,
            (v_ultimo is not null and m.id <= v_ultimo),
            m.id
   limit 1;
  update public.tarefa_rodizio_posicao
     set ultimo_colaborador_id = v_escolhido, atualizado_em = now()
   where chave = p_chave;
  return v_escolhido;
end;
$function$
