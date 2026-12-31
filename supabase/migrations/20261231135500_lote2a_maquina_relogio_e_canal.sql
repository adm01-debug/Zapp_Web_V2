-- =====================================================================
-- Lote 2A do resgate do PR 4718: credencial de maquina, resumo diario de
-- erros, leitura do canal de departamento e abertura do ciclo de SLA.
--
-- Quatro rotinas que so existiam nas migrations nunca fundidas (43f054a).
-- Todas nascem aqui, nenhuma substitui rotina da main.
--
-- Desfazer: supabase/voltas/volta-20261231135500_lote2a_maquina_relogio_e_canal.sql
-- =====================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

-- 1) credencial de maquina da edge zapp-send (segredo gerado no banco) --
-- 20261214130000_zapp_send_cron_secret
-- Credencial de máquina da edge `zapp-send` — o canal oficial de mensagens
-- automatizadas do ecossistema Promo Brindes (Singu, Departamento Pessoal e
-- Fator X mandam WhatsApp de cliente, colaborador e grupo de trabalho por ela).
--
-- Padrão já usado no projeto (20260927320000 / 20260930240000 /
-- 20261120080000): segredo DEDICADO no Vault, lido por RPC SECURITY DEFINER
-- liberada só para service_role. A credencial nunca vai para anon/authenticated
-- nem para o bundle do front; o chamador manda `x-cron-secret`.
--
-- Sem cron aqui de propósito: quem chama é o sistema de origem (o Singu avisa
-- colaborador no vencimento de tarefa, o DP avisa férias), não um tick fixo.
-- Sem BEGIN/COMMIT: o gateway aplica a migration numa transação única.

-- 1. Segredo dedicado (idempotente, gerado DENTRO do Postgres).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'zapp_send_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'zapp_send_cron_secret',
      'Credencial de maquina da edge zapp-send (mensagens automatizadas do ecossistema Promo Brindes). Gerada in-db. NUNCA logar.'
    );
  END IF;
END $$;

-- 2. RPC de leitura do segredo (SECURITY DEFINER, somente service_role).
CREATE OR REPLACE FUNCTION public.get_zapp_send_cron_secret()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT decrypted_secret
  FROM vault.decrypted_secrets
  WHERE name = 'zapp_send_cron_secret'
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_zapp_send_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_zapp_send_cron_secret() TO service_role;

COMMENT ON FUNCTION public.get_zapp_send_cron_secret() IS
  'Segredo de maquina da edge zapp-send (x-cron-secret). So service_role le.';

-- 2) resumo diario de erros do app --
-- Resumo diario dos erros do app para os administradores (auditoria do front-end, 25/12/2026).
--
-- CAUSA: o app ja grava os erros do navegador em audit_logs (action = 'client_error'), mas
-- ninguem e avisado: so aparecem para quem abre Telemetria > Navegador.
--
-- MUDANCA: uma vez por dia, as 8h de Sao Paulo, cada admin recebe UMA notificacao no app com o
-- total de erros do dia anterior, quantas pessoas foram afetadas e os tres mais frequentes.
-- Dia sem erro nao gera aviso. Nao cria tabela, nao apaga nada e nao envia nada para fora.
--
-- Idempotencia: dedupe_key 'client-errors:<dia>' + ux_notifications_user_dedupe_key.
-- So admin recebe porque audit_logs so e legivel por admin.
--
-- rollback: SELECT cron.unschedule('client-errors-daily-digest');
-- rollback: DROP FUNCTION IF EXISTS public.notify_client_errors_daily();

CREATE OR REPLACE FUNCTION public.notify_client_errors_daily()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dia     date := (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1;
  v_inicio  timestamptz := v_dia::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_fim     timestamptz := (v_dia + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_total   integer;
  v_pessoas integer;
  v_top     text;
  v_count   integer;
BEGIN
  SELECT count(*), count(DISTINCT user_id) INTO v_total, v_pessoas
  FROM public.audit_logs
  WHERE action = 'client_error' AND created_at >= v_inicio AND created_at < v_fim;

  IF v_total = 0 THEN
    RETURN 0;
  END IF;

  SELECT string_agg(t.msg || ' (' || t.n || 'x)', '; ' ORDER BY t.n DESC, t.msg) INTO v_top
  FROM (
    SELECT left(regexp_replace(
             coalesce(nullif(btrim(details->>'message'), ''), 'sem mensagem'),
             '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}|[0-9]+', '#', 'g'), 120) AS msg,
           count(*) AS n
    FROM public.audit_logs
    WHERE action = 'client_error' AND created_at >= v_inicio AND created_at < v_fim
    GROUP BY 1
    ORDER BY 2 DESC, 1
    LIMIT 3
  ) t;

  INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
  SELECT DISTINCT ur.user_id,
         CASE WHEN v_total = 1 THEN '1 erro no app em ' ELSE v_total || ' erros no app em ' END
           || to_char(v_dia, 'DD/MM'),
         'Pessoas afetadas: ' || v_pessoas || '. Mais frequentes: ' || v_top
           || '. Veja em Telemetria, aba Navegador.',
         'client_errors_daily',
         jsonb_build_object('dia', v_dia, 'total', v_total, 'pessoas', v_pessoas),
         'client-errors:' || v_dia
  FROM public.user_roles ur
  WHERE ur.role = 'admin'
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_client_errors_daily() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_client_errors_daily() TO service_role;

DO $agenda$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'client-errors-daily-digest',
      '0 11 * * *',
      $cron$SELECT public.notify_client_errors_daily()$cron$
    );
  END IF;
END
$agenda$;

-- 3) admin le o canal de departamento --
-- Administrador pode ler o canal de um departamento de que não participa. Só leitura, só canal de
-- departamento, e toda abertura fica registrada (quem, qual canal, quando) no registro de auditoria.
--
-- As regras de acesso de team_messages e team_conversations NÃO mudam: conversa particular e grupo
-- seguem fechados para quem não participa, inclusive administrador e supervisor. O único caminho novo é
-- esta função, que procura apenas conversa do tipo 'department' e grava o registro na mesma transação
-- em que lê: sem registro não há leitura.
CREATE OR REPLACE FUNCTION public.read_department_channel(
  p_department_id uuid,
  p_before timestamptz DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE(message_id uuid, sender_name text, content text, message_type text, has_attachment boolean, is_deleted boolean, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_conversation_id uuid;
  v_department_name text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'read_department_channel: so administrador' USING ERRCODE = '42501';
  END IF;
  -- Conta desativada não lê, mesmo com o papel ainda gravado.
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = v_uid AND p.is_active IS TRUE) THEN
    RAISE EXCEPTION 'read_department_channel: conta inativa' USING ERRCODE = '42501';
  END IF;

  SELECT tc.id, d.name INTO v_conversation_id, v_department_name
  FROM public.team_conversations tc
  JOIN public.departments d ON d.id = tc.department_id
  WHERE tc.type = 'department' AND tc.department_id = p_department_id;
  IF v_conversation_id IS NULL THEN
    RAISE EXCEPTION 'read_department_channel: departamento sem canal' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'department_channel_read', 'department', p_department_id, jsonb_build_object(
    'conversation_id', v_conversation_id,
    'department_name', v_department_name,
    'before', p_before,
    'is_member', EXISTS (
      SELECT 1 FROM public.team_conversation_members m
      JOIN public.profiles p ON p.id = m.profile_id
      WHERE m.conversation_id = v_conversation_id AND p.user_id = v_uid)
  ));

  RETURN QUERY
  SELECT tm.id, sender.name, tm.content, tm.message_type,
         (tm.media_path IS NOT NULL OR tm.media_url IS NOT NULL),
         -- deleted_at entra com o lote "nada se apaga"; sem a coluna, nenhuma está apagada.
         (to_jsonb(tm) ->> 'deleted_at') IS NOT NULL,
         tm.created_at
  FROM public.team_messages tm
  LEFT JOIN public.profiles sender ON sender.id = tm.sender_id
  WHERE tm.conversation_id = v_conversation_id
    AND (p_before IS NULL OR tm.created_at < p_before)
  ORDER BY tm.created_at DESC, tm.id DESC
  LIMIT least(greatest(coalesce(p_limit, 50), 1), 100);
END;
$function$;

COMMENT ON FUNCTION public.read_department_channel(uuid, timestamptz, integer) IS
  'Administrador lê o canal de um departamento, só leitura. Cada página lida grava audit_logs (department_channel_read). Conversa particular e grupo não passam por aqui.';

REVOKE ALL ON FUNCTION public.read_department_channel(uuid, timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_department_channel(uuid, timestamptz, integer) TO authenticated;

-- 4) mensagem do cliente abre o ciclo de SLA --
-- I091 · Conversa sem resposta passa a existir no SLA
--
-- CAUSA: a única função que insere em public.conversation_sla é
-- register_first_response_internal, chamada quando o ATENDENTE responde. Cliente que escreveu e
-- nunca foi respondido não tem linha: some da conta, que por isso mostrava 100% respondidas
-- (medido em 26/12/2026: 4.826 ciclos, 0 com first_response_at nulo; 758 contatos escreveram
-- nos últimos 30 dias sem nenhuma resposta de atendente).
--
-- O QUE MUDA: a mensagem recebida do cliente abre o ciclo com first_response_at nulo quando o
-- contato não tem ciclo em aberto. A resposta fecha a espera no MESMO ciclo, pelo caminho que já
-- existe (20261219316000, passo 1). As telas já leem a tabela: painel de SLA ("pendentes"),
-- War Room, alertas e linha do tempo da conversa.
--
-- NÃO ABRE CICLO: grupo; mensagem apagada; contato na lixeira; conversa que continua encerrada
-- (ex.: nota de pesquisa, que não reabre); mensagem antiga trazida por importação (mais de 24 h,
-- a mesma janela de check_sla_alert_events); mensagem já respondida depois.
-- SEM carga do passado: vale das próximas mensagens em diante.
-- Falha aqui NUNCA derruba o recebimento da mensagem (vira WARNING).
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_messages_sla_open_cycle ON public.messages;
--   DROP FUNCTION IF EXISTS public.messages_sla_open_cycle_trigger();

CREATE OR REPLACE FUNCTION public.messages_sla_open_cycle_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_phone text;
  v_status text;
  v_deleted timestamptz;
BEGIN
  IF NEW.created_at < now() - interval '24 hours' THEN
    RETURN NULL;
  END IF;

  -- Roda depois de trg_conversation_reopen_on_inbound (ordem alfabética): se a mensagem
  -- reabriu a conversa, o status lido aqui já é o novo.
  SELECT c.phone, c.conversation_status, c.deleted_at
    INTO v_phone, v_status, v_deleted
    FROM public.contacts c
   WHERE c.id = NEW.contact_id;

  IF NOT FOUND OR v_deleted IS NOT NULL OR v_status IN ('resolved', 'archived') THEN
    RETURN NULL;
  END IF;

  IF v_phone LIKE '%@g.us'
     OR EXISTS (SELECT 1 FROM public.whatsapp_groups g
                 WHERE replace(g.group_id, '@g.us', '') = v_phone) THEN
    RETURN NULL;
  END IF;

  -- Mesma trava de register_first_response_internal: pergunta e resposta quase
  -- simultâneas não abrem dois ciclos.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.contact_id::text, 42));

  IF EXISTS (SELECT 1 FROM public.conversation_sla cs
              WHERE cs.contact_id = NEW.contact_id AND cs.resolved_at IS NULL)
     OR EXISTS (SELECT 1 FROM public.messages r
                 WHERE r.contact_id = NEW.contact_id
                   AND r.sender = 'agent'
                   AND r.status IN ('sent', 'delivered', 'read')
                   AND r.created_at > NEW.created_at) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.conversation_sla (contact_id, first_message_at)
  VALUES (NEW.contact_id, NEW.created_at)
  ON CONFLICT (contact_id) WHERE first_response_at IS NULL DO NOTHING;

  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'messages_sla_open_cycle_trigger: ciclo nao aberto (%)', SQLSTATE;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.messages_sla_open_cycle_trigger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_messages_sla_open_cycle ON public.messages;
CREATE TRIGGER trg_messages_sla_open_cycle
  AFTER INSERT ON public.messages
  FOR EACH ROW
  WHEN (NEW.sender = 'contact'
        AND NEW.contact_id IS NOT NULL
        AND NEW.whatsapp_group_id IS NULL
        AND NEW.is_deleted IS NOT TRUE)
  EXECUTE FUNCTION public.messages_sla_open_cycle_trigger();

COMMENT ON FUNCTION public.messages_sla_open_cycle_trigger() IS
  'Abre o ciclo de SLA (first_response_at nulo) na mensagem do cliente quando não há ciclo em aberto, para a conversa sem resposta aparecer.';

COMMIT;
