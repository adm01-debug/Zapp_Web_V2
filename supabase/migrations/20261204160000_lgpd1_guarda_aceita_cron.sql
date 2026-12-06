-- =============================================================================================
-- LGPD-1 — a guarda de public.lgpd_purge_por_prazo recusava o proprio pg_cron
-- versao 20261204160000
--
-- Classe: CORRETIVA, nao destrutiva. Substitui o corpo de uma funcao (CREATE OR REPLACE).
-- Nao cria, altera nem remove tabela, coluna, policy, trigger, indice ou job.
-- Rollback: reaplicar o corpo da 20261128190000 (a unica linha que muda e a da guarda).
--
-- DEFEITO MEDIDO (banco oficial tnnnlkbymytvtqngbbqh, 06/12/2026)
--   Os tres jobs de retencao criados pela 20261128190000 nunca completaram uma execucao:
--
--     jobname                    | execucoes | sucesso | erro
--     lgpd-purge-mensagens       |         1 |       0 | service_role_required
--     lgpd-anonimiza-contatos    |         1 |       0 | service_role_required
--     lgpd-purge-logs-90d        |         1 |       0 | service_role_required
--
--   (cron.job_run_details, todas as execucoes registradas; ultima 06/12 04:37 UTC)
--
-- CAUSA RAIZ
--   A guarda era `IF COALESCE(auth.role(), '') <> 'service_role' THEN RAISE service_role_required`.
--   `auth.role()` le o claim do JWT da REQUISICAO HTTP (PostgREST). O pg_cron abre conexao local
--   direta como `postgres`, sem JWT: `auth.role()` devolve NULL, o COALESCE vira '' e a propria
--   funcao recusa o unico chamador que a 20261128190000 configurou para ela
--   (cron.job.command = `SELECT public.lgpd_purge_por_prazo(n)`, username `postgres`).
--   Mesma classe de defeito ja corrigida em 20261127001500 e 20261127150000.
--
-- CORRECAO
--   A guarda passa a usar `public.is_privileged_contact_caller()`, o helper que o repo ja usa
--   nessa exata situacao em `public.notify_due_tasks()` (tambem chamada por pg_cron):
--     coalesce(auth.role(), session_user) = ANY (ARRAY['service_role','postgres','supabase_admin'])
--   O caminho service_role continua valendo igual; o que muda e que a conexao local do cron
--   (session_user `postgres`) deixa de ser recusada. Nenhum papel de API ganha acesso:
--   `authenticated` e `anon` seguem sem EXECUTE (REVOKE da 20261128190000 continua valendo,
--   e esta migration nao mexe em grant).
--
-- EFEITO NO NEGOCIO
--   A retencao por prazo (LGPD) volta a rodar. Backlog no momento da correcao, medido:
--   1 mensagem vencida (de 27/08/2024) e 0 contatos vencidos — o prazo padrao e 730 dias e a
--   base e de 08/2026, por isso o expurgo passa a rodar praticamente em vazio hoje e cumpre o
--   prazo quando a base envelhecer.
-- =============================================================================================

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
$function$;

-- O comentario da 20261128190000 dizia "So service_role", o que deixou de descrever a guarda.
COMMENT ON FUNCTION public.lgpd_purge_por_prazo(integer) IS
  'LGPD-1: anonimiza contatos e esvazia mensagens vencidas por prazo (padrao 730 dias). Lotes de p_limit com SKIP LOCKED. Guarda: public.is_privileged_contact_caller() — service_role pela API ou conexao local do pg_cron (session_user postgres/supabase_admin). EXECUTE segue so para service_role (anon/authenticated revogados na 20261128190000).';
