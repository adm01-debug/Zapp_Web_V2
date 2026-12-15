-- 20261205183000_x041_atribuicao_restaurada_sobre_conversoes
--
-- X041 (P1) ? "Negocio ganho vira conversao; receita e ROI". Estado medido em producao
-- (tnnnlkbymytvtqngbbqh, 05/12/2026):
--   * talkx_campaign_revenue existe e a UI ja a exibe (card de receita/ROI por campanha);
--   * talkx_conversions aceita source='deal' e talkx_settings.attribution_window_days=30;
--   * porem public.talkx_attribute_purchases foi DROPADA por 20261103201500 (remocao do
--     modulo de pagamentos) e nada mais grava conversao 'deal';
--   * talkx_conversions esta VAZIA e o job de dados nao tem rotina de atribuicao.
--   Ou seja: a receita/ROI nunca enxerga venda, porque nenhuma venda vira conversao.
--   Trabalho parcial orfao, exatamente o caso X040 (mesma origem, mesma causa).
--
-- POR QUE A FONTE E talkx_conversions E NAO sales_deals:
--   medido no mesmo dia: public.sales_deals tem 0 linhas. Ligar a atribuicao a uma tabela
--   vazia so trocaria "funcao ausente" por "funcao que nunca acha nada". A fonte local de
--   venda que o ZAPP realmente produz e talkx_conversions (a conversao ja gravada por
--   record_talkx_conversion, ligada a contato por talkx_recipients.contact_id) ? a mesma
--   fonte que a X040 usou para o RFM. Quando sales_deals passar a receber negocios, a
--   atribuicao de deals do CRM e um ramo adicional, nao uma troca.
--
-- O que esta migration cria:
--   1. public.talkx_attribute_purchases(p_since timestamptz DEFAULT NULL, p_limit integer DEFAULT 5000)
--      Atribuicao por ULTIMO TOQUE dentro de attribution_window_days:
--        para cada conversao de venda (source <> 'deal', value > 0) ainda sem conversao
--        'deal' correspondente, procura o envio mais recente ao MESMO contato que ocorreu
--        ANTES do fato e dentro da janela; grava record_talkx_conversion(..., 'deal',
--        external_ref = 'conv:<id da conversao de venda>', recipient_id = <envio>,
--        occurred_at = <momento da venda>).
--      O external_ref carrega o id da conversao de origem, entao reexecutar NAO duplica
--      (o NOT EXISTS filtra) e a trilha fica auditavel.
--   2. job 'attribute_purchases' no catalogo talkx_data_jobs (cadencia = janela de atribuicao)
--      e o despachante X036 passa a executar a rotina.
--
-- Idempotencia: reexecutar devolve attributed = 0 quando nada mudou. A janela e lida de
--   talkx_settings.attribution_window_days (default 30).
--
-- Seguranca: SECURITY DEFINER (chama record_talkx_conversion, que exige service_role);
--   EXECUTE so para service_role ? anon/authenticated nao disparam atribuicao.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.talkx_attribute_purchases(timestamptz, integer);
--   DELETE FROM public.talkx_data_jobs WHERE job = 'attribute_purchases';

-- ---------------------------------------------------------------------------
-- 1. Atribuicao por ultimo toque sobre a conversao de venda ja registrada
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.talkx_attribute_purchases(timestamptz);

CREATE OR REPLACE FUNCTION public.talkx_attribute_purchases(
  p_since timestamptz DEFAULT NULL,
  p_limit integer DEFAULT 5000
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_window_days integer;
  v_since       timestamptz;
  v_scanned     integer := 0;
  v_attributed  integer := 0;
  v_no_touch    integer := 0;
  v_duplicate   integer := 0;
  v_rejected    integer := 0;
  v_sale        record;
  v_recipient   record;
  v_result      jsonb;
BEGIN
  v_window_days := COALESCE(
    (SELECT NULLIF(value #>> '{}', '')::integer
       FROM public.talkx_settings WHERE key = 'attribution_window_days'),
    30
  );
  IF v_window_days < 0 THEN
    RAISE EXCEPTION 'talkx_attribution_window_invalid' USING ERRCODE = '22023';
  END IF;

  IF p_limit IS NULL OR p_limit <= 0 THEN
    RAISE EXCEPTION 'talkx_attribution_limit_invalid' USING ERRCODE = '22023';
  END IF;

  v_since := COALESCE(p_since, now() - (v_window_days || ' days')::interval);

  FOR v_sale IN
    SELECT c.id, c.occurred_at, c.value, c.currency,
           r.contact_id
      FROM public.talkx_conversions c
      JOIN public.talkx_recipients r ON r.id = c.recipient_id
     WHERE COALESCE(c.source, '') <> 'deal'
       AND COALESCE(c.value, 0) > 0
       AND r.contact_id IS NOT NULL
       AND c.occurred_at >= v_since
       AND NOT EXISTS (
             SELECT 1
               FROM public.talkx_conversions d
              WHERE d.source = 'deal'
                AND d.external_ref = 'conv:' || c.id::text
           )
     ORDER BY c.occurred_at, c.id
     LIMIT p_limit
  LOOP
    v_scanned := v_scanned + 1;

    -- Ultimo toque: o envio mais recente ao MESMO contato, anterior a venda e dentro da
    -- janela. Uma venda conta para uma unica campanha.
    SELECT r.id, r.campaign_id
      INTO v_recipient
      FROM public.talkx_recipients r
     WHERE r.contact_id = v_sale.contact_id
       AND r.sent_at IS NOT NULL
       AND r.sent_at <= v_sale.occurred_at
       AND r.sent_at >= v_sale.occurred_at - (v_window_days || ' days')::interval
     ORDER BY r.sent_at DESC, r.id
     LIMIT 1;

    IF NOT FOUND THEN
      v_no_touch := v_no_touch + 1;
      CONTINUE;
    END IF;

    BEGIN
      v_result := public.record_talkx_conversion(
        v_recipient.campaign_id,
        'conv:' || v_sale.id::text,
        COALESCE(v_sale.value, 0),
        'deal',
        COALESCE(v_sale.currency, 'BRL'),
        NULL,
        v_recipient.id,
        v_sale.occurred_at,
        jsonb_build_object(
          'conversion_id', v_sale.id,
          'recipient_id',  v_recipient.id,
          'window_days',   v_window_days,
          'model',         'last_touch'
        )
      );
    EXCEPTION
      WHEN invalid_parameter_value OR check_violation THEN
        -- Uma venda invalida nao pode travar o lote inteiro de atribuicao.
        -- record_talkx_conversion usa SQLSTATE 22023 para valor negativo, valor acima de
        -- conversion_max_value e occurred_at no futuro.
        v_rejected := v_rejected + 1;
        CONTINUE;
    END;

    IF v_result ->> 'status' = 'recorded' THEN
      v_attributed := v_attributed + 1;
    ELSE
      v_duplicate := v_duplicate + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'scanned',          v_scanned,
    'attributed',       v_attributed,
    'skipped_no_touch', v_no_touch,
    'duplicates',       v_duplicate,
    'rejected',         v_rejected,
    'since',            v_since,
    'window_days',      v_window_days
  );
END;
$function$;

COMMENT ON FUNCTION public.talkx_attribute_purchases(timestamptz, integer) IS
  'X041: atribui a venda ja registrada em talkx_conversions ao ultimo envio dentro da janela, gravando a conversao de origem ''deal'' que alimenta receita e ROI por campanha.';

REVOKE ALL ON FUNCTION public.talkx_attribute_purchases(timestamptz, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.talkx_attribute_purchases(timestamptz, integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_attribute_purchases(timestamptz, integer) TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Catalogo de jobs + mapeamento no despachante X036
-- ---------------------------------------------------------------------------
INSERT INTO public.talkx_data_jobs (job, interval_minutes, enabled)
VALUES ('attribute_purchases', 360, true)
ON CONFLICT (job) DO NOTHING;

CREATE OR REPLACE FUNCTION public.talkx_run_data_jobs(p_force boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_job    record;
  v_run    boolean;
  v_motivo text;
  v_resumo jsonb := '[]'::jsonb;
  v_rotina text;
BEGIN
  FOR v_job IN
    SELECT job, interval_minutes, enabled, last_started_at
      FROM public.talkx_data_jobs
     ORDER BY job
  LOOP
    v_motivo := NULL;
    v_run := false;
    v_rotina := CASE v_job.job
                  WHEN 'recompute_purchase_metrics' THEN 'talkx_recompute_purchase_metrics'
                  WHEN 'attribute_purchases'        THEN 'talkx_attribute_purchases'
                  WHEN 'sync_contact_attributes'    THEN 'talkx_apply_contact_attributes_batch'
                END;

    IF NOT v_job.enabled THEN
      v_motivo := 'desabilitado';
    ELSIF v_rotina IS NULL THEN
      v_motivo := 'sem rotina mapeada para este job';
    ELSIF NOT p_force
          AND v_job.last_started_at IS NOT NULL
          AND v_job.last_started_at > now() - make_interval(mins => GREATEST(v_job.interval_minutes, 1)) THEN
      v_motivo := 'intervalo nao vencido';
    ELSIF NOT EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = v_rotina
    ) THEN
      v_motivo := 'rotina ausente (' || v_rotina || ')';
    ELSE
      v_run := true;
    END IF;

    IF v_run THEN
      -- Marca o inicio ANTES de rodar: dois ticks concorrentes nao disparam o mesmo job.
      UPDATE public.talkx_data_jobs
         SET last_started_at = now(), updated_at = now()
       WHERE job = v_job.job;

      BEGIN
        IF v_job.job = 'recompute_purchase_metrics' THEN
          PERFORM public.talkx_recompute_purchase_metrics(500);
        ELSIF v_job.job = 'attribute_purchases' THEN
          PERFORM public.talkx_attribute_purchases();
        ELSIF v_job.job = 'sync_contact_attributes' THEN
          -- A fonte e o CRM (edge crm-integration); o despachante nao tem o payload,
          -- entao o job so e marcado como verificado: a rotina de lote exige linhas.
          v_motivo := 'fonte externa (edge crm-integration)';
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_motivo := 'erro: ' || SQLERRM;
      END;

      UPDATE public.talkx_data_jobs
         SET last_finished_at = now(), updated_at = now()
       WHERE job = v_job.job;
    END IF;

    v_resumo := v_resumo || jsonb_build_object(
      'job', v_job.job,
      'executou', v_run,
      'motivo', v_motivo
    );
  END LOOP;

  RETURN jsonb_build_object('at', now(), 'jobs', v_resumo);
END;
$function$;

COMMENT ON FUNCTION public.talkx_run_data_jobs(boolean) IS
  'X036: despachante dos jobs de DADOS do Talk X (talkx_data_jobs). Respeita interval_minutes; p_force ignora o intervalo. X041: mapeia attribute_purchases.';

REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_run_data_jobs(boolean) TO service_role;
