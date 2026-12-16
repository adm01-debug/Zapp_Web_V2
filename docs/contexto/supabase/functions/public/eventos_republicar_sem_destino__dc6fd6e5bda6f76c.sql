CREATE OR REPLACE FUNCTION public.eventos_republicar_sem_destino(p_tipo text DEFAULT NULL::text, p_limite integer DEFAULT 500)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  v_id uuid;
  v_n int := 0;
begin
  if p_limite is null or p_limite < 1 then
    raise exception 'limite_invalido' using errcode = '22023';
  end if;
  for r in
    select f.id, f.tipo, f.origem, f.dados, f.ids, f.chave_negocio, f.versao
      from public.evento_publicacao_falha f
     where f.motivo = 'sem_destino'
       and f.republicado_em is null
       and f.dados is not null
       and (p_tipo is null or f.tipo = p_tipo)
       and exists (select 1 from public.evento_destinos d
                    where d.ativo and (f.tipo = any (d.tipos) or '*' = any (d.tipos)))
     order by f.id
     limit p_limite
       for update of f skip locked
  loop
    v_id := public.eventos_publicar(r.tipo, r.origem, r.dados, r.ids, r.chave_negocio, coalesce(r.versao, 1));
    if v_id is not null then
      update public.evento_publicacao_falha
         set republicado_em = now(), evento_id = v_id
       where id = r.id;
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$function$
