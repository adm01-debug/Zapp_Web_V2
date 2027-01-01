-- Desfaz a 20270102040000 (E332): remove o gatilho, o cron, as funcoes e a fila de avisos.
-- As tabelas so saem se estiverem vazias; com dados gravados ficam, e reaplicar a migration volta a usa-las.
-- O segredo zapp_envio_eventos_drain_cron_secret no Vault e mantido (nao e dado de negocio).
BEGIN;

DROP TRIGGER IF EXISTS trg_zapp_envio_eventos ON public.messages;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'zapp-envio-eventos-despachar') THEN
    PERFORM cron.unschedule('zapp-envio-eventos-despachar');
  END IF;
END
$$;

DROP FUNCTION IF EXISTS public.get_zapp_envio_drain_cron_secret();
DROP FUNCTION IF EXISTS public.get_zapp_envio_secret(text);
DROP FUNCTION IF EXISTS public.zapp_envio_status(text, text[], text[], integer);
DROP FUNCTION IF EXISTS public.zapp_envio_vincular(text, uuid, uuid);
DROP FUNCTION IF EXISTS public.zapp_envio_eventos_registrar();

DO $$
BEGIN
  LOCK TABLE public.zapp_envio_eventos IN ACCESS EXCLUSIVE MODE;
  IF NOT EXISTS (SELECT 1 FROM public.zapp_envio_eventos) THEN
    DROP TABLE public.zapp_envio_eventos;
  ELSE
    RAISE NOTICE 'zapp_envio_eventos mantida: tem avisos gravados';
  END IF;
END
$$;

DO $$
BEGIN
  LOCK TABLE public.integration_message_log IN ACCESS EXCLUSIVE MODE;
  IF NOT EXISTS (SELECT 1 FROM public.integration_message_log) THEN
    DROP TABLE public.integration_message_log;
  ELSE
    RAISE NOTICE 'integration_message_log mantida: tem envios gravados';
  END IF;
END
$$;

COMMIT;
