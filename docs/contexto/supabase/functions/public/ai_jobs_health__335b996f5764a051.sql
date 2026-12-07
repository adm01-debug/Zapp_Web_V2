CREATE OR REPLACE FUNCTION public.ai_jobs_health(p_window_hours integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_since timestamptz;
  v_totais jsonb;
  v_por_erro jsonb;
  v_fila jsonb;
  v_recentes jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'staff_required' USING ERRCODE = '42501';
  END IF;

  IF p_window_hours IS NULL OR p_window_hours NOT IN (24, 168, 720) THEN
    RAISE EXCEPTION 'invalid_window_hours' USING ERRCODE = '22023';
  END IF;

  v_since := statement_timestamp() - make_interval(hours => p_window_hours);

  -- Totais por status na janela. Os sete status vem do CHECK ai_jobs_status_check.
  SELECT jsonb_build_object(
           'queued',          count(*) FILTER (WHERE j.status = 'queued'),
           'running',         count(*) FILTER (WHERE j.status = 'running'),
           'partial',         count(*) FILTER (WHERE j.status = 'partial'),
           'succeeded',       count(*) FILTER (WHERE j.status = 'succeeded'),
           'failed',          count(*) FILTER (WHERE j.status = 'failed'),
           'cancelled',       count(*) FILTER (WHERE j.status = 'cancelled'),
           'outcome_unknown', count(*) FILTER (WHERE j.status = 'outcome_unknown'),
           'total',           count(*)
         )
    INTO v_totais
  FROM public.ai_jobs AS j
  WHERE j.created_at >= v_since;

  -- Falhas agrupadas por codigo de erro e funcao: e isso que diz O QUE quebrou.
  SELECT COALESCE(jsonb_agg(to_jsonb(e) ORDER BY e.count DESC, e.error_code), '[]'::jsonb)
    INTO v_por_erro
  FROM (
    SELECT
      COALESCE(j.last_error_code, 'SEM_CODIGO') AS error_code,
      COALESCE(j.function_name, '(sem funcao)') AS function_name,
      j.kind,
      count(*)::bigint AS count,
      max(j.created_at) AS last_at
    FROM public.ai_jobs AS j
    WHERE j.created_at >= v_since
      AND j.status IN ('failed', 'outcome_unknown', 'partial')
    GROUP BY 1, 2, 3
    ORDER BY count(*) DESC
    LIMIT 20
  ) AS e;

  -- Estado da fila AGORA (nao depende da janela): o que esta parado esperando e o
  -- que travou com lease vencido, que e trabalho perdido sem ninguem retomar.
  SELECT jsonb_build_object(
           'queued',           count(*) FILTER (WHERE j.status = 'queued'),
           'available_now',    count(*) FILTER (WHERE j.status = 'queued' AND j.available_at <= now()),
           'running',          count(*) FILTER (WHERE j.status = 'running'),
           'lease_expired',    count(*) FILTER (WHERE j.status = 'running' AND j.lease_expires_at IS NOT NULL AND j.lease_expires_at < now()),
           'expired',          count(*) FILTER (WHERE j.status IN ('queued', 'running') AND j.expires_at IS NOT NULL AND j.expires_at < now()),
           'oldest_queued_at', min(j.created_at) FILTER (WHERE j.status = 'queued')
         )
    INTO v_fila
  FROM public.ai_jobs AS j
  WHERE j.status IN ('queued', 'running');

  -- Ultimas falhas, para o operador reconhecer o padrao. SEM payload e SEM result.
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC), '[]'::jsonb)
    INTO v_recentes
  FROM (
    SELECT
      j.id,
      j.kind,
      COALESCE(j.function_name, '(sem funcao)') AS function_name,
      j.status,
      COALESCE(j.last_error_code, 'SEM_CODIGO') AS error_code,
      j.attempt_count,
      j.max_attempts,
      j.created_at,
      j.finished_at
    FROM public.ai_jobs AS j
    WHERE j.created_at >= v_since
      AND j.status IN ('failed', 'outcome_unknown')
    ORDER BY j.created_at DESC
    LIMIT 20
  ) AS r;

  RETURN jsonb_build_object(
    'window_hours', p_window_hours,
    'since', v_since,
    'totals', v_totais,
    'failures', v_por_erro,
    'queue', v_fila,
    'recent_failures', v_recentes
  );
END;
$function$
