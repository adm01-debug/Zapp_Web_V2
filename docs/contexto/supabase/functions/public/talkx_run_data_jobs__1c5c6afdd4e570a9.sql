CREATE OR REPLACE FUNCTION public.talkx_run_data_jobs(p_force boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
$function$
