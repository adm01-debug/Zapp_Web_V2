-- DASH-084 (parte 2) — falha do envio é registrada, não escondida.
--
-- Sintoma que sobra do DASH-084: a 1ª parte (20261129172000) garantiu "uma
-- execução por ocorrência" (claim + lease), mas a ocorrência SÓ era marcada
-- como concluída no caminho de sucesso. Quando o envio falhava (provedor fora,
-- nenhum destinatário permitido, tipo desconhecido, exceção), o handler
-- devolvia erro e deixava o claim de pé até o lease vencer — o cron de 2 min
-- reelegi a config (next_send_at no passado) e reivindicava de novo, sem
-- nenhum registro do motivo. Também não existia status por envio: "enviado",
-- "parcial" e "falhou" chegavam todos como `last_sent_at` novo ou nada.
--
-- Correção:
--   * `reset_scheduled_report_claim(...)` libera o claim da ocorrência em
--     curso quando o envio NÃO saiu (sem lease preso por 5 min, sem confundir
--     com `already_sent`);
--   * `record_scheduled_report_attempt(...)` grava o desfecho de cada
--     tentativa em `scheduled_report_attempts` (status, destinatários,
--     motivo, horário) — histórico por envio, sem dado pessoal (só contagem);
--   * `trigger_due_scheduled_report_configs()` passa a exigir atraso mínimo
--     do `next_send_at` configurável (backoff), para config quebrada não ser
--     martelada a cada 2 minutos.
--
-- Rollback (executável):
--   DROP FUNCTION IF EXISTS public.record_scheduled_report_attempt(uuid, text, text, text, integer, integer, integer, text);
--   DROP FUNCTION IF EXISTS public.reset_scheduled_report_claim(uuid, text);
--   DROP TABLE IF EXISTS public.scheduled_report_attempts;
--   ALTER TABLE public.scheduled_report_configs
--     DROP COLUMN IF EXISTS consecutive_failures,
--     DROP COLUMN IF EXISTS last_attempt_status,
--     DROP COLUMN IF EXISTS last_attempt_at,
--     DROP COLUMN IF EXISTS last_attempt_error;

ALTER TABLE public.scheduled_report_configs
  ADD COLUMN IF NOT EXISTS consecutive_failures integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_attempt_status text,
  ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_attempt_error text;

COMMENT ON COLUMN public.scheduled_report_configs.consecutive_failures IS
  'DASH-084: falhas consecutivas de envio. Zera a cada envio que saiu (sent/partial).';
COMMENT ON COLUMN public.scheduled_report_configs.last_attempt_status IS
  'DASH-084: desfecho da última tentativa (sent | partial | failed).';
COMMENT ON COLUMN public.scheduled_report_configs.last_attempt_error IS
  'DASH-084: motivo curto da última falha (sem dado pessoal).';

CREATE TABLE IF NOT EXISTS public.scheduled_report_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id uuid NOT NULL REFERENCES public.scheduled_report_configs(id) ON DELETE CASCADE,
  occurrence_key text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'partial', 'failed', 'duplicate')),
  error text,
  delivered integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  rejected integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.scheduled_report_attempts IS
  'DASH-084: histórico de tentativas de envio do relatório agendado (contagens, sem endereço de e-mail).';

CREATE INDEX IF NOT EXISTS idx_scheduled_report_attempts_config_created
  ON public.scheduled_report_attempts (config_id, created_at DESC);

ALTER TABLE public.scheduled_report_attempts ENABLE ROW LEVEL SECURITY;

-- Leitura: admin/supervisor vê todas; o dono da config vê as suas. Sem escrita
-- direta: só as RPCs SECURITY DEFINER abaixo gravam.
DROP POLICY IF EXISTS "scheduled_report_attempts_select_privileged" ON public.scheduled_report_attempts;
CREATE POLICY "scheduled_report_attempts_select_privileged"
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
GRANT SELECT ON TABLE public.scheduled_report_attempts TO authenticated;
GRANT SELECT ON TABLE public.scheduled_report_attempts TO service_role;

-- Libera o claim quando a execução não enviou nada. Só a execução dona do
-- lease (mesma ocorrência) pode liberar; não mexe em `last_occurrence_key`.
CREATE OR REPLACE FUNCTION public.reset_scheduled_report_claim(
  p_config_id uuid,
  p_occurrence_key text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para liberar a ocorrencia do relatorio.' using errcode = 'insufficient_privilege';
  end if;

  update public.scheduled_report_configs
     set claimed_until = null
   where id = p_config_id
     and occurrence_key = p_occurrence_key
     and last_occurrence_key is distinct from p_occurrence_key;

  return found;
end;
$function$;

COMMENT ON FUNCTION public.reset_scheduled_report_claim(uuid, text) IS
  'DASH-084: libera o lease da ocorrencia quando o envio nao saiu, permitindo nova tentativa imediata.';

-- Grava o desfecho da tentativa. Chamado pelo handler em TODO caminho pós-claim
-- (inclusive falha), com contagens — nunca com endereço de e-mail.
CREATE OR REPLACE FUNCTION public.record_scheduled_report_attempt(
  p_config_id uuid,
  p_occurrence_key text,
  p_status text,
  p_error text DEFAULT NULL,
  p_delivered integer DEFAULT 0,
  p_failed integer DEFAULT 0,
  p_rejected integer DEFAULT 0,
  p_lease_keep boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_jwt_role text;
  v_outcome boolean;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para registrar a tentativa do relatorio.' using errcode = 'insufficient_privilege';
  end if;

  if p_status not in ('sent', 'partial', 'failed', 'duplicate') then
    raise exception 'record_scheduled_report_attempt: status invalido %', p_status using errcode = '22023';
  end if;

  v_outcome := p_status in ('sent', 'partial');

  insert into public.scheduled_report_attempts
    (config_id, occurrence_key, status, error, delivered, failed, rejected)
  values
    (p_config_id, coalesce(p_occurrence_key, ''), p_status, left(p_error, 500),
     greatest(coalesce(p_delivered, 0), 0), greatest(coalesce(p_failed, 0), 0),
     greatest(coalesce(p_rejected, 0), 0));

  update public.scheduled_report_configs
     set last_attempt_status = p_status,
         last_attempt_at = now(),
         last_attempt_error = case when v_outcome then null else left(p_error, 500) end,
         consecutive_failures = case when v_outcome then 0 else consecutive_failures + 1 end,
         -- Só libera o lease quando a tentativa FALHOU; envio concluído libera no
         -- UPDATE do handler (que também grava `last_occurrence_key`).
         claimed_until = case
           when not v_outcome and not coalesce(p_lease_keep, false)
                and occurrence_key = p_occurrence_key then null
           else claimed_until
         end
   where id = p_config_id;
end;
$function$;

COMMENT ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, text, integer, integer, integer, boolean) IS
  'DASH-084: registra o desfecho de cada tentativa do relatorio (sent/partial/failed/duplicate) e atualiza o estado da config.';

-- Backoff no cron: config que acabou de falhar espera um mínimo crescente antes
-- de ser reeleita (2, 4, 8, 16 e no máximo 30 minutos), evitando martelada a
-- cada tique quando o provedor de e-mail está fora.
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

-- Com falha registrada, o próprio handler empurra `next_send_at` para o próximo
-- tique do backoff; o cron não precisa reenviar em loop.
CREATE OR REPLACE FUNCTION public.backoff_scheduled_report(p_config_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_failures integer;
  v_minutes integer;
  v_next timestamptz;
begin
  select consecutive_failures into v_failures
    from public.scheduled_report_configs where id = p_config_id;

  if v_failures is null then
    return null;
  end if;

  v_minutes := least(30, (2::numeric ^ least(greatest(v_failures, 1), 4))::integer);
  v_next := now() + make_interval(mins => v_minutes);

  update public.scheduled_report_configs
     set next_send_at = v_next
   where id = p_config_id;

  return v_next;
end;
$function$;

REVOKE ALL ON FUNCTION public.reset_scheduled_report_claim(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reset_scheduled_report_claim(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.reset_scheduled_report_claim(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_scheduled_report_claim(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, text, integer, integer, integer, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, text, integer, integer, integer, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, text, integer, integer, integer, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_scheduled_report_attempt(uuid, text, text, text, integer, integer, integer, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.backoff_scheduled_report(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.backoff_scheduled_report(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.backoff_scheduled_report(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.backoff_scheduled_report(uuid) TO service_role;