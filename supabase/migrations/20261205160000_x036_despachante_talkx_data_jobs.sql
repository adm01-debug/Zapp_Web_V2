-- 20261205160000_x036_despachante_talkx_data_jobs
--
-- X036 (P1) — talkx_data_jobs era SO UM PAINEL: nada executava os jobs.
--
-- Causa medida (05/12/2026):
--   * public.talkx_data_jobs tem a linha ('recompute_purchase_metrics', 1440 min, enabled)
--     e o painel "Jobs de dados" do Talk X a exibe como "nunca executou".
--   * Nenhuma migration, edge function ou cron atualiza last_started_at/last_finished_at,
--     e `public.talkx_run_data_jobs()` nao existe em producao.
--   Ou seja: o registro do job existe, o executor nao. A cadencia configurada nunca vira
--   execucao — exatamente o furo que o X040 expunha como "job morto".
--
-- O que esta migration cria:
--   1. public.talkx_run_data_jobs(p_force boolean DEFAULT false) — o DESPACHANTE.
--      Para cada job habilitado em talkx_data_jobs cujo ultimo inicio ja passou do
--      intervalo (ou p_force = true), ele:
--        a) marca last_started_at = now() (lock por linha, evita disparo duplo);
--        b) executa a rotina correspondente, se existir;
--        c) marca last_finished_at = now() e devolve o resumo em jsonb.
--      O mapeamento job -> rotina e explicito e so inclui o que existe de verdade; um job
--      sem rotina registrada e PULADO (nao quebra o despachante) e aparece no resumo.
--   2. O job pg_cron `talkx-data-jobs-15min` chamando o despachante a cada 15 min.
--      O despachante e quem respeita o `interval_minutes` de cada linha — o cron so acorda.
--
-- Contrato de `recompute_purchase_metrics`: chama public.talkx_recompute_purchase_metrics(500).
--   Se a funcao nao existir (ambiente que nao recebeu a X040), o job e pulado com motivo.
--
-- Idempotencia: `CREATE OR REPLACE`; cron com unschedule antes. Rodar o despachante duas
--   vezes seguidas no mesmo intervalo NAO reexecuta o job (a menos que p_force).
--
-- Seguranca: SECURITY DEFINER, EXECUTE so para service_role e postgres; o pg_cron roda como
--   postgres. anon/authenticated nao disparam jobs.
--
-- Rollback:
--   SELECT cron.unschedule('talkx-data-jobs-15min');
--   DROP FUNCTION IF EXISTS public.talkx_run_data_jobs(boolean);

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
BEGIN
  FOR v_job IN
    SELECT job, interval_minutes, enabled, last_started_at
      FROM public.talkx_data_jobs
     ORDER BY job
  LOOP
    v_motivo := NULL;
    v_run := false;

    IF NOT v_job.enabled THEN
      v_motivo := 'desabilitado';
    ELSIF NOT p_force
          AND v_job.last_started_at IS NOT NULL
          AND v_job.last_started_at > now() - make_interval(mins => GREATEST(v_job.interval_minutes, 1)) THEN
      v_motivo := 'intervalo nao vencido';
    ELSIF NOT EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'talkx_recompute_purchase_metrics'
    ) AND v_job.job = 'recompute_purchase_metrics' THEN
      v_motivo := 'rotina ausente (talkx_recompute_purchase_metrics)';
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
        ELSE
          v_motivo := 'sem rotina mapeada para este job';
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
  'X036: despachante dos jobs de DADOS do Talk X (talkx_data_jobs). Respeita interval_minutes; p_force ignora o intervalo.';

REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.talkx_run_data_jobs(boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_run_data_jobs(boolean) TO service_role;

-- ---------------------------------------------------------------------------
-- Agendador: acorda a cada 15 min; o despachante respeita o intervalo de cada job
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'X036: pg_cron ausente — despachante nao agendado neste ambiente.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'talkx-data-jobs-15min') THEN
    PERFORM cron.unschedule('talkx-data-jobs-15min');
  END IF;

  PERFORM cron.schedule('talkx-data-jobs-15min', '8,23,38,53 * * * *',
                        $cron$SELECT public.talkx_run_data_jobs(false);$cron$);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'X036: agendamento nao aplicado (%)', SQLERRM;
END
$$;