-- DASH-084 (parte 2) — o desfecho de cada envio fica registrado, e a falha tem backoff.
--
-- Sintoma: o claim idempotente (`20261129172000`) só marcava a ocorrência como
-- concluída quando o envio dava certo. Numa falha (Resend recusando, nenhum
-- destinatário aceito, config quebrada), `last_occurrence_key` não avançava:
-- o cron de 2 minutos reelegia a MESMA config a cada ciclo, sem nenhum registro
-- do que aconteceu. O dono do relatório não tinha como saber que falhou, e o
-- fornecedor recebia nova tentativa a cada 120 s, sem limite.
--
-- Correção:
--   * `scheduled_report_attempts`: uma linha por tentativa (ocorrência, status,
--     entregues/total/falhas, código HTTP, erro). RLS: admin/supervisor ou dono
--     da config leem; só as RPCs de serviço gravam.
--   * `scheduled_report_configs.consecutive_failures` / `last_attempt_*`:
--     espelho do último desfecho para a tela e para a eleição do cron.
--   * `record_scheduled_report_attempt(...)`: grava a tentativa e atualiza o
--     espelho; sucesso zera as falhas.
--   * `release_scheduled_report_claim(...)`: devolve a ocorrência e o lease
--     quando a edge não conseguiu nem começar (ex.: config sumiu).
--   * `backoff_scheduled_report(...)`: 2, 4, 8 e 16 minutos, teto de 30, somados
--     ao `next_send_at`, e incrementa `consecutive_failures`.
--   * `trigger_due_scheduled_report_configs()` recriado: config que já falhou no
--     ciclo (`consecutive_failures > 0`) só é eleita depois do backoff — o envio
--     manual ("Enviar agora") continua passando por cima.
--
-- Rollback (executável): reaplicar
--   supabase/migrations/20261129172000_dash084_execucao_idempotente.sql
-- e depois `DROP TABLE public.scheduled_report_attempts;` e
-- `ALTER TABLE public.scheduled_report_configs DROP COLUMN consecutive_failures,
--  DROP COLUMN last_attempt_at, DROP COLUMN last_attempt_status,
--  DROP COLUMN last_attempt_error;`.

ALTER TABLE public.scheduled_report_configs
  ADD COLUMN IF NOT EXISTS consecutive_failures integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_attempt_status text,
  ADD COLUMN IF NOT EXISTS last_attempt_error text;

COMMENT ON COLUMN public.scheduled_report_configs.consecutive_failures IS
  'DASH-084: quantas tentativas seguidas falharam; > 0 bloqueia a eleicao pelo cron ate o backoff vencer.';

CREATE TABLE IF NOT EXISTS public.scheduled_report_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id uuid NOT NULL REFERENCES public.scheduled_report_configs (id) ON DELETE CASCADE,
  occurrence_key text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'partial', 'failed', 'duplicate')),
  delivered integer NOT NULL DEFAULT 0 CHECK (delivered >= 0),
  total integer NOT NULL DEFAULT 0 CHECK (total >= 0),
  failed integer NOT NULL DEFAULT 0 CHECK (failed >= 0),
  http_status integer,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.scheduled_report_attempts IS
  'DASH-084: uma linha por tentativa de envio do relatorio agendado (enviado, parcial, falho ou ja enviado no ciclo).';
COMMENT ON COLUMN public.scheduled_report_attempts.status IS
  'sent = entregue a todos; partial = parte entregue; failed = nada entregue; duplicate = ciclo ja concluido.';

CREATE INDEX IF NOT EXISTS idx_scheduled_report_attempts_config
  ON public.scheduled_report_attempts (config_id, created_at DESC);

ALTER TABLE public.scheduled_report_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "scheduled_report_attempts_select_scope" ON public.scheduled_report_attempts;
CREATE POLICY "scheduled_report_attempts_select_scope"
  ON public.scheduled_report_attempts
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin_or_supervisor(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.scheduled_report_configs c
      WHERE c.id = scheduled_report_attempts.config_id
        AND c.created_by = auth.uid()
    )
  );

REVOKE ALL ON TABLE public.scheduled_report_attempts FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.scheduled_report_attempts FROM authenticated;
GRANT SELECT ON TABLE public.scheduled_report_attempts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.scheduled_report_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.release_scheduled_report_claim(p_config_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para liberar relatorio agendado.' using errcode = 'insufficient_privilege';
  end if;

  update public.scheduled_report_configs
     set occurrence_key = null,
         claimed_at = null,
         claimed_until = null
   where id = p_config_id;

  return jsonb_build_object('released', found);
end;
$function$;

COMMENT ON FUNCTION public.release_scheduled_report_claim(uuid) IS
  'DASH-084: devolve a ocorrencia e o lease quando a execucao nao chegou a enviar (config ausente, erro antes do envio).';

CREATE OR REPLACE FUNCTION public.record_scheduled_report_attempt(
  p_config_id uuid,
  p_occurrence_key text,
  p_status text,
  p_delivered integer DEFAULT 0,
  p_total integer DEFAULT 0,
  p_failed integer DEFAULT 0,
  p_http_status integer DEFAULT NULL,
  p_error text DEFAULT NULL,
  p_advance_occurrence boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
  v_attempt_id uuid;
  v_success boolean := p_status IN ('sent', 'duplicate');
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para registrar envio de relatorio.' using errcode = 'insufficient_privilege';
  end if;

  if p_config_id is null or p_occurrence_key is null then
    raise exception 'record_scheduled_report_attempt: p_config_id e p_occurrence_key obrigatorios' using errcode = '22023';
  end if;
  if p_status not in ('sent', 'partial', 'failed', 'duplicate') then
    raise exception 'record_scheduled_report_attempt: p_status invalido (%)', p_status using errcode = '22023';
  end if;

  insert into public.scheduled_report_attempts (
    config_id, occurrence_key, status, delivered, total, failed, http_status, error
  ) values (
    p_config_id, p_occurrence_key, p_status,
    coalesce(p_delivered, 0), coalesce(p_total, 0), coalesce(p_failed, 0),
    p_http_status, left(nullif(p_error, ''), 500)
  )
  returning id into v_attempt_id;

  update public.scheduled_report_configs
     set last_attempt_at = now(),
         last_attempt_status = p_status,
         last_attempt_error = left(nullif(p_error, ''), 500),
         consecutive_failures = case when v_success then 0 else consecutive_failures + 1 end,
         occurrence_key = case when p_advance_occurrence then null else occurrence_key end,
         claimed_at = case when p_advance_occurrence then null else claimed_at end,
         claimed_until = case when p_advance_occurrence then null else claimed_until end,
         last_occurrence_key = case when p_advance_occurrence then p_occurrence_key else last_occurrence_key end
   where id = p_config_id;

  return jsonb_build_object('attempt_id', v_attempt_id, 'status', p_status, 'success', v_success);
end;
$function$;

COMMENT ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, integer, integer, integer, integer, text, boolean) IS
  'DASH-084: grava o desfecho da tentativa e espelha em scheduled_report_configs. Sucesso zerado as falhas seguidas.';

CREATE OR REPLACE FUNCTION public.backoff_scheduled_report(p_config_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
  v_failures integer;
  v_minutes integer;
  v_next timestamptz;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para reagendar relatorio.' using errcode = 'insufficient_privilege';
  end if;

  select consecutive_failures into v_failures
    from public.scheduled_report_configs
   where id = p_config_id
   for update;

  if not found then
    return null;
  end if;

  -- 2, 4, 8, 16 minutos... com teto de 30: a falha nunca vira tempestade.
  v_minutes := least(30, (2 ^ least(greatest(v_failures, 1), 5))::integer);
  v_next := now() + make_interval(mins => v_minutes);

  update public.scheduled_report_configs
     set next_send_at = v_next
   where id = p_config_id;

  return v_next;
end;
$function$;

COMMENT ON FUNCTION public.backoff_scheduled_report(uuid) IS
  'DASH-084: adia a proxima tentativa do relatorio (2,4,8,16 min, teto 30) depois de uma falha registrada.';

CREATE OR REPLACE FUNCTION public.trigger_due_scheduled_report_configs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_config_id uuid;
  v_cron_secret text;
BEGIN
  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'scheduled_report_cron_secret' LIMIT 1;

  FOR v_config_id IN
    SELECT id FROM public.scheduled_report_configs
    WHERE is_active
      AND frequency IN ('daily', 'weekly', 'biweekly', 'monthly')
      AND (next_send_at IS NULL OR next_send_at <= now())
      -- DASH-084: falha registrada segura o ciclo ate o backoff do next_send_at vencer.
      AND consecutive_failures = 0
    ORDER BY created_at
    LIMIT 20
  LOOP
    PERFORM net.http_post(
      url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/send-scheduled-report',
      body := jsonb_build_object('configId', v_config_id::text),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', v_cron_secret
      ),
      timeout_milliseconds := 30000
    );
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.release_scheduled_report_claim(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_scheduled_report_claim(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, integer, integer, integer, integer, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, integer, integer, integer, integer, text, boolean) FROM anon;
REVOKE ALL ON FUNCTION public.backoff_scheduled_report(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.backoff_scheduled_report(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.release_scheduled_report_claim(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_scheduled_report_claim(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, integer, integer, integer, integer, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, integer, integer, integer, integer, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.backoff_scheduled_report(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.backoff_scheduled_report(uuid) TO service_role;
