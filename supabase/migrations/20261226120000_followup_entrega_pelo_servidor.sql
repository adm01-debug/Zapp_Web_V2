-- 20261226120000_followup_entrega_pelo_servidor
--
-- Corrige o follow-up automático (L-06, 20261205170000): run_followup_sequences gravava
-- a mensagem em `messages` com status 'pending' e sem agent_id. Nada entrega 'pending':
-- claim_outbound_message exige 'sending' + agent_id, a varredura só olha 'sending' e
-- message-delivery só é chamada pelo navegador. A sequência avançava sem nada sair, e o
-- texto ia com {name} cru.
--
-- Medido em produção (tnnnlkbymytvtqngbbqh, leitura, 26/12/2026): followup_sequences = 0,
-- followup_executions = 0, messages 'pending' = 0. Nada a reprocessar.
--
-- O que muda:
--   1. run_followup_sequences enfileira no contrato oficial de saída ('sending', agent_id =
--      dono da conexão, client_message_id), troca {name} pelo nome do contato e devolve os
--      ids em `mensagens`. Conexão desconectada, pausada ou sem dono ativo: adia 1 h sem
--      gastar o passo. Contato apagado, bloqueado, arquivado, sem consentimento, na lista
--      de supressão (talkx_blacklist) ou sem telefone válido: cancela a execução.
--   2. run_followup_sequences_tick (cron 'followup-sequences-15min', comando inalterado)
--      passa a chamar a edge followup-dispatch quando há passo vencido; é ela que enfileira
--      (um por vez) e entrega: claim_outbound_message -> Evolution -> complete_outbound_message.
--   3. Segredo dedicado do job no Vault + RPC de leitura só para service_role (mesmo padrão
--      de 20261209031000_csat_enfileirar_e_despachar).
--   4. enroll_followup_sequence aceita a chamada vinda de trigger. O fechamento pela tela
--      (close_conversation_atomic, JWT 'authenticated') dispara
--      trg_enroll_followup_on_close, a função recusava por não ser service_role, o erro
--      virava WARNING e ninguém era inscrito. A chamada direta continua fechada pelo GRANT
--      (só postgres e service_role).
--
-- Aplicar somente depois do merge e do deploy da edge followup-dispatch (docs/agentes/banco.md).
--
-- rollback:
--   recriar run_followup_sequences com o corpo de
--   20261205170000_l05_l06_executores_automacao_followup.sql e
--   run_followup_sequences_tick (SECURITY INVOKER) com o de
--   20261208141500_crons_service_role_claim.sql;
--   recriar enroll_followup_sequence com o corpo de
--   20261205170000_l05_l06_executores_automacao_followup.sql;
--   DROP FUNCTION IF EXISTS public.get_followup_dispatch_cron_secret();

-- Só a ausência do schema vault (replay local sem a extensão) vira NOTICE; falha de
-- criação aborta a migration.
DO $$
BEGIN
  IF to_regclass('vault.secrets') IS NULL THEN
    RAISE NOTICE 'followup-dispatch: supabase_vault ausente - segredo nao criado neste ambiente.';
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'followup_dispatch_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'followup_dispatch_cron_secret',
      'Credencial de maquina do cron de followup-dispatch (pg_cron -> edge). Gerada in-db 2026-12-26. NUNCA logar.'
    );
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.get_followup_dispatch_cron_secret()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_secret text;
BEGIN
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'followup_dispatch_cron_secret'
  LIMIT 1;
  RETURN v_secret;
END;
$$;

REVOKE ALL ON FUNCTION public.get_followup_dispatch_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_followup_dispatch_cron_secret() TO service_role;

CREATE OR REPLACE FUNCTION public.run_followup_sequences(p_limit integer DEFAULT 100)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_exec record;
  v_step record;
  v_proximo record;
  v_contato record;
  v_owner_id uuid;
  v_instance text;
  v_message_id uuid;
  v_mensagens jsonb := '[]'::jsonb;
  v_enviados integer := 0;
  v_concluidos integer := 0;
  v_adiados integer := 0;
  v_cancelados integer := 0;
  v_falhas integer := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'run_followup_sequences: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  FOR v_exec IN
    SELECT fe.id, fe.sequence_id, fe.contact_id, fe.current_step, s.whatsapp_connection_id
      FROM public.followup_executions fe
      JOIN public.followup_sequences s ON s.id = fe.sequence_id
     WHERE fe.status IN ('pending', 'running')
       AND s.is_active
       AND fe.next_step_at IS NOT NULL
       AND fe.next_step_at <= now()
     ORDER BY fe.next_step_at
     LIMIT GREATEST(COALESCE(p_limit, 100), 1)
     FOR UPDATE OF fe SKIP LOCKED
  LOOP
    BEGIN
      SELECT st.id, st.step_order, st.delay_hours, st.message_template
        INTO v_step
        FROM public.followup_steps st
       WHERE st.sequence_id = v_exec.sequence_id
         AND st.step_order > v_exec.current_step
         AND st.is_active
       ORDER BY st.step_order
       LIMIT 1;

      IF NOT FOUND THEN
        -- Não há mais passo ativo: a sequência terminou.
        UPDATE public.followup_executions
           SET status = 'completed', completed_at = now(), next_step_at = NULL
         WHERE id = v_exec.id;
        v_concluidos := v_concluidos + 1;
        CONTINUE;
      END IF;

      SELECT c.id, c.name, c.phone,
             COALESCE(v_exec.whatsapp_connection_id, c.whatsapp_connection_id) AS connection_id
        INTO v_contato
        FROM public.contacts c
       WHERE c.id = v_exec.contact_id
         AND c.deleted_at IS NULL
         AND c.blocked_at IS NULL
         AND COALESCE(c.consent_status, 'unknown') <> 'revoked'
         -- Bloqueio manual, LGPD e lista importada ficam só na lista de supressão,
         -- sem mudar consent_status (mesma checagem de talkx-send e multiplix-send).
         AND NOT public.talkx_recipient_is_suppressed(c.id, c.phone)
         AND c.conversation_status IS DISTINCT FROM 'archived'
         AND regexp_replace(COALESCE(c.phone, ''), '\D', '', 'g') ~ '^[0-9]{8,15}$';

      IF NOT FOUND THEN
        UPDATE public.followup_executions
           SET status = 'cancelled', completed_at = now(), next_step_at = NULL
         WHERE id = v_exec.id;
        v_cancelados := v_cancelados + 1;
        CONTINUE;
      END IF;

      -- O claim de saída exige conexão conectada e perfil ativo; sem isso a mensagem
      -- morreria na fila com o passo já gasto.
      v_owner_id := NULL;
      v_instance := NULL;
      SELECT p.id, w.instance_id
        INTO v_owner_id, v_instance
        FROM public.whatsapp_connections w
        JOIN public.profiles p ON p.id = w.created_by AND p.is_active
       WHERE w.id = v_contato.connection_id
         AND w.status = 'connected'
         AND NULLIF(w.instance_id, '') IS NOT NULL;

      IF v_owner_id IS NULL OR public.is_instance_paused(v_instance) THEN
        UPDATE public.followup_executions
           SET next_step_at = now() + interval '1 hour'
         WHERE id = v_exec.id;
        v_adiados := v_adiados + 1;
        CONTINUE;
      END IF;

      INSERT INTO public.messages (
        contact_id, whatsapp_connection_id, agent_id, sender, content, message_type,
        is_read, status, status_updated_at, client_message_id
      ) VALUES (
        v_contato.id,
        v_contato.connection_id,
        v_owner_id,
        'agent',
        replace(v_step.message_template, '{name}',
                COALESCE(NULLIF(btrim(v_contato.name), ''), 'cliente')),
        -- followup_steps não guarda mídia: só existe passo de texto.
        'text',
        true,
        'sending',
        now(),
        gen_random_uuid()
      ) RETURNING id INTO v_message_id;

      -- Zera antes de buscar: sem isto o registro do passo anterior sobrevive em
      -- `v_proximo` e a sequência se dá por concluída com passo ainda pendente.
      v_proximo := NULL;
      SELECT st.step_order, st.delay_hours
        INTO v_proximo
        FROM public.followup_steps st
       WHERE st.sequence_id = v_exec.sequence_id
         AND st.step_order > v_step.step_order
         AND st.is_active
       ORDER BY st.step_order
       LIMIT 1;

      UPDATE public.followup_executions
         SET current_step = v_step.step_order,
             status = CASE WHEN v_proximo.step_order IS NULL THEN 'completed' ELSE 'running' END,
             next_step_at = CASE
               WHEN v_proximo.step_order IS NULL THEN NULL
               ELSE now() + make_interval(hours => v_proximo.delay_hours)
             END,
             completed_at = CASE WHEN v_proximo.step_order IS NULL THEN now() ELSE NULL END
       WHERE id = v_exec.id;

      v_mensagens := v_mensagens
        || jsonb_build_object('message_id', v_message_id, 'agent_id', v_owner_id);
      v_enviados := v_enviados + 1;
    EXCEPTION
      WHEN OTHERS THEN
        -- Um passo com problema não trava a fila: adia o relógio e conta a falha.
        UPDATE public.followup_executions
           SET next_step_at = now() + interval '1 hour'
         WHERE id = v_exec.id;
        v_falhas := v_falhas + 1;
        RAISE WARNING 'run_followup_sequences %: %', v_exec.id, SQLERRM;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true, 'enviados', v_enviados, 'concluidos', v_concluidos, 'adiados', v_adiados,
    'cancelados', v_cancelados, 'falhas', v_falhas, 'mensagens', v_mensagens
  );
END;
$$;

REVOKE ALL ON FUNCTION public.run_followup_sequences(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_followup_sequences(integer) TO service_role;

-- O cron só chama a edge quando há passo vencido. p_limit fica na assinatura para o
-- comando do job não mudar; o tamanho do lote é da edge.
CREATE OR REPLACE FUNCTION public.run_followup_sequences_tick(p_limit integer DEFAULT 100)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cron_secret text;
  v_anon_key text;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.followup_executions fe
      JOIN public.followup_sequences s ON s.id = fe.sequence_id
     WHERE fe.status IN ('pending', 'running')
       AND s.is_active
       AND fe.next_step_at <= now()
  ) THEN
    RETURN jsonb_build_object('ok', true, 'despachado', false);
  END IF;

  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'followup_dispatch_cron_secret' LIMIT 1;
  IF v_cron_secret IS NULL THEN
    RAISE EXCEPTION 'followup_dispatch: segredo dedicado ausente no Vault';
  END IF;

  SELECT decrypted_secret INTO v_anon_key
  FROM vault.decrypted_secrets WHERE name = 'zapp_anon_key' LIMIT 1;
  IF v_anon_key IS NULL THEN
    RAISE EXCEPTION 'followup_dispatch: zapp_anon_key ausente no Vault (gateway recusaria o POST)';
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/followup-dispatch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  RETURN jsonb_build_object('ok', true, 'despachado', true);
END;
$$;

REVOKE ALL ON FUNCTION public.run_followup_sequences_tick(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_followup_sequences_tick(integer) TO service_role;

-- Inscrição ao fechar a conversa (item 4).
CREATE OR REPLACE FUNCTION public.enroll_followup_sequence(
  p_contact_id uuid,
  p_trigger_event text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_seq record;
  v_primeiro record;
  v_inscritos integer := 0;
BEGIN
  -- Em trigger o auth.role() é o de quem fechou a conversa, não o do servidor.
  IF pg_trigger_depth() = 0 AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'enroll_followup_sequence: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  IF p_contact_id IS NULL OR p_trigger_event IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'p_contact_id e p_trigger_event sao obrigatorios');
  END IF;

  FOR v_seq IN
    SELECT s.id, s.name
      FROM public.followup_sequences s
     WHERE s.is_active AND s.trigger_event = p_trigger_event
  LOOP
    -- Uma inscrição ativa por contato e sequência: reentrar não reinicia o envio
    -- nem duplica os passos já entregues.
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.followup_executions fe
       WHERE fe.sequence_id = v_seq.id
         AND fe.contact_id = p_contact_id
         AND fe.status IN ('pending', 'running')
    );

    SELECT st.step_order, st.delay_hours
      INTO v_primeiro
      FROM public.followup_steps st
     WHERE st.sequence_id = v_seq.id AND st.is_active
     ORDER BY st.step_order
     LIMIT 1;

    CONTINUE WHEN NOT FOUND;

    INSERT INTO public.followup_executions (
      sequence_id, contact_id, current_step, status, started_at, next_step_at
    ) VALUES (
      v_seq.id, p_contact_id, 0, 'pending', now(),
      now() + make_interval(hours => v_primeiro.delay_hours)
    );

    v_inscritos := v_inscritos + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'inscritos', v_inscritos);
END;
$function$;

REVOKE ALL ON FUNCTION public.enroll_followup_sequence(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_followup_sequence(uuid, text) TO service_role;
