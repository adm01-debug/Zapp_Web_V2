-- Ronda do vigia de sistemas passa do minuto 23 para o 30: com as rotinas espalhadas, o 23 ficaria
-- acima do limite de rotinas por minuto. Muda so o horario; o comando continua o de 20261227220000.
-- Rollback: SELECT cron.alter_job(jobid, schedule := '23 * * * *') FROM cron.job WHERE jobname = 'vigia-sistemas';
DO $$
DECLARE
  v_job bigint;
BEGIN
  SELECT jobid INTO v_job FROM cron.job WHERE jobname = 'vigia-sistemas';
  IF v_job IS NULL THEN
    RAISE EXCEPTION 'rotina vigia-sistemas nao existe: aplique antes a 20261227220000';
  END IF;
  PERFORM cron.alter_job(v_job, schedule := '30 * * * *');
END;
$$;
