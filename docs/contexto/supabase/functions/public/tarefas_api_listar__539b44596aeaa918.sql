CREATE OR REPLACE FUNCTION public.tarefas_api_listar(p_responsavel_id uuid, p_desde_seq bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'tarefas', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.prazo nulls last, t.created_at)
        from public.tarefas t
       where t.responsavel_id = p_responsavel_id
         and (t.status not in ('done', 'cancelled') or t.updated_at > now() - interval '30 days')
    ), '[]'::jsonb),
    'eventos', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.seq)
        from (select ev.* from public.tarefa_eventos ev
                join public.tarefas t on t.id = ev.tarefa_id
               where t.responsavel_id = p_responsavel_id and ev.seq > coalesce(p_desde_seq, 0)
               order by ev.seq limit 500) e
    ), '[]'::jsonb),
    'ultimo_seq', (select coalesce(max(ev.seq), 0) from public.tarefa_eventos ev)
  )
$function$
