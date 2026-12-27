-- O banco do Zapp caiu por 55 minutos em 22/12: máquina pequena, 60 conexões, e nos minutos 0, 15, 30 e
-- 45 mais de 20 rotinas disparavam no mesmo segundo. Aqui elas se espalham pelo relógio, cinco que não
-- precisam de minuto a minuto passam a cada 5, e uma que chama função inexistente é desligada.
-- Nenhuma rotina é apagada e nenhum comando muda: só o horário e o ligado/desligado.
-- Horários anteriores, para voltar: ao lado de cada linha.
DO $$
DECLARE
  r record;
  v_jobid bigint;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      -- mesma frequência, outro minuto
      ('slamon-monitor',                   '3,18,33,48 * * * *'),   -- */15 * * * *
      ('sla-escalation-5min',              '1-56/5 * * * *'),       -- */5 * * * *
      ('ce35-ops-alertas',                 '6-56/10 * * * *'),      -- */10 * * * *
      ('ia058-alerta-consumo',             '9,24,39,54 * * * *'),   -- */15 * * * *
      ('run_queue_rebalance',              '3-58/5 * * * *'),       -- */5 * * * *
      ('talkx-data-jobs-sync-attrs',       '12,27,42,57 * * * *'),  -- */15 * * * *
      ('sla-mon-servidor',                 '4-59/5 * * * *'),       -- */5 * * * *
      ('close-stale-calls',                '2-57/5 * * * *'),       -- */5 * * * *
      ('auto-close-conversations-trigger', '11,26,41,56 * * * *'),  -- */15 * * * *
      -- de 1 ou 2 minutos para 5
      ('csat-dispatch-tick',               '4-59/5 * * * *'),       -- * * * * *
      ('csat-reply-capture-tick',          '1-56/5 * * * *'),       -- */2 * * * *
      ('promo-tarefas-robos',              '3-58/5 * * * *'),       -- * * * * *
      ('send-scheduled-report-trigger',    '2-57/5 * * * *'),       -- */2 * * * *
      ('expire-stale-agent-presence',      '4-59/5 * * * *')        -- 1-59/2 * * * *
    ) AS t(jobname, schedule)
  LOOP
    SELECT j.jobid INTO v_jobid FROM cron.job j WHERE j.jobname = r.jobname;
    IF v_jobid IS NULL THEN
      RAISE NOTICE 'rotina % não existe neste banco: nada a mudar', r.jobname;
      CONTINUE;
    END IF;
    PERFORM cron.alter_job(v_jobid, schedule := r.schedule);
  END LOOP;

  -- Retoma fluxos de robô parados em "Aguardar", mas a função chatbot-engine ainda não foi publicada
  -- (PR #4011): são 60 chamadas por hora que respondem 404. Religar junto com a publicação dela.
  SELECT j.jobid INTO v_jobid FROM cron.job j WHERE j.jobname = 'chatbot-engine-resume';
  IF v_jobid IS NOT NULL THEN
    PERFORM cron.alter_job(v_jobid, active := false);
  END IF;
END
$$;
