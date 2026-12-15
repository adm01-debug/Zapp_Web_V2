-- ai_jobs_health_rpc
-- Rollback: dropa a RPC public.ai_jobs_health(integer) e seus grants/comentario.
-- Rollback (SQL executavel, na ordem):
--   revoke all on function public.ai_jobs_health(integer) from public, anon, authenticated;
--   drop function if exists public.ai_jobs_health(integer);
--
-- DEFEITO (medido no banco oficial em 07/12/2026): public.ai_jobs tem 25.630
-- linhas, 18.541 com status 'failed'. Na janela de 7 dias: 8.288 execucoes,
-- 6.310 falhas (76%) -- BUDGET_EXCEEDED 3.328, CIRCUIT_OPEN 2.677,
-- COPILOT_TIER1_CONTRACT 301, COPILOT_TIER1_FAILED 4 -- todas de kind
-- 'copilot.tick'/function_name 'copilot-live'. A tabela tem RLS HABILITADA e
-- ZERO policies, e EXECUTE/SELECT so para service_role: nenhuma tela mostra isso
-- e nem o admin consegue ler. O copiloto falha quase sempre e ninguem ve.
--
-- Esta migration e ADITIVA: cria UMA funcao de leitura agregada, restrita a
-- admin/supervisor. NAO cria policy nova em ai_jobs (a tabela continua fechada a
-- authenticated), NAO cria tabela, NAO muda coluna, NAO mexe em RLS/GRANT de
-- objeto existente e NAO grava nada.
--
-- SEM DADO PESSOAL: `payload` e `result` ficam FORA da saida de proposito -- eles
-- carregam o texto da conversa que o copiloto estava processando. A funcao
-- devolve apenas contagens, codigos de erro (gerados pelo produtor) e os campos
-- de controle da fila.
--
-- Permissao: chamador precisa ser staff (public.is_admin_or_supervisor(auth.uid()));
-- agente comum e anon recebem 42501. EXECUTE negado a PUBLIC e anon, concedido
-- apenas a authenticated (a checagem de papel acontece dentro da funcao).
-- SECURITY DEFINER com search_path fixo.
--
-- Janelas permitidas: 24, 168 e 720 horas (default 24); qualquer outro valor
-- levanta 22023 (invalid_window_hours) -- mesma regra da ops_metrics.

CREATE OR REPLACE FUNCTION public.ai_jobs_health(p_window_hours integer DEFAULT 24)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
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
$function$;

REVOKE ALL ON FUNCTION public.ai_jobs_health(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_jobs_health(integer) TO authenticated;

COMMENT ON FUNCTION public.ai_jobs_health(integer) IS
  'Fila de trabalhos de IA (2026-12-07): saude de public.ai_jobs na janela de p_window_hours '
  '(24/168/720, default 24). Devolve {window_hours, since, totals:{por status}, '
  'failures:[{error_code, function_name, kind, count, last_at}] (top 20), '
  'queue:{queued, available_now, running, lease_expired, expired, oldest_queued_at} (estado atual), '
  'recent_failures:[... top 20]}. NUNCA devolve payload nem result (carregam texto de conversa). '
  'ai_jobs tem RLS habilitada e nenhuma policy: esta RPC e o unico caminho de leitura para staff. '
  'SECURITY DEFINER, search_path fixo, staff-only (is_admin_or_supervisor); EXECUTE fechado a PUBLIC/anon.';
