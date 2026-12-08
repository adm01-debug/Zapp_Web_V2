CREATE OR REPLACE FUNCTION public.ai_usage_snapshot(p_since timestamp with time zone, p_until timestamp with time zone, p_top integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with logs as (
    select l.user_id,
           l.function_name,
           l.status,
           (l.status = 'success') as ok
      from public.ai_usage_logs l
     where l.created_at >= p_since
       and l.created_at <  p_until
  ),
  por_usuario as (
    select user_id::text as alvo_id,
           count(*) as chamadas,
           count(*) filter (where not ok) as falhas,
           coalesce((
             select sum(r.actual_tokens)
               from public.ai_budget_reservations r
              where r.user_id = logs.user_id
                and r.status = 'settled'
                and r.updated_at >= p_since
                and r.updated_at <  p_until
           ), 0) as tokens_reais
      from logs
     where user_id is not null
     group by user_id
  ),
  gasto_tarifado as (
    select coalesce((public.ai_usage_cost_summary(p_since, p_until, 1) ->> 'custo_total')::numeric, 0) as custo
  ),
  por_funcao as (
    select function_name as alvo_id,
           count(*) as chamadas,
           count(*) filter (where not ok) as falhas
      from logs
     group by function_name
  )
  select jsonb_build_object(
    'janela', jsonb_build_object('since', p_since, 'until', p_until),
    -- Capacidade real de cada funcao: e o que o incidente usa para bloquear EXATAMENTE
    -- (modality, purpose) e o guard consegue consultar. Sem declaracao, a funcao e a
    -- propria finalidade com modalidade `text` (ver `ai_usage_capability_key`).
    'capacidade_por_funcao', coalesce((select jsonb_object_agg(d.function_name, d.chave)
                                         from (select distinct l.function_name,
                                                      public.ai_usage_capability_key(
                                                        l.function_name, coalesce(l.metadata, '{}'::jsonb)) as chave
                                                 from public.ai_usage_logs l
                                                where l.created_at >= p_since
                                                  and l.created_at <  p_until) d), '{}'::jsonb),
    'custo_tarifado', (select custo from gasto_tarifado),
    'usuarios', coalesce((select jsonb_agg(jsonb_build_object(
                  'alvo_id', alvo_id,
                  'chamadas', chamadas,
                  'falhas', falhas,
                  'tokens_reais', tokens_reais)
                  order by chamadas desc)
                from (select * from por_usuario order by chamadas desc limit p_top) u), '[]'::jsonb),
    'capacidades', coalesce((select jsonb_agg(jsonb_build_object(
                     'alvo_id', alvo_id,
                     'chamadas', chamadas,
                     'falhas', falhas,
                     'taxa_erro', case when chamadas > 0 then round(falhas::numeric / chamadas, 4) else null end)
                     order by chamadas desc)
                   from (select * from por_funcao order by chamadas desc limit p_top) f), '[]'::jsonb)
  );
$function$
