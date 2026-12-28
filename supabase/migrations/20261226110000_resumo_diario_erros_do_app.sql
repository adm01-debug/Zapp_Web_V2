-- Resumo diario dos erros do app para os administradores (auditoria do front-end, 25/12/2026).
--
-- CAUSA: o app ja grava os erros do navegador em audit_logs (action = 'client_error'), mas
-- ninguem e avisado: so aparecem para quem abre Telemetria > Navegador.
--
-- MUDANCA: uma vez por dia, as 8h de Sao Paulo, cada admin recebe UMA notificacao no app com o
-- total de erros do dia anterior, quantas pessoas foram afetadas e os tres mais frequentes.
-- Dia sem erro nao gera aviso. Nao cria tabela, nao apaga nada e nao envia nada para fora.
--
-- Idempotencia: dedupe_key 'client-errors:<dia>' + ux_notifications_user_dedupe_key.
-- So admin recebe porque audit_logs so e legivel por admin.
--
-- rollback: SELECT cron.unschedule('client-errors-daily-digest');
-- rollback: DROP FUNCTION IF EXISTS public.notify_client_errors_daily();

CREATE OR REPLACE FUNCTION public.notify_client_errors_daily()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dia     date := (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1;
  v_inicio  timestamptz := v_dia::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_fim     timestamptz := (v_dia + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_total   integer;
  v_pessoas integer;
  v_top     text;
  v_count   integer;
BEGIN
  SELECT count(*), count(DISTINCT user_id) INTO v_total, v_pessoas
  FROM public.audit_logs
  WHERE action = 'client_error' AND created_at >= v_inicio AND created_at < v_fim;

  IF v_total = 0 THEN
    RETURN 0;
  END IF;

  SELECT string_agg(t.msg || ' (' || t.n || 'x)', '; ' ORDER BY t.n DESC, t.msg) INTO v_top
  FROM (
    SELECT left(regexp_replace(
             coalesce(nullif(btrim(details->>'message'), ''), 'sem mensagem'),
             '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}|[0-9]+', '#', 'g'), 120) AS msg,
           count(*) AS n
    FROM public.audit_logs
    WHERE action = 'client_error' AND created_at >= v_inicio AND created_at < v_fim
    GROUP BY 1
    ORDER BY 2 DESC, 1
    LIMIT 3
  ) t;

  INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
  SELECT DISTINCT ur.user_id,
         CASE WHEN v_total = 1 THEN '1 erro no app em ' ELSE v_total || ' erros no app em ' END
           || to_char(v_dia, 'DD/MM'),
         'Pessoas afetadas: ' || v_pessoas || '. Mais frequentes: ' || v_top
           || '. Veja em Telemetria, aba Navegador.',
         'client_errors_daily',
         jsonb_build_object('dia', v_dia, 'total', v_total, 'pessoas', v_pessoas),
         'client-errors:' || v_dia
  FROM public.user_roles ur
  WHERE ur.role = 'admin'
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_client_errors_daily() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_client_errors_daily() TO service_role;

DO $agenda$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'client-errors-daily-digest',
      '0 11 * * *',
      $cron$SELECT public.notify_client_errors_daily()$cron$
    );
  END IF;
END
$agenda$;
