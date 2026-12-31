-- =====================================================================
-- Desfazer de 20261231145000_lote2g_vigia_de_sistemas.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'vigia-sistemas') THEN
      PERFORM cron.unschedule('vigia-sistemas');
    END IF;
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.get_vigia_sistemas_cron_secret();
DELETE FROM vault.secrets WHERE name = 'vigia_sistemas_cron_secret';
DROP TABLE IF EXISTS public.vigia_estado;

COMMIT;
