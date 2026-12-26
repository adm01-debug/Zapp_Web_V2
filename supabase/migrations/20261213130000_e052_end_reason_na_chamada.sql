-- E052 - record_incoming_call_event passa a receber o motivo do fim (p_end_reason).
--
-- Por que: calls.status aceita so ringing/answered/ended/missed/busy/failed, entao
-- reject e timeout do provedor chegavam ao banco como o MESMO missed e a distincao
-- "recusada" x "nao atendida" se perdia antes de qualquer metrica. calls.end_reason
-- ja existe com o vocabulario certo (CHECK de 20260926800000), mas nenhuma RPC o
-- preenchia a partir do evento real - as linhas com end_reason='timeout' hoje vem do
-- varredor close_stale_calls, nao do webhook (20261014014129).
--
-- Decisao de mapeamento (a parte ambigua NAO foi chutada):
--   reject -> declined | timeout e missed -> no_answer | busy -> busy | failed -> failed
--   ended e terminate -> NULL (o provedor nao diz quem desligou; completed x cancelled x
--   cancelled_remote e decisao de negocio e contaminaria as metricas de Telefonia
--   WhatsApp - o status 'ended' continua gravado). 'timeout' fica reservado ao varredor,
--   que o usa para marcar a ORIGEM do fim.
--
-- Classe: CONTRATO (create or replace + DROP do overload antigo). Nenhum dado e
-- removido. ATENCAO ao padrao PGRST203 que a T26 introduziu e 20261004172554 teve de
-- corrigir: create or replace com um parametro a mais NAO substitui a funcao de 7
-- argumentos - cria uma identidade nova AO LADO dela, e chamadas com 7 argumentos
-- passam a casar com as duas (PGRST203). Por isso aqui, na ordem: recriar com 8,
-- fechar o ACL do de 8, e DROPAR o de 7.
--
-- Rollback (SQL executavel, na ordem):
--   DROP FUNCTION IF EXISTS public.record_incoming_call_event(uuid,uuid,text,boolean,text,boolean,text,text);
--   reexecutar supabase/migrations/20261002531230_t26_record_incoming_call_event_direction.sql
--   e, depois, supabase/migrations/20261004172554_fecha_record_incoming_call_event.sql.
--   Nenhuma linha de calls e tocada por este rollback.
create or replace function public.record_incoming_call_event(
  p_contact_id uuid,
  p_whatsapp_connection_id uuid,
  p_status text,
  p_is_video boolean,
  p_provider_event_id text default null,
  p_should_notify boolean default false,
  p_direction text default null,
  p_end_reason text default null
)
returns table (call_id uuid, notification_id uuid, notification_created boolean, duplicate boolean)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_agent_id uuid;
  v_agent_user_id uuid;
  v_contact_name text;
  v_contact_phone text;
  v_contact_connection_id uuid;
  v_event_id text := nullif(btrim(p_provider_event_id), '');
  v_end_reason text := nullif(btrim(p_end_reason), '');
  v_call_id uuid;
  v_persisted_status text;
  v_notification_id uuid;
  v_notification_candidate uuid;
  v_notification_created boolean := false;
  v_call_duplicate boolean := false;
  v_row_count integer := 0;
  v_existing_notification record;
BEGIN
  IF p_status NOT IN ('ringing', 'answered', 'ended', 'missed', 'busy', 'failed') THEN
    RAISE EXCEPTION 'invalid incoming call status' USING ERRCODE = '22023';
  END IF;
  IF v_event_id IS NOT NULL AND char_length(v_event_id) > 200 THEN
    RAISE EXCEPTION 'provider event id exceeds 200 characters' USING ERRCODE = '22023';
  END IF;
  -- E052: o vocabulario e o do CHECK calls_end_reason_check.
  IF v_end_reason IS NOT NULL AND v_end_reason NOT IN (
    'completed', 'hangup_local', 'hangup_remote', 'no_answer', 'busy', 'busy_here',
    'cancelled', 'cancelled_remote', 'declined', 'failed', 'timeout'
  ) THEN
    RAISE EXCEPTION 'invalid call end reason' USING ERRCODE = '22023';
  END IF;
  IF p_should_notify AND p_status <> 'ringing' THEN
    RAISE EXCEPTION 'only ringing calls can create notifications' USING ERRCODE = '22023';
  END IF;

  SELECT c.assigned_to, c.name, c.phone, c.whatsapp_connection_id
    INTO v_agent_id, v_contact_name, v_contact_phone, v_contact_connection_id
  FROM public.contacts AS c
  WHERE c.id = p_contact_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'incoming call contact not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_contact_connection_id IS DISTINCT FROM p_whatsapp_connection_id THEN
    RAISE EXCEPTION 'incoming call connection does not match contact' USING ERRCODE = '23514';
  END IF;

  IF v_agent_id IS NOT NULL THEN
    SELECT p.user_id INTO v_agent_user_id
    FROM public.profiles AS p
    WHERE p.id = v_agent_id;
  END IF;

  IF v_event_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.calls AS existing
      WHERE existing.whatsapp_connection_id = p_whatsapp_connection_id
        AND existing.provider_event_id = v_event_id
    ) INTO v_call_duplicate;

    INSERT INTO public.calls (
      contact_id, whatsapp_connection_id, agent_id, direction, status,
      started_at, answered_at, ended_at, notes, provider_event_id,
      channel, provider_call_id, peer_number, peer_name, end_reason
    ) VALUES (
      p_contact_id, p_whatsapp_connection_id, v_agent_id, coalesce(p_direction, 'inbound'), p_status,
      now(),
      CASE WHEN p_status = 'answered' THEN now() ELSE NULL END,
      CASE WHEN p_status IN ('ended', 'missed', 'busy', 'failed') THEN now() ELSE NULL END,
      CASE WHEN p_is_video THEN 'Chamada de vídeo' ELSE 'Chamada de voz' END,
      v_event_id,
      'whatsapp', v_event_id, v_contact_phone, v_contact_name, v_end_reason
    )
    ON CONFLICT (whatsapp_connection_id, provider_event_id)
      WHERE provider_event_id IS NOT NULL
    DO UPDATE SET
      contact_id = EXCLUDED.contact_id,
      -- preserva a atribuição histórica: o primeiro agente visto fica
      agent_id = COALESCE(public.calls.agent_id, EXCLUDED.agent_id),
      status = CASE
        WHEN public.calls.status IN ('ended', 'missed', 'busy', 'failed')
          THEN public.calls.status
        WHEN public.calls.status = 'answered' AND EXCLUDED.status = 'ringing'
          THEN public.calls.status
        ELSE EXCLUDED.status
      END,
      answered_at = COALESCE(public.calls.answered_at, EXCLUDED.answered_at),
      ended_at = COALESCE(public.calls.ended_at, EXCLUDED.ended_at),
      -- `notes` é metadado do provedor: o primeiro valor vence, nunca é reescrito
      notes = COALESCE(public.calls.notes, EXCLUDED.notes),
      channel = COALESCE(public.calls.channel, EXCLUDED.channel),
      provider_call_id = COALESCE(public.calls.provider_call_id, EXCLUDED.provider_call_id),
      peer_number = COALESCE(public.calls.peer_number, EXCLUDED.peer_number),
      peer_name = COALESCE(public.calls.peer_name, EXCLUDED.peer_name),
      -- E052: motivo do fim; o evento de termino sobrescreve o valor anterior
      end_reason = COALESCE(EXCLUDED.end_reason, public.calls.end_reason),
      talk_seconds = COALESCE(
        public.calls.talk_seconds,
        CASE
          WHEN COALESCE(public.calls.ended_at, EXCLUDED.ended_at) IS NOT NULL
           AND COALESCE(public.calls.answered_at, EXCLUDED.answered_at) IS NOT NULL
          THEN GREATEST(0, EXTRACT(EPOCH FROM (
                 COALESCE(public.calls.ended_at, EXCLUDED.ended_at)
                 - COALESCE(public.calls.answered_at, EXCLUDED.answered_at)
               ))::int)
          ELSE NULL
        END
      )
    RETURNING id, status INTO v_call_id, v_persisted_status;
  ELSE
    INSERT INTO public.calls (
      contact_id, whatsapp_connection_id, agent_id, direction, status,
      started_at, answered_at, ended_at, notes,
      channel, peer_number, peer_name, end_reason
    ) VALUES (
      p_contact_id, p_whatsapp_connection_id, v_agent_id, coalesce(p_direction, 'inbound'), p_status,
      now(),
      CASE WHEN p_status = 'answered' THEN now() ELSE NULL END,
      CASE WHEN p_status IN ('ended', 'missed', 'busy', 'failed') THEN now() ELSE NULL END,
      CASE WHEN p_is_video THEN 'Chamada de vídeo' ELSE 'Chamada de voz' END,
      'whatsapp', v_contact_phone, v_contact_name, v_end_reason
    ) RETURNING id, status INTO v_call_id, v_persisted_status;
  END IF;

  IF p_should_notify AND v_persisted_status = 'ringing' AND v_agent_user_id IS NOT NULL THEN
    v_notification_candidate := CASE
      WHEN v_event_id IS NULL THEN gen_random_uuid()
      ELSE md5(
        'zapp:incoming-call:v1:' || p_whatsapp_connection_id::text || ':' || v_event_id
      )::uuid
    END;

    INSERT INTO public.notifications (id, user_id, type, title, message, metadata)
    VALUES (
      v_notification_candidate,
      v_agent_user_id,
      'incoming_call',
      CASE WHEN p_is_video THEN '📹 Chamada de vídeo recebida' ELSE '📞 Chamada de voz recebida' END,
      COALESCE(NULLIF(v_contact_name, ''), v_contact_phone, 'Contato') || ' está ligando para você',
      jsonb_strip_nulls(jsonb_build_object(
        'contact_id', p_contact_id,
        'contact_name', COALESCE(NULLIF(v_contact_name, ''), v_contact_phone, 'Contato'),
        'phone', v_contact_phone,
        'is_video', p_is_video,
        'call_status', v_persisted_status,
        'whatsapp_connection_id', p_whatsapp_connection_id,
        'call_id', v_call_id,
        'event_id', v_event_id
      ))
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING id INTO v_notification_id;

    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_notification_created := v_row_count = 1;
    IF NOT v_notification_created THEN
      v_notification_id := v_notification_candidate;
      SELECT n.user_id, n.type, n.metadata INTO v_existing_notification
      FROM public.notifications AS n
      WHERE n.id = v_notification_candidate;
      IF NOT FOUND
        OR v_existing_notification.user_id IS DISTINCT FROM v_agent_user_id
        OR v_existing_notification.type IS DISTINCT FROM 'incoming_call'
        OR v_existing_notification.metadata->>'event_id' IS DISTINCT FROM v_event_id THEN
        RAISE EXCEPTION 'incoming call notification identity conflict' USING ERRCODE = '23505';
      END IF;
    END IF;
  END IF;

  RETURN QUERY SELECT
    v_call_id,
    v_notification_id,
    v_notification_created,
    v_call_duplicate OR (
      p_should_notify AND v_agent_user_id IS NOT NULL
      AND v_event_id IS NOT NULL AND NOT v_notification_created
    );
END;
$function$;

-- O de 7 argumentos continua vivo depois do create or replace acima: nasce ao lado.
-- Fecha o ACL do novo (so o webhook, que usa service_role, executa).
REVOKE EXECUTE ON FUNCTION public.record_incoming_call_event(uuid, uuid, text, boolean, text, boolean, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_incoming_call_event(uuid, uuid, text, boolean, text, boolean, text, text)
  TO service_role;

-- Remove o overload de 7. Sob guarda de existencia porque a migration pode ser
-- reexecutada (ensaio em PostgreSQL descartavel, replay de ambiente novo): sem isso
-- o REVOKE quebraria com "function ... does not exist" na segunda passada.
DO $e052$
BEGIN
  IF to_regprocedure('public.record_incoming_call_event(uuid,uuid,text,boolean,text,boolean,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE EXECUTE ON FUNCTION public.record_incoming_call_event(uuid, uuid, text, boolean, text, boolean, text) FROM PUBLIC, anon, authenticated';
    EXECUTE 'DROP FUNCTION public.record_incoming_call_event(uuid, uuid, text, boolean, text, boolean, text)';
  END IF;
END
$e052$;

comment on function public.record_incoming_call_event(uuid, uuid, text, boolean, text, boolean, text, text)
  is 'E052: grava a chamada do webhook Evolution; p_end_reason preserva o motivo do fim (end_reason) para nao colapsar reject/timeout em missed.';
