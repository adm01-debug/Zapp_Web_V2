-- DASH-084 — execução idempotente do relatório agendado (chave por ocorrência).
--
-- Sintoma: `send-scheduled-report` só avançava `last_sent_at`/`next_send_at`
-- DEPOIS de enviar. Duas chamadas simultâneas (cron sobreposto, retry do provedor
-- ou o botão "Enviar agora" junto do cron) liam a mesma config e enviavam o
-- mesmo e-mail duas vezes: o segundo envio não tinha como saber que o primeiro
-- já estava em curso.
--
-- Correção: cada ocorrência tem uma chave e só uma execução pode reivindicá-la.
--   * `occurrence_key` — identifica a ocorrência (ex.: `2026-11-29` para diário,
--     `2026-W48` para semanal). Quem reivindica passa a chave.
--   * `claimed_at` / `claimed_until` — lease: reivindicação em curso. Sem
--     heartbeat, o lease expira e o ciclo volta a ser elegível (execução morta
--     não bloqueia o relatório para sempre).
--   * `last_occurrence_key` — a ocorrência já CONCLUÍDA. Reivindicar a mesma
--     chave de novo depois do envio devolve `claimed = false`.
--
-- `claim_scheduled_report(record_id, occurrence_key, lease_seconds)` é
-- SECURITY DEFINER porque `scheduled_report_configs` só permite INSERT/UPDATE
-- a admin/supervisor; o cron usa a mesma RPC com service_role, e não ganha
-- acesso a nada além desta transição. Não há GRANT para `anon`.
--
-- O histórico de ocorrências NÃO é duplicado: a chave só muda o estado da
-- própria config, sem tabela nova e sem guardar histórico de envios.

ALTER TABLE public.scheduled_report_configs
  ADD COLUMN IF NOT EXISTS occurrence_key text,
  ADD COLUMN IF NOT EXISTS last_occurrence_key text,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS claimed_until timestamptz;

COMMENT ON COLUMN public.scheduled_report_configs.occurrence_key IS
  'DASH-084: ocorrência em curso (ex.: 2026-W48). Reivindicada antes do envio.';
COMMENT ON COLUMN public.scheduled_report_configs.last_occurrence_key IS
  'DASH-084: última ocorrência concluída. Reivindicar de novo devolve claimed = false.';
COMMENT ON COLUMN public.scheduled_report_configs.claimed_until IS
  'DASH-084: fim do lease da execução em curso. Vencido, a ocorrência volta a ser elegível.';

CREATE INDEX IF NOT EXISTS idx_scheduled_report_configs_next_send
  ON public.scheduled_report_configs (next_send_at)
  WHERE is_active;

CREATE OR REPLACE FUNCTION public.claim_scheduled_report(
  p_config_id uuid,
  p_occurrence_key text,
  p_lease_seconds integer DEFAULT 300
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_row public.scheduled_report_configs;
  v_now timestamptz := now();
  v_jwt_role text;
begin
  v_jwt_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  if v_jwt_role <> 'service_role' and not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'Sem permissao para disparar relatorio agendado.' using errcode = 'insufficient_privilege';
  end if;

  if p_config_id is null or p_occurrence_key is null or length(trim(p_occurrence_key)) = 0 then
    raise exception 'claim_scheduled_report: p_config_id e p_occurrence_key obrigatorios' using errcode = '22023';
  end if;
  if p_lease_seconds is null or p_lease_seconds < 10 or p_lease_seconds > 3600 then
    raise exception 'claim_scheduled_report: p_lease_seconds fora da faixa 10..3600' using errcode = '22023';
  end if;

  select * into v_row
    from public.scheduled_report_configs
   where id = p_config_id
   for update;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'not_found');
  end if;

  if not v_row.is_active then
    return jsonb_build_object('claimed', false, 'reason', 'inactive');
  end if;

  -- Já concluída: o mesmo ciclo não roda duas vezes.
  if v_row.last_occurrence_key = p_occurrence_key then
    return jsonb_build_object('claimed', false, 'reason', 'already_sent');
  end if;

  -- Outra execução está com a chave e o lease ainda vale.
  if v_row.occurrence_key = p_occurrence_key
     and v_row.claimed_until is not null
     and v_row.claimed_until > v_now then
    return jsonb_build_object(
      'claimed', false,
      'reason', 'in_progress',
      'claimed_until', v_row.claimed_until
    );
  end if;

  update public.scheduled_report_configs
     set occurrence_key = p_occurrence_key,
         claimed_at = v_now,
         claimed_until = v_now + make_interval(secs => p_lease_seconds)
   where id = p_config_id;

  return jsonb_build_object('claimed', true, 'occurrence_key', p_occurrence_key);
end;
$function$;

COMMENT ON FUNCTION public.claim_scheduled_report(uuid, text, integer) IS
  'DASH-084: reivindica a ocorrencia do relatorio (lease). claimed=false quando ja enviada, em curso ou inativa.';

REVOKE ALL ON FUNCTION public.claim_scheduled_report(uuid, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_scheduled_report(uuid, text, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_scheduled_report(uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_scheduled_report(uuid, text, integer) TO service_role;
