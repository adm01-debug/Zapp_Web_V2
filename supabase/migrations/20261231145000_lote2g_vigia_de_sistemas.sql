-- =====================================================================
-- Lote 2G do resgate do PR 4718: vigia de sistemas.
-- Tabela de memoria dos problemas abertos, segredo da credencial de maquina,
-- RPC de leitura do segredo e agendamento horario (minuto 23) da edge.
-- Desfazer: supabase/voltas/volta-20261231145000_lote2g_vigia_de_sistemas.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- Vigia de sistemas: de hora em hora o Zapp pergunta ao Finance se ele esta vivo e avisa o TI.
--
-- Pedido do coordenador em 27/12/2026. O Finance ja vigia as proprias rotinas; aqui se percebe
-- quando ele, ou o vigia dele, para. O aviso sai no chat interno (enviar_aviso_sistema,
-- 20261227150000) e por e-mail, pela edge vigia-sistemas.
--
-- Esta migration cria: a memoria do vigia (o que esta aberto e o que ja foi avisado), o segredo
-- proprio do agendamento, gerado no banco, e a rotina de hora em hora.
-- Rollback: SELECT cron.unschedule('vigia-sistemas'); a tabela e o segredo podem ficar.

CREATE TABLE IF NOT EXISTS public.vigia_estado (
  sistema          text NOT NULL,
  problema         text NOT NULL,
  sem_ronda_desde  timestamptz,
  aberto_em        timestamptz,
  ultimo_aviso_em  timestamptz,
  avisos           integer NOT NULL DEFAULT 0,
  chat_ok          boolean NOT NULL DEFAULT false,
  email_ok         boolean NOT NULL DEFAULT false,
  pendente_chave   text,
  pendente_titulo  text,
  pendente_texto   text,
  atualizado_em    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sistema, problema)
);
COMMENT ON TABLE public.vigia_estado IS
  '[RLS-sem-policy: intencional] Memoria do vigia de sistemas: problemas abertos e avisos feitos. So a edge vigia-sistemas (service_role).';
ALTER TABLE public.vigia_estado ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vigia_estado FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.vigia_estado TO service_role;
DROP POLICY IF EXISTS vigia_estado_deny_clientes ON public.vigia_estado;
CREATE POLICY vigia_estado_deny_clientes ON public.vigia_estado
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'vigia_sistemas_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'vigia_sistemas_cron_secret',
      'Credencial de maquina do cron vigia-sistemas (pg_cron -> edge). Gerada no banco. NUNCA logar.'
    );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.get_vigia_sistemas_cron_secret()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'vigia_sistemas_cron_secret' LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.get_vigia_sistemas_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_vigia_sistemas_cron_secret() TO service_role;

-- Minuto 23: fora da hora cheia, quando as outras rotinas se acumulam. Repetir so atualiza a mesma.
SELECT cron.schedule(
  'vigia-sistemas',
  '23 * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/vigia-sistemas',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'vigia_sistemas_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 90000
  )
  $cron$
);

COMMIT;
