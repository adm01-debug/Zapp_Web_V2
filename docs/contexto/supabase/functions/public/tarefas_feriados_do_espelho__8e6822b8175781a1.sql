CREATE OR REPLACE FUNCTION public.tarefas_feriados_do_espelho(p_uf text DEFAULT NULL::text, p_cidade text DEFAULT NULL::text)
 RETURNS date[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(f.data order by f.data), '{}'::date[])
    from (select distinct a.data
            from public.tarefa_feriados a
           where a.removido_em is null
             and (nullif(btrim(p_uf), '') is null
               or a.origem = 'nacional'
               or (nullif(btrim(a.uf), '') is null and nullif(btrim(a.cidade), '') is null)
               or ((nullif(btrim(a.uf), '') is null or lower(btrim(a.uf)) = lower(btrim(p_uf)))
                   and (nullif(btrim(a.cidade), '') is null
                        or lower(btrim(a.cidade)) = lower(btrim(coalesce(p_cidade, ''))))))) f;
$function$
