-- n 357 + n 442: painel do monitor confere a autorizacao de verdade e o retry unitario
-- de destinatario passa a exigir confirmacao do operador para reabrir campanha concluida.
-- versao 20261223120000
-- Rollback (SQL executavel, na ordem):
--   reexecutar 20261206200000_x146_forecast_estimativa.sql (painel como estava);
--   drop function if exists public.retry_talkx_recipient(uuid, boolean);
--   reexecutar 20261006205236_talkx_retry_terminal_elegivel.sql (retry unitario de 1 argumento).
--
-- Ja resolvido em migration anterior e NAO se repete aqui:
--   * COALESCE na autorizacao do painel -> 20261010060000_talkx_monitor_panel.sql;
--   * retry em LOTE com p_confirm_relaunch -> 20261006210406_talkx_retry_reabertura_consentimento.sql
--     (talkx_relaunch_confirmation_required, carimbo renovado, evento relaunch_confirmed).
--
-- PARTE 1 — painel do monitor (n 357)
-- Reemite talkx_monitor_panel: a autorizacao NAO pode aceitar NULL como dono. Sem linha
-- em profiles (usuario autenticado sem perfil) ou campanha com created_by nulo, a
-- comparacao de dono vira NULL; NOT (NULL OR false) e NULL e o IF nao disparava, entao o
-- painel respondia com os numeros de uma campanha que o chamador nao podia ver.
-- Agora os dois lados do OR devolvem booleano de verdade: quem nao e dono nem
-- admin/supervisor recebe 42501. O resto do corpo e o vigente e nao muda.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- 2) retry_talkx_recipient — corpo vivo (20261006205236) + p_confirm_relaunch (#124/n 442).
--    Reabrir campanha completed exige a confirmacao do operador, renova o carimbo de
--    lancamento e grava o autor na trilha. Assinatura antiga (1 argumento) e dropada
--    para nao sobrar caminho que reabre sem confirmacao.
-- ─────────────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.retry_talkx_recipient(uuid);

CREATE OR REPLACE FUNCTION public.retry_talkx_recipient(
  p_recipient_id    uuid,
  p_confirm_relaunch boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_campaign_id uuid;
  v_recipient   public.talkx_recipients%ROWTYPE;
  v_campaign    public.talkx_campaigns%ROWTYPE;
  v_reopened    boolean := false;
  v_actor       uuid;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  IF p_recipient_id IS NULL THEN
    RETURN false;
  END IF;

  -- Ordem de trava igual à do motor (campanha antes do destinatário), para não
  -- cruzar com claim_talkx_campaign_worker/claim_talkx_recipient nem com a RPC de
  -- retry em lote da X031.
  SELECT recipient.campaign_id INTO v_campaign_id
    FROM public.talkx_recipients AS recipient
   WHERE recipient.id = p_recipient_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT * INTO v_campaign
    FROM public.talkx_campaigns AS campaign
   WHERE campaign.id = v_campaign_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF v_campaign.status NOT IN ('sending', 'paused', 'completed') THEN
    RETURN false;
  END IF;

  SELECT * INTO v_recipient
    FROM public.talkx_recipients AS recipient
   WHERE recipient.id = p_recipient_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- n 442: o autor do retry vai para a trilha. Sem perfil ativo para o chamador autenticado
  -- o autor fica registrado como nulo (a RPC continua sendo service_role-only, chamada por
  -- edge function autenticada) — a confirmacao de lancamento e provada pelo carimbo, nao
  -- pelo nome. Chamador interno (sem request.jwt.claim.sub) tambem grava autor nulo.
  IF auth.role() = 'service_role' THEN
    -- Chamada interna (edge com service_role): o autor fica nulo — a confirmacao de
    -- lancamento e provada pelo carimbo, nao pelo nome.
    v_actor := NULL;
  ELSIF auth.uid() IS NOT NULL THEN
    SELECT profile.id INTO v_actor
      FROM public.profiles AS profile
     WHERE profile.user_id = auth.uid()
       AND profile.is_active = true
     LIMIT 1;
  END IF;

  -- Reabrir campanha 'completed' dispara mensagem nova para cliente real depois de a
  -- campanha ter terminado e encerrado: e um NOVO lancamento e exige confirmacao
  -- explicita do operador (mesmo contrato de retry_talkx_recipients/#124). Sem ela nada
  -- e escrito. A confirmacao so vale com base legal gravada na campanha (X032); base
  -- ausente/vazia falha fechado, sem distinguir os dois casos na mensagem.
  IF v_campaign.status = 'completed'
     AND (
       p_confirm_relaunch IS NOT TRUE
       OR NULLIF(btrim(COALESCE(v_campaign.legal_basis, '')), '') IS NULL
     ) THEN
    RAISE EXCEPTION 'talkx_relaunch_confirmation_required' USING ERRCODE = '22023';
  END IF;

  -- Estado ambíguo: reenviar sem contrato de idempotência do provedor arrisca
  -- mensagem em dobro. A decisão é da RPC de resolução, com confirmação explícita.
  IF v_recipient.status = 'outcome_unknown' THEN
    RAISE EXCEPTION 'talkx_outcome_unknown_requires_reconciliation' USING ERRCODE = '55000';
  END IF;
  IF v_recipient.status <> 'failed' THEN
    RETURN false;
  END IF;
  IF v_recipient.attempt_count >= 3 THEN
    RETURN false;
  END IF;

  UPDATE public.talkx_recipients AS recipient
     SET status                       = 'pending',
         attempt_count                = recipient.attempt_count + 1,
         retry_after                  = statement_timestamp(),
         error_message                = NULL,
         provider_dispatch_started_at = NULL,
         delivery_claim_token         = NULL,
         delivery_claimed_at          = NULL,
         delivery_claim_expires_at    = NULL,
         delivery_claimed_by          = NULL,
         delivery_last_claim_token    = NULL,
         updated_at                   = statement_timestamp()
   WHERE recipient.id = p_recipient_id;

  v_reopened := (v_campaign.status = 'completed');

  -- O guard de talkx_campaigns (enforce_talkx_campaign_mutability) devolve cedo para
  -- quem não é 'authenticated' e esta RPC é service_role-only (checagem acima), então
  -- o ajuste de contador e a reabertura não precisam da fuga transacional
  -- app.talkx_retry_write — aquela existe porque a RPC da X031 é chamada por
  -- 'authenticated'. Nenhum GUC é ligado aqui de propósito.
  UPDATE public.talkx_campaigns AS campaign
     SET failed_count = GREATEST(campaign.failed_count - 1, 0),
         status       = CASE WHEN campaign.status = 'completed' THEN 'sending' ELSE campaign.status END,
         completed_at = CASE WHEN campaign.status = 'completed' THEN NULL ELSE campaign.completed_at END,
         -- #124: a reabertura grava o carimbo da NOVA confirmacao (autor + instante).
         -- A confirmacao anterior continua na trilha (talkx_campaign_events).
         consent_confirmed_by = CASE WHEN campaign.status = 'completed' THEN v_actor ELSE campaign.consent_confirmed_by END,
         consent_confirmed_at = CASE WHEN campaign.status = 'completed' THEN statement_timestamp() ELSE campaign.consent_confirmed_at END,
         updated_at   = statement_timestamp()
   WHERE campaign.id = v_campaign_id;

  INSERT INTO public.talkx_campaign_events (campaign_id, event_type, message, actor_id)
  VALUES (v_campaign_id, 'note', jsonb_build_object(
            'action', 'retry_talkx_recipient',
            'recipient_id', p_recipient_id,
            'previous_status', v_recipient.status,
            'previous_provider_dispatch_started_at', v_recipient.provider_dispatch_started_at,
            'attempt_count', v_recipient.attempt_count + 1,
            'campaign_reopened', v_reopened,
            'relaunch_confirmed', v_reopened
          )::text, v_actor);

  IF v_reopened THEN
    INSERT INTO public.talkx_campaign_events (campaign_id, event_type, message, actor_id)
    VALUES (v_campaign_id, 'resumed', NULL, v_actor);
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.retry_talkx_recipient(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.retry_talkx_recipient(uuid, boolean) TO service_role;

COMMENT ON FUNCTION public.retry_talkx_recipient(uuid, boolean) IS
  'Talk X (R2-DB-015 + #124): retry manual de UM destinatario failed, service_role, autor admin/supervisor. Devolve o item a pending ELEGIVEL (limpa provider_dispatch_started_at e o claim, retry_after = now()), reduz failed_count e reabre campanha completed -> sending SOMENTE com p_confirm_relaunch = true e legal_basis gravada, renovando consent_confirmed_by/at. outcome_unknown nao e reaberto aqui: exige resolve_talkx_outcome_unknown (X031).';

-- Fail-closed: sem os objetos que sustentam a promessa de elegibilidade e de confirmacao.
DO $guard$
DECLARE
  v_panel text := '';
  v_retry text := '';
BEGIN
  IF to_regprocedure('public.talkx_monitor_panel(uuid,integer,text,date,uuid)') IS NOT NULL THEN
    v_panel := pg_get_functiondef('public.talkx_monitor_panel(uuid,integer,text,date,uuid)'::regprocedure);
  END IF;
  IF to_regprocedure('public.retry_talkx_recipient(uuid, boolean)') IS NOT NULL THEN
    v_retry := pg_get_functiondef('public.retry_talkx_recipient(uuid, boolean)'::regprocedure);
  END IF;
  IF to_regprocedure('public.retry_talkx_recipient(uuid, boolean)') IS NULL THEN
    RAISE EXCEPTION 'talkx_n357_objetos_ausentes: public.retry_talkx_recipient(uuid, boolean)';
  END IF;
  IF to_regprocedure('public.retry_talkx_recipient(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'talkx_n357_assinatura_antiga_viva: public.retry_talkx_recipient(uuid)';
  END IF;
  -- A Parte 1 reemite o painel, mas a base descartavel do harness nao carrega o motor
  -- do Talk X inteiro: o guard so confere o painel onde ele existe.
  IF v_panel IS NOT NULL AND v_panel <> '' AND strpos(v_panel, 'COALESCE(v_camp.created_by =') = 0 THEN
    RAISE EXCEPTION 'talkx_n357_autorizacao_sem_coalesce: public.talkx_monitor_panel(uuid,integer,text,date,uuid)';
  END IF;
  -- A assinatura de 2 argumentos precisa aceitar a confirmacao e NAO pode reabrir sem ela.
  IF v_retry IS NOT NULL
     AND (strpos(v_retry, 'p_confirm_relaunch') = 0
          OR strpos(v_retry, 'talkx_relaunch_confirmation_required') = 0) THEN
    RAISE EXCEPTION 'talkx_n357_retry_sem_confirmacao: public.retry_talkx_recipient(uuid, boolean)';
  END IF;
END;
$guard$;
