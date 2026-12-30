-- Desfaz a 20261230200000_historico_whaticket (a cópia local do WhaTicket continua intacta). Não toca em
-- public.messages nem em public.contacts: nenhum contato é apagado, nem o criado pela carga.
-- Com qualquer conversa ou mensagem carregada, RECUSA sem exceção: histórico carregado não se apaga.
-- Após a carga, para tirar da tela sem apagar, use ocultar.sql (volta com reexibir.sql).
BEGIN;
SET LOCAL lock_timeout = '3s';
LOCK TABLE public.historico_conversas, public.mensagens_historico IN ACCESS EXCLUSIVE MODE;
DO $$
DECLARE
  linhas bigint;
BEGIN
  SELECT count(*) INTO linhas FROM public.mensagens_historico;
  IF linhas > 0 THEN
    RAISE EXCEPTION 'há % mensagem(ns) do WhaTicket guardada(s): desfazer recusado, o histórico não se apaga', linhas;
  END IF;
  IF EXISTS (SELECT 1 FROM public.historico_conversas) THEN
    RAISE EXCEPTION 'há conversa do WhaTicket carregada: desfazer recusado, o histórico não se apaga';
  END IF;
END
$$;
DROP TRIGGER contacts_historico_nao_anonimiza ON public.contacts;
DROP TRIGGER historico_distribui_ao_voltar ON public.messages;
DROP FUNCTION public.historico_distribui_ao_voltar();
-- Texto que estas três tinham antes.
CREATE OR REPLACE FUNCTION public.lgpd_purge_por_prazo(p_limit integer DEFAULT 500) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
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
$$;
CREATE OR REPLACE FUNCTION public.auto_assign_contact() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  assigned_agent_id UUID;
BEGIN
  -- Find the first matching active rule for the connection
  SELECT agent_id INTO assigned_agent_id
  FROM public.client_wallet_rules
  WHERE is_active = true
    AND (whatsapp_connection_id IS NULL OR whatsapp_connection_id = NEW.whatsapp_connection_id)
  ORDER BY priority DESC, created_at ASC
  LIMIT 1;
  
  -- If a rule matches and contact has no assignment, assign it
  IF assigned_agent_id IS NOT NULL AND NEW.assigned_to IS NULL THEN
    NEW.assigned_to := assigned_agent_id;
  END IF;
  
  RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION public.auto_assign_to_queue_agent() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_default_queue uuid;
BEGIN
  IF NEW.queue_id IS NULL AND NEW.assigned_to IS NULL THEN
    SELECT id INTO v_default_queue
    FROM public.queues
    WHERE is_active = true AND paused = false
    ORDER BY priority ASC, created_at ASC
    LIMIT 1;
    IF v_default_queue IS NOT NULL THEN
      NEW.queue_id := v_default_queue;
    END IF;
  END IF;

  IF NEW.queue_id IS NOT NULL AND NEW.assigned_to IS NULL THEN
    NEW.assigned_to := public.queue_pick_agent(NEW.queue_id, NEW.id);
  END IF;

  RETURN NEW;
END;
$$;
DROP POLICY historico_whaticket_le_quem_ve_a_conversa ON storage.objects;
DROP FUNCTION public.historico_arquivos_do_contato(uuid, timestamptz, uuid, integer), public.historico_contar_arquivos(uuid),
  public.historico_buscar(text, text, boolean, timestamptz, text[], integer), public.historico_pode_abrir_arquivo(text), public.historico_da_conversa(uuid, timestamptz, integer, uuid, integer),
  public.historico_gravar_lote(uuid, jsonb, jsonb), public.historico_ligar_conversas(uuid, uuid, jsonb);
DROP TABLE public.mensagens_historico, public.historico_conversas, public.historico_arquivos, public.historico_cargas;
DROP FUNCTION public.historico_nao_se_apaga(), public.historico_contato_nao_anonimiza();
COMMIT;
