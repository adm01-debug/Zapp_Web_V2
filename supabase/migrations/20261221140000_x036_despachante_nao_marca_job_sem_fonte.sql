-- ============================================================================
-- X036 · despachante nao pode marcar `sync_contact_attributes` como cumprido
--
-- SINTOMA MEDIDO EM PRODUCAO (tnnnlkbymytvtqngbbqh, 21/12/2026, via pg_net):
--   `talkx_data_jobs.sync_contact_attributes` (360 min, enabled = true) rodava a
--   cada 15 minutos e devolvia sempre
--     {"processed":0,"updated":0,"batches":0,"failed":0,"skipped":"not_due"}
--   A projecao `talkx_contact_attributes` tinha 4780 linhas e apenas 1 com
--   `crm_synced_at` (10/12); `city`/`state` em 0 linhas. O painel "Jobs de dados"
--   mostrava o job em dia, porque `last_finished_at` era regravado a cada tick.
--
-- CAUSA (arquivo:linha antes desta migration): `public.talkx_run_data_jobs`
--   entrava no ramo do job, NAO chamava rotina nenhuma (so anotava o motivo
--   `fonte externa (edge crm-integration)`) e mesmo assim gravava
--   `last_started_at`/`last_finished_at`. A edge que faz a varredura de verdade
--   (`talkx-data-jobs`) le `last_finished_at` como inicio do intervalo e, ao ver
--   o carimbo fresco do despachante, respondia `not_due` — o job nunca mais
--   varria. Auto-sabotagem: um job que nunca executa renovando o proprio prazo.
--
-- O QUE ESTA MIGRATION MUDA:
--   1. `sync_contact_attributes` sai da lista de rotinas do despachante (o CASE
--      passa a devolver NULL → motivo `sem rotina mapeada para este job`), e
--   2. o despachante deixa de carimbar inicio/fim de job que NAO executou. Quem
--      carimba e quem executa: `attribute_purchases`/`recompute_purchase_metrics`
--      continuam iguais (a rotina roda antes do carimbo de fim); o job da edge
--      passa a ter o intervalo contado a partir da execucao real dela.
--   O agendador `talkx-data-jobs-sync-attrs` (migration 20261201120000, */15)
--   continua sendo o unico disparo do job — nada muda no cron.
--
-- Rollback:
--   Reaplicar a definicao de 20261205183000_x041_atribuicao_restaurada_sobre_conversoes
--   (volta o CASE com sync_contact_attributes e o carimbo incondicional).
--
-- Sem BEGIN/COMMIT de topo: o replay/gateway controla a transacao.
-- ============================================================================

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
    -- sync_contact_attributes NAO entra: a varredura e a edge talkx-data-jobs,
    -- disparada pelo agendador proprio. O despachante nao tem o payload, entao
    -- executar aqui so servia para carimbar um job que nunca rodava.
    v_rotina := CASE v_job.job
                  WHEN 'recompute_purchase_metrics' THEN 'talkx_recompute_purchase_metrics'
                  WHEN 'attribute_purchases'        THEN 'talkx_attribute_purchases'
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
      -- Carimbo so para job que roda de fato: um job que nao executa nao pode
      -- renovar o proprio prazo (era o que travava a varredura de atributos).
      -- Marca o inicio ANTES de rodar: dois ticks concorrentes nao disparam o mesmo job.
      UPDATE public.talkx_data_jobs
         SET last_started_at = now(), updated_at = now()
       WHERE job = v_job.job;

      BEGIN
        IF v_job.job = 'recompute_purchase_metrics' THEN
          PERFORM public.talkx_recompute_purchase_metrics(500);
        ELSIF v_job.job = 'attribute_purchases' THEN
          PERFORM public.talkx_attribute_purchases();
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
  'X036: despachante dos jobs de DADOS do Talk X (talkx_data_jobs). Respeita interval_minutes; p_force ignora o intervalo. X041: mapeia attribute_purchases. X036 r2: nao mapeia sync_contact_attributes (edge talkx-data-jobs) nem carimba job que nao executou.';

REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_run_data_jobs(boolean) TO service_role;
