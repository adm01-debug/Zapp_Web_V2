-- 20261213180000_ct086_expurgo_preserva_conversas
--
-- Corrige o expurgo definitivo da lixeira (CT-086, 20261213173000): ele apagava as conversas.
--
-- Causa medida (13/12/2026, pg_constraint em produção): 32 tabelas referenciam
-- public.contacts com ON DELETE CASCADE, entre elas messages, message_reactions,
-- contact_notes, conversation_closures, conversation_events, conversation_memory,
-- conversation_analyses, contact_consent_history, csat_surveys, nps_surveys e sales_deals;
-- calls e email_threads usam SET NULL e ficariam órfãs do contato. Por isso o
-- `DELETE FROM public.contacts` de purge_contacts levaria junto o histórico do cliente,
-- contra a regra do dono: nenhuma interação some, nunca.
--
-- O que muda: SÓ o corpo de public.purge_contacts(uuid[]). Autorização (admin/supervisor),
-- prazo de 30 dias e assinatura continuam iguais. O expurgo passa a apagar apenas o contato
-- que NÃO tem nenhuma interação registrada; quem tem conversa, ligação, e-mail, nota,
-- encerramento, pesquisa, negócio ou histórico de consentimento fica na lixeira, intacto.
-- Se nenhum dos ids pedidos puder ser apagado por esse motivo, a função recusa com
-- mensagem clara (o retorno continua sendo a quantidade apagada).
--
-- Esta migration tem versão maior que a 20261213173000 e substitui a função criada nela;
-- as duas podem ser aplicadas juntas, nesta ordem.
--
-- Rollback (volta a apagar em cascata — NÃO usar):
--   reaplicar o CREATE OR REPLACE FUNCTION public.purge_contacts de
--   20261213173000_ct086_lixeira_de_contatos.sql.

CREATE OR REPLACE FUNCTION public.contact_has_interactions(p_contact_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_tabela text;
  v_tem boolean;
BEGIN
  -- Toda tabela de interação que aponta para o contato. Tabela que não existir no banco é
  -- pulada (o mesmo arquivo roda no banco de teste, que não tem todas).
  FOREACH v_tabela IN ARRAY ARRAY[
    'messages', 'message_reactions', 'message_pins', 'whisper_messages',
    'contact_notes', 'conversation_closures', 'conversation_events', 'conversation_memory',
    'conversation_analyses', 'conversation_ownership', 'conversation_tasks',
    'contact_consent_history', 'csat_surveys', 'nps_surveys', 'sales_deals',
    'calls', 'email_threads', 'away_message_log', 'catalog_send_events',
    'campaign_contacts', 'talkx_recipients', 'scheduled_messages', 'crm_sync_outbox'
  ] LOOP
    IF to_regclass('public.' || v_tabela) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE contact_id = $1)', v_tabela)
      INTO v_tem USING p_contact_id;
    IF v_tem THEN
      RETURN true;
    END IF;
  END LOOP;
  RETURN false;
END;
$function$;

COMMENT ON FUNCTION public.contact_has_interactions(uuid) IS
  'CT-086: true se o contato tem qualquer interação registrada (conversa, ligação, e-mail, nota, pesquisa, negócio, consentimento). Contato com interação nunca é expurgado.';

CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ids uuid[];
  v_vencidos integer := 0;
  v_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT coalesce((SELECT public.is_admin_or_supervisor(auth.uid())), false) THEN
    RAISE EXCEPTION 'Expurgo definitivo exige admin ou supervisor.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  SELECT count(*) INTO v_vencidos
    FROM public.contacts c
   WHERE c.id = ANY(p_ids)
     AND c.deleted_at IS NOT NULL
     AND public.contact_trash_purge_after(c.deleted_at) <= now();

  IF v_vencidos = 0 THEN
    RAISE EXCEPTION 'Nenhum contato elegivel: o expurgo definitivo so libera depois de 30 dias na lixeira.'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT array_agg(c.id) INTO v_ids
    FROM public.contacts c
   WHERE c.id = ANY(p_ids)
     AND c.deleted_at IS NOT NULL
     AND public.contact_trash_purge_after(c.deleted_at) <= now()
     AND NOT public.contact_has_interactions(c.id);

  IF v_ids IS NULL THEN
    RAISE EXCEPTION 'Expurgo recusado: os contatos tem historico de conversa, e conversa nunca e apagada. Eles continuam na lixeira.'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  DELETE FROM public.copilot_sessions        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_feedback        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_help_requests   WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_outcomes        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_conversation_scores WHERE contact_id = ANY(v_ids);

  BEGIN
    DELETE FROM public.contacts WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_count = ROW_COUNT;
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'Expurgo bloqueado: o contato ainda tem vinculos que precisam de tratamento antes.'
      USING ERRCODE = 'foreign_key_violation';
  END;

  RETURN v_count;
END;
$function$;

COMMENT ON FUNCTION public.purge_contacts(uuid[]) IS
  'CT-086: expurgo definitivo de contatos da lixeira. Exige admin/supervisor, 30 dias de retencao e contato SEM nenhuma interacao (conversa nunca e apagada).';

REVOKE ALL ON FUNCTION public.contact_has_interactions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contact_has_interactions(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.purge_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_contacts(uuid[]) TO authenticated;
