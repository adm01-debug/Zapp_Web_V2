CREATE OR REPLACE FUNCTION public.run_automation_tag_events(p_limit integer DEFAULT 200)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ev record;
  v_chave text;
  v_de timestamptz;
  v_erro text;
  v_total integer := 0;
  v_rodou integer;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'run_automation_tag_events: acesso restrito ao service_role' USING ERRCODE = '42501';
  END IF;

  FOR v_ev IN
    SELECT e.id, e.contact_id, e.tag, e.requested_by, c.whatsapp_connection_id, c.assigned_to,
           e.tag = ANY (COALESCE(c.tags, '{}'::text[])) AS ainda_tem
      FROM public.automation_tag_events e
      JOIN public.contacts c ON c.id = e.contact_id
     WHERE e.processed_at IS NULL
     ORDER BY e.created_at
     LIMIT p_limit
       FOR UPDATE OF e SKIP LOCKED
  LOOP
    -- Etiqueta posta por engano e retirada antes da rotina: nao dispara nada.
    IF NOT v_ev.ainda_tem THEN
      UPDATE public.automation_tag_events
         SET processed_at = now(), error = 'etiqueta retirada antes da automacao' WHERE id = v_ev.id;
      CONTINUE;
    END IF;

    -- A conversa que a automacao esta encerrando ja tem o encerramento gravado: conta so o que veio antes.
    v_de := transaction_timestamp();
    v_chave := 'tag_added:' || lower(btrim(v_ev.tag)) || ':' || v_ev.contact_id::text || ':'
               || public.contact_conversation_key(v_ev.contact_id, v_de);
    v_erro := NULL;
    BEGIN
      v_rodou := (public.run_automations('tag_added', v_ev.contact_id, v_ev.tag, v_chave,
                                         v_ev.whatsapp_connection_id, v_ev.assigned_to,
                                         v_de)->>'executadas')::integer;
      IF v_rodou = 0 THEN
        UPDATE public.automation_tag_events
           SET processed_at = now(), error = 'ja executada nesta conversa' WHERE id = v_ev.id;
        CONTINUE;
      END IF;
      -- run_automations nao para quando uma acao falha: guarda o motivo no historico.
      -- actions_skipped tambem guarda o que so foi repetido; o que quebrou esta marcado em idempotentes.
      SELECT CASE WHEN jsonb_array_length(x.actions_skipped) > COALESCE(x.idempotentes, 0)
                  THEN (SELECT string_agg(s, '; ')
                          FROM jsonb_array_elements_text(x.actions_skipped) AS s
                         WHERE s NOT LIKE '%: ja aplicado')
             END
        INTO v_erro
        FROM public.automation_executions x
       WHERE x.contact_id = v_ev.contact_id AND x.event_key = v_chave AND x.created_at = now();
    EXCEPTION WHEN OTHERS THEN
      v_erro := SQLERRM;
    END;

    UPDATE public.automation_tag_events SET processed_at = now(), error = v_erro WHERE id = v_ev.id;
    v_total := v_total + 1;

    IF v_erro IS NOT NULL AND v_ev.requested_by IS NOT NULL THEN
      BEGIN
        INSERT INTO public.notifications (user_id, title, message, type, metadata, dedupe_key)
        VALUES (v_ev.requested_by, 'Automação não rodou por inteiro',
                'A etiqueta "' || v_ev.tag || '" foi salva, mas a automação ligada a ela falhou. Avise o administrador.',
                'warning', jsonb_build_object('contact_id', v_ev.contact_id, 'tag', v_ev.tag),
                'automacao-etiqueta-falhou:' || v_ev.id)
        ON CONFLICT DO NOTHING;
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'run_automation_tag_events: aviso nao gravado: %', SQLERRM;
      END;
    END IF;
  END LOOP;

  RETURN v_total;
END;
$function$
