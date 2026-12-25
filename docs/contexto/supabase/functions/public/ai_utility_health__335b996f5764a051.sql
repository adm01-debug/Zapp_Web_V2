CREATE OR REPLACE FUNCTION public.ai_utility_health(p_window_hours integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_since timestamptz;
  v_gen bigint;
  v_acc bigint;
  v_disc bigint;
  v_offered bigint;
  v_avg_ms numeric;
  v_discard jsonb;
  v_sent bigint;
  v_igual bigint;
  v_pouco bigint;
  v_muito bigint;
  v_pos bigint;
  v_neg bigint;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if p_window_hours is null or p_window_hours not in (24, 168, 720) then
    raise exception 'invalid_window_hours' using errcode = '22023';
  end if;

  v_since := statement_timestamp() - make_interval(hours => p_window_hours);

  -- Uma requisicao (request_id) e uma sugestao gerada. accepted/discarded contam
  -- requisicoes distintas: clique duplo ou evento repetido nao inflam o funil.
  select
    count(distinct o.request_id) filter (where o.event = 'generated'),
    count(distinct o.request_id) filter (where o.event = 'accepted'),
    count(distinct o.request_id) filter (where o.event = 'discarded'),
    coalesce(sum(o.suggestion_count) filter (where o.event = 'generated'), 0),
    avg(o.latency_ms) filter (where o.event = 'accepted' and o.latency_ms is not null)
  into v_gen, v_acc, v_disc, v_offered, v_avg_ms
  from public.ai_suggestion_outcomes o
  where o.created_at >= v_since;

  select coalesce(
           jsonb_agg(
             jsonb_build_object('reason', d.discard_reason, 'count', d.n)
             order by d.n desc, d.discard_reason
           ),
           '[]'::jsonb
         )
    into v_discard
  from (
    select coalesce(o.discard_reason, 'outro') as discard_reason, count(*)::bigint as n
    from public.ai_suggestion_outcomes o
    where o.created_at >= v_since
      and o.event = 'discarded'
    group by 1
  ) as d;

  -- Envio marcado como originado de IA (IA-080): edit_level diz quanto o texto
  -- enviado difere da sugestao; joinha fica no mesmo registro com outro tipo.
  select
    count(*) filter (where f.feedback_type = 'edit_distance'),
    count(*) filter (where f.feedback_type = 'edit_distance' and f.edit_level = 'igual'),
    count(*) filter (where f.feedback_type = 'edit_distance' and f.edit_level = 'pouco'),
    count(*) filter (where f.feedback_type = 'edit_distance' and f.edit_level = 'muito'),
    count(*) filter (where f.feedback_type = 'thumbs' and f.rating = 'positive'),
    count(*) filter (where f.feedback_type = 'thumbs' and f.rating = 'negative')
  into v_sent, v_igual, v_pouco, v_muito, v_pos, v_neg
  from public.copilot_feedback f
  where f.created_at >= v_since;

  return jsonb_build_object(
    'window_hours', p_window_hours,
    'since', v_since,
    'suggestions', jsonb_build_object(
      'generated', v_gen,
      'offered', v_offered,
      'accepted', v_acc,
      'discarded', v_disc,
      'pending', greatest(v_gen - v_acc - v_disc, 0),
      'acceptance_rate', case when v_gen > 0 then round(v_acc::numeric / v_gen::numeric, 4) else null end,
      'avg_accept_ms', case when v_avg_ms is null then null else round(v_avg_ms)::bigint end
    ),
    'discard_reasons', v_discard,
    'sent', jsonb_build_object(
      'total', v_sent,
      'unchanged', v_igual,
      'lightly_edited', v_pouco,
      'heavily_edited', v_muito,
      'unchanged_rate', case when v_sent > 0 then round(v_igual::numeric / v_sent::numeric, 4) else null end
    ),
    'thumbs', jsonb_build_object('positive', v_pos, 'negative', v_neg)
  );
end;
$function$
