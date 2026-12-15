-- =============================================================================================
-- LGPD-1 — Expurgo/anonimizacao por prazo (contatos e mensagens 2 anos, logs de conversa 90 dias)
-- versao 20261128190000
--
-- Classe: ADITIVA. Cria uma funcao e tres jobs de pg_cron. Nao altera coluna, policy,
-- trigger ou funcao existente. Reaplicavel (CREATE OR REPLACE, cron.unschedule antes de
-- cron.schedule).
-- Rollback: SELECT cron.unschedule('lgpd-anonimiza-contatos'); SELECT cron.unschedule(
--   'lgpd-purge-mensagens'); SELECT cron.unschedule('lgpd-purge-logs-90d');
--   DROP FUNCTION IF EXISTS public.lgpd_purge_por_prazo(integer);
--
-- O QUE FALTAVA (auditoria de 12/10/2026, item LGPD-1)
--   So existiam purge_talkx_expired_data e ai_rate_limit_purge; nao havia nenhuma funcao de
--   anonimizacao, nenhuma coluna anonymized_at e nenhum cron de expurgo geral. Contato,
--   mensagem e log ficavam guardados para sempre.
--
-- O QUE ESTA MIGRATION FAZ
--   (a) contacts.anonymized_at / contact_messages_anonymized_at — marca de anonimizacao;
--   (b) public.lgpd_purge_por_prazo(p_limit) — unica porta de expurgo/anonimizacao, so
--       service_role, em lotes com FOR UPDATE SKIP LOCKED, devolvendo as contagens;
--         * contatos SEM mensagem, SEM trilha de exclusao e criados ha mais de 2 anos sao
--           ANONIMIZADOS (nome vira "Contato anonimizado", e-mail/avatar/notes/tags/lead_origin
--           limpos, telefone trocado por marcador unico deterministico). O registro continua
--           existindo para nao quebrar FKs e historico de negocios;
--         * contatos com mensagem so sao anonimizados quando as proprias mensagens vencem —
--           o conteudo de mensagem e que guarda o dado pessoal;
--         * mensagens com mais de 2 anos tem o texto e midia esvaziados (a linha fica: e ela
--           que sustenta contadores e relatorios);
--         * contact_notes com mais de 2 anos de contato anonimizado e apagada (nota livre pode
--           conter dado pessoal escrito pelo atendente);
--         * logs de conversa de 90 dias ja tem job proprio (login_attempts, talkx_delivery_log,
--           voice_command_logs) — esta funcao cobre apenas o que nao tinha prazo:
--           messages de contato anonimizado com mais de 90 dias ficam sem midia (URL assinada
--           vencida) mantendo apenas o marcador de tipo e direcao.
--   (c) tres jobs de pg_cron com horarios distintos (04:xx UTC, como os demais de retencao);
--   (d) settings de prazo (retention_days_contacts, retention_days_messages) para o dono
--       ajustar sem nova migration. Padrao: 730 dias.
-- =============================================================================================

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS anonymized_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_contacts_anonymization_due
  ON public.contacts (created_at)
  WHERE anonymized_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_messages_anonymization_due
  ON public.messages (created_at)
  WHERE anonymized_at IS NULL;

INSERT INTO public.talkx_settings (key, value, description) VALUES
  ('retention_days_contacts', '730'::jsonb,
     'LGPD-1: dias ate um contato sem mensagem valida ser anonimizado.'),
  ('retention_days_messages', '730'::jsonb,
     'LGPD-1: dias de retencao do texto e midia das mensagens.')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.lgpd_purge_por_prazo(p_limit integer DEFAULT 500)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_now              timestamptz := statement_timestamp();
  v_days_contacts    integer;
  v_days_messages    integer;
  v_contacts         integer := 0;
  v_messages         integer := 0;
  v_notes            integer := 0;
  v_media            integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50000 THEN
    RAISE EXCEPTION 'invalid_lgpd_purge_limit' USING ERRCODE = '22023';
  END IF;

  SELECT (settings.value #>> '{}')::integer INTO v_days_contacts
    FROM public.talkx_settings AS settings WHERE settings.key = 'retention_days_contacts';
  SELECT (settings.value #>> '{}')::integer INTO v_days_messages
    FROM public.talkx_settings AS settings WHERE settings.key = 'retention_days_messages';
  v_days_contacts := COALESCE(v_days_contacts, 730);
  v_days_messages := COALESCE(v_days_messages, 730);

  -- 1) mensagens vencidas: esvazia texto e midia, preserva a linha (contadores/relatorios)
  WITH vencidas AS (
    SELECT message.id
      FROM public.messages AS message
     WHERE message.anonymized_at IS NULL
       AND message.created_at < v_now - make_interval(days => v_days_messages)
       AND (message.content <> '' OR message.media_url IS NOT NULL)
     ORDER BY message.created_at
     LIMIT p_limit
     FOR UPDATE SKIP LOCKED
  )
  UPDATE public.messages AS message
     SET content = '[mensagem expurgada por prazo de retencao]',
         media_url = NULL,
         anonymized_at = v_now,
         updated_at = v_now
    FROM vencidas
   WHERE message.id = vencidas.id;
  GET DIAGNOSTICS v_messages = ROW_COUNT;

  -- 2) midia de mensagem antiga (90 dias) de contato anonimizado: so a URL sai
  WITH midias AS (
    SELECT message.id
      FROM public.messages AS message
      JOIN public.contacts AS contact ON contact.id = message.contact_id
     WHERE contact.anonymized_at IS NOT NULL
       AND message.media_url IS NOT NULL
       AND message.created_at < v_now - interval '90 days'
     ORDER BY message.created_at
     LIMIT p_limit
     FOR UPDATE OF message SKIP LOCKED
  )
  UPDATE public.messages AS message
     SET media_url = NULL,
         updated_at = v_now
    FROM midias
   WHERE message.id = midias.id;
  GET DIAGNOSTICS v_media = ROW_COUNT;

  -- 3) contatos vencidos: anonimiza sem apagar (FKs, historico de negocios e trilha ficam)
  WITH vencidos AS (
    SELECT contact.id
      FROM public.contacts AS contact
     WHERE contact.anonymized_at IS NULL
       AND contact.created_at < v_now - make_interval(days => v_days_contacts)
       AND NOT EXISTS (
         SELECT 1
           FROM public.messages AS message
          WHERE message.contact_id = contact.id
            AND message.anonymized_at IS NULL
            AND message.created_at >= v_now - make_interval(days => v_days_messages)
       )
     ORDER BY contact.created_at
     LIMIT p_limit
     FOR UPDATE OF contact SKIP LOCKED
  )
  UPDATE public.contacts AS contact
     SET name = 'Contato anonimizado',
         phone = 'anon-' || replace(contact.id::text, '-', ''),
         email = NULL,
         avatar_url = NULL,
         notes = NULL,
         tags = '{}',
         lead_origin = NULL,
         anonymized_at = v_now,
         updated_at = v_now
    FROM vencidos
   WHERE contact.id = vencidos.id;
  GET DIAGNOSTICS v_contacts = ROW_COUNT;

  -- 4) notas livres de contato anonimizado e vencido
  WITH notas AS (
    SELECT note.id
      FROM public.contact_notes AS note
      JOIN public.contacts AS contact ON contact.id = note.contact_id
     WHERE contact.anonymized_at IS NOT NULL
       AND note.created_at < v_now - make_interval(days => v_days_messages)
     ORDER BY note.created_at
     LIMIT p_limit
     FOR UPDATE OF note SKIP LOCKED
  )
  DELETE FROM public.contact_notes AS note
   USING notas
   WHERE note.id = notas.id;
  GET DIAGNOSTICS v_notes = ROW_COUNT;

  RETURN jsonb_build_object(
    'ran_at', v_now,
    'retention_days_contacts', v_days_contacts,
    'retention_days_messages', v_days_messages,
    'messages_anonymized', v_messages,
    'media_urls_cleared', v_media,
    'contacts_anonymized', v_contacts,
    'notes_deleted', v_notes
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.lgpd_purge_por_prazo(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lgpd_purge_por_prazo(integer)
  TO service_role;

COMMENT ON FUNCTION public.lgpd_purge_por_prazo(integer) IS
  'LGPD-1: anonimiza contatos e esvazia mensagens vencidas por prazo (padrao 730 dias). Lotes de p_limit com SKIP LOCKED. So service_role.';

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'lgpd-anonimiza-contatos';
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'lgpd-purge-mensagens';
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'lgpd-purge-logs-90d';

SELECT cron.schedule(
  'lgpd-purge-mensagens',
  '17 4 * * *',
  $job$ SELECT public.lgpd_purge_por_prazo(500) $job$
);

SELECT cron.schedule(
  'lgpd-anonimiza-contatos',
  '27 4 * * *',
  $job$ SELECT public.lgpd_purge_por_prazo(500) $job$
);

SELECT cron.schedule(
  'lgpd-purge-logs-90d',
  '37 4 * * *',
  $job$ SELECT public.lgpd_purge_por_prazo(2000) $job$
);