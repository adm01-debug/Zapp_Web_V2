CREATE OR REPLACE FUNCTION public.check_sla_violations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_agora timestamptz := now();
  v_novas integer := 0;
  r record;
  v_target integer;
  v_inicio timestamptz;
  v_elapsed integer;
  v_pct integer;
  v_faixa integer;
  v_contato_anterior uuid := NULL;
BEGIN
  -- Só conversas ABERTAS contam como violação viva: quem já foi resolvido não
  -- gera mais escalonamento (o histórico de violação do passado fica na tabela).
  -- No máximo dois ciclos por contato, em vez de todos os abertos:
  -- conversation_sla acumula uma linha por ciclo de primeira resposta e quase
  -- nada é fechado, então sem isso o laço repete o mesmo contato até 173 vezes,
  -- chamando um upsert idempotente que reescreve a mesma linha de
  -- sla_violations. Os dois ciclos escolhidos são os únicos que podem mudar o
  -- resultado: o que ainda não teve resposta (ramo a) e, entre os respondidos,
  -- o que espera há mais tempo (maior faixa do ramo b).
  FOR r IN
    WITH abertos AS (
      SELECT cs.id, cs.contact_id, cs.first_message_at, cs.first_response_at,
             c.queue_id, c.assigned_to
      FROM public.conversation_sla cs
      JOIN public.contacts c ON c.id = cs.contact_id
      WHERE cs.resolved_at IS NULL
        AND c.conversation_status IS DISTINCT FROM 'resolved'
        AND cs.first_message_at IS NOT NULL
    ),
    candidatos AS (
      -- o ciclo que ainda não teve resposta: só ele dispara o ramo (a), e o
      -- índice único parcial ux_conversation_sla_open_per_contact garante no
      -- máximo um por contato.
      SELECT * FROM abertos WHERE first_response_at IS NULL
      UNION ALL
      -- entre os já respondidos, o que espera há mais tempo: é dele que sai a
      -- maior faixa do ramo (b), porque sla_violation_upsert só sobe de faixa.
      SELECT DISTINCT ON (contact_id) * FROM abertos WHERE first_response_at IS NOT NULL
      ORDER BY contact_id, first_response_at, id
    )
    SELECT contact_id, first_message_at, first_response_at, queue_id, assigned_to
    FROM candidatos
    -- o que espera há mais tempo primeiro: é a candidata do ramo (b)
    ORDER BY contact_id, coalesce(first_response_at, first_message_at), id
  LOOP
    -- (a) primeira resposta
    IF r.first_response_at IS NULL THEN
      v_target := public.resolve_applicable_first_response_minutes(r.contact_id);
      v_inicio := r.first_message_at;
      v_elapsed := GREATEST(0, floor(extract(epoch FROM (v_agora - v_inicio)) / 60)::integer);
      v_pct := CASE WHEN coalesce(v_target, 0) > 0
                    THEN floor(v_elapsed * 100.0 / v_target)::integer ELSE 0 END;
      v_faixa := CASE WHEN v_pct >= 300 THEN 300
                      WHEN v_pct >= 200 THEN 200
                      WHEN v_pct >= 150 THEN 150 ELSE NULL END;
      IF v_faixa IS NOT NULL THEN
        v_novas := v_novas + public.sla_violation_upsert(
          r.contact_id, r.queue_id, r.assigned_to, 'first_response', v_faixa, v_target, v_elapsed);
      END IF;
    END IF;

    -- (b) resolução: o prazo corre desde a primeira resposta (ou desde a
    -- primeira mensagem, se o atendente ainda não respondeu). Uma vez por
    -- contato, na candidata que espera há mais tempo -- a primeira do contato
    -- pelo ORDER BY acima. Rodar nas duas candidatas daria o mesmo estado ativo,
    -- mas pela ordem poderia abrir e fechar uma faixa intermediária de
    -- histórico, que é exatamente o que a versão sem ORDER BY fazia ou não
    -- conforme o plano escolhido.
    IF v_contato_anterior IS DISTINCT FROM r.contact_id THEN
      v_contato_anterior := r.contact_id;
      v_target := public.resolve_applicable_resolution_minutes(r.contact_id);
      v_inicio := coalesce(r.first_response_at, r.first_message_at);
      v_elapsed := GREATEST(0, floor(extract(epoch FROM (v_agora - v_inicio)) / 60)::integer);
      v_pct := CASE WHEN coalesce(v_target, 0) > 0
                    THEN floor(v_elapsed * 100.0 / v_target)::integer ELSE 0 END;
      v_faixa := CASE WHEN v_pct >= 300 THEN 300
                      WHEN v_pct >= 200 THEN 200
                      WHEN v_pct >= 150 THEN 150 ELSE NULL END;
      IF v_faixa IS NOT NULL THEN
        v_novas := v_novas + public.sla_violation_upsert(
          r.contact_id, r.queue_id, r.assigned_to, 'resolution', v_faixa, v_target, v_elapsed);
      END IF;
    END IF;
  END LOOP;

  -- Fecha a violação ativa de quem já foi resolvido, para não ficar presa como
  -- ativa para sempre (o que travaria a UI de War Room).
  UPDATE public.sla_violations v
  SET resolved_at = v_agora
  WHERE v.resolved_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.contacts c
      WHERE c.id = v.contact_id
        AND (c.conversation_status = 'resolved'
             OR NOT EXISTS (SELECT 1 FROM public.conversation_sla cs
                            WHERE cs.contact_id = v.contact_id AND cs.resolved_at IS NULL))
    );

  RETURN v_novas;
END;
$function$
