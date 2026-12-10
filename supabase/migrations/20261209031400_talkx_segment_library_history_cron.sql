-- Talk X (C8 · X103) — agenda o retrato diario da biblioteca de segmentos.
--
-- PROBLEMA (medido em producao em 2026-12-09): talkx_refresh_segment_library_history
-- so rodou uma vez, no apply de 20261009063248; nenhum job de cron a chama. A tabela
-- talkx_segment_library_history parou em 8 linhas, ultima counted_on = 2026-10-23,
-- entao novembro e dezembro saem sem dados nas barras de TalkXSegments e o "mes
-- anterior" dos KPIs compara com retrato velho.
--
-- CORRECAO: job diario 04:47 BRT (07:47 UTC), 10 min depois de talkx-segment-counts-daily
-- (07:37), que usa a mesma familia de tabelas. A rotina e SECURITY INVOKER sem guarda de
-- papel e o cron roda como postgres (dono da funcao), igual a talkx_snapshot_segment_counts.
-- Janela de 2 meses (fecha o mes que acabou de virar e atualiza o corrente); idempotente
-- por counted_on (ON CONFLICT DO UPDATE).
--
-- BACKFILL: uma chamada com 8 meses regrava a serie inteira. O ponto parcial de 23/10 fica
-- ao lado do novo de 31/10; talkx_segment_library_stats escolhe o ULTIMO retrato do mes
-- (ORDER BY counted_on DESC LIMIT 1, migration 20261009063248), entao vale o 31/10.
--
-- Sem GRANT novo. Replayavel: o job homonimo e removido e recriado; o backfill e upsert.
-- Rollback: select cron.unschedule('talkx-segment-library-history-daily');

do $$
begin
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where jobname = 'talkx-segment-library-history-daily') then
      perform cron.unschedule('talkx-segment-library-history-daily');
    end if;
    perform cron.schedule(
      'talkx-segment-library-history-daily',
      '47 7 * * *',
      'select public.talkx_refresh_segment_library_history(2)'
    );
  end if;
end
$$;

select public.talkx_refresh_segment_library_history(8) as meses_gravados;
