-- =====================================================================
-- Desfazer de 20261231140000_lote2b_trilha_leitura_em_lote.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'zapp11_rls_leituras_bulk_retencao') THEN
      PERFORM cron.unschedule('zapp11_rls_leituras_bulk_retencao');
    END IF;
  END IF;
END $$;

DROP VIEW IF EXISTS public.zapp_leitura_bulk_por_usuario;
DROP VIEW IF EXISTS public.zapp_leitura_bulk_recente;
DROP FUNCTION IF EXISTS public.zapp_leituras_nao_registradas(integer);
DROP FUNCTION IF EXISTS public.expurgar_rls_leituras_bulk(timestamptz);
DROP FUNCTION IF EXISTS public.registrar_leitura_em_lote(text, bigint, text, text, text, text);
DROP FUNCTION IF EXISTS public.zapp_bulk_read_limite();
DROP TABLE IF EXISTS public.rls_leituras_bulk;

COMMIT;
