-- 20261221130000_x040_religa_job_recompute_purchase_metrics
-- X040: o job `recompute_purchase_metrics` (RFM local) ficou DESABILITADO em producao
-- depois de a funcao ter sido restaurada.
--
-- CAUSA (conferida no banco oficial em 21/12/2026):
--   * 20261103201500 removeu o modulo de pagamentos e fez
--     DROP FUNCTION talkx_recompute_purchase_metrics(integer); a linha do job
--     em talkx_data_jobs ficou orfa.
--   * 20261201120000 (X038) desativou a linha orfa (enabled = false).
--   * 20261205120000 (X040) recriou a funcao lendo talkx_conversions, mas gravou a
--     linha do job com `ON CONFLICT (job) DO NOTHING`; como a linha ja existia
--     desligada, a restauracao nao a religou.
--   * `talkx_run_data_jobs` devolve 'desabilitado' para esse job: o RFM e os
--     atributos de compra (last_purchase_at, orders_count, total_spent, rfm_*)
--     nunca sao recalculados, mesmo com conversoes atribuidas.
--
-- O QUE ESTA MIGRATION FAZ: religa o job (enabled = true, 1x/dia = 1440 min).
-- A rotina existe (X040) e o despachante X036/X041 ja mapeia o job para
-- talkx_recompute_purchase_metrics(500). Nada mais muda.
--
-- NATUREZA: configuracao de job (sem DDL), idempotente.
-- Rollback:
--   UPDATE public.talkx_data_jobs SET enabled = false, updated_at = now()
--    WHERE job = 'recompute_purchase_metrics';

insert into public.talkx_data_jobs (job, interval_minutes, enabled)
values ('recompute_purchase_metrics', 1440, true)
on conflict (job) do update
  set enabled = true,
      interval_minutes = 1440,
      updated_at = now();