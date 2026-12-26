-- RECONSTRUCAO RETROATIVA. Este arquivo nao e prova do SQL que rodou em
-- producao: o registro `20261209053000 | 058_lgpd_purge_cron_service_role_claim`
-- existe no ledger com `statements` VAZIO (zero elementos) e nunca teve arquivo
-- no Git. O conteudo abaixo foi extraido do estado real do banco oficial
-- `tnnnlkbymytvtqngbbqh` por `pg_get_functiondef` e pelo catalogo (`pg_proc.proacl`,
-- `pg_proc.proconfig`) em 20/12/2026, conforme a regra 10 de
-- `docs/agentes/banco.md` ("o ledger ao vivo e a verdade"). O drift foi acusado
-- pelo run do db-live-guard de 15/12.
--
-- Para que serve: `public.lgpd_purge_por_prazo` e o expurgo por prazo de retencao
-- da LGPD — anonimiza contatos vencidos e esvazia texto/midia de mensagens
-- vencidas em lotes, sem apagar linha (contadores, relatorios e FKs ficam de pe).
-- A guarda `public.is_privileged_contact_caller()` deixa a funcao rodar so pelo
-- service_role (API) ou pela conexao local do pg_cron, nunca por usuario logado.
--
-- Medido em 20/12/2026, nao inferido:
--   - o corpo em producao e byte a byte identico ao que a migration
--     20261204160000_lgpd1_guarda_aceita_cron.sql grava (mesmo md5 de
--     pg_get_functiondef), entao esta reconstrucao apenas reafirma esse corpo na
--     posicao 20261209053000 do replay; o que a 058 mudou alem disso nao esta no
--     ledger e NAO foi reconstruido aqui.
--   - `proacl` = {postgres=X/postgres,service_role=X/postgres}: EXECUTE so para o
--     dono (postgres) e para `service_role`; nem PUBLIC, nem anon, nem authenticated.
--   - o COMMENT que esta em producao e o da 20261204190000 (LGPD-1 desligado por
--     decisao do dono em 06/12/2026, sem job no pg_cron); por isso nao e reescrito
--     aqui — reescrever apagaria o texto correto no replay.

CREATE OR REPLACE FUNCTION public.lgpd_purge_por_prazo(p_limit integer DEFAULT 500)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
  IF NOT public.is_privileged_contact_caller() THEN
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
$function$
;

-- Grants medidos em producao em 20/12/2026 (pg_proc.proacl): EXECUTE so para
-- `service_role` (alem do dono `postgres`). PUBLIC, anon e authenticated ficam sem.
REVOKE ALL ON FUNCTION public.lgpd_purge_por_prazo(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lgpd_purge_por_prazo(integer) TO service_role;
