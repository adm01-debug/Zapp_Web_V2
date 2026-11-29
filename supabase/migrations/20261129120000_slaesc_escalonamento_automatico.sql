-- SLA-ESC — escalonamento automático de SLA (DOC-CRON-001)
-- Rollback (SQL executável, na ordem):
--   SELECT cron.unschedule('sla-escalation-5min') WHERE EXISTS
--     (SELECT 1 FROM cron.job WHERE jobname = 'sla-escalation-5min');
--   DROP FUNCTION IF EXISTS public.check_sla_violations();
--   DROP FUNCTION IF EXISTS public.resolve_applicable_resolution_minutes(uuid);
--   DROP TABLE IF EXISTS public.sla_violations;
--
-- ETAPA: escalonamento automático de SLA. Origem: item SLA-ESC da fila
-- (docs/pendencias/escalonamento-automa-tico-de-sla-doc-cron-001-slaesc.md),
-- que registrava grep = 0 para tabela/função/cron de escalonamento.
--
-- O QUE ESTA MIGRATION CRIA (100% ADITIVO — nenhuma tabela, coluna, policy ou
-- grant existente muda):
--
--   1. public.sla_violations — o histórico de violações com o nível de
--      escalonamento. Uma linha por (contato, tipo, faixa) ATIVA: quando o
--      percentual do prazo sobe de faixa (150% → 200% → 300%), a linha da faixa
--      anterior é fechada (resolved_at) e nasce a da faixa nova. O índice único
--      PARCIAL em (contact_id, violation_type) WHERE resolved_at IS NULL garante
--      no máximo UMA violação ativa por contato+tipo, o que torna
--      check_sla_violations idempotente: rodar de 5 em 5 minutos não duplica.
--
--   2. public.resolve_applicable_resolution_minutes(uuid) — gêmea de
--      resolve_applicable_first_response_minutes (que já existia), com a mesma
--      precedência de escopo (contato > empresa > cargo > tipo > fila > agente >
--      configuração default). Sem ela não havia como saber o prazo de resolução
--      por contato.
--
--   3. public.check_sla_violations() — varredura chamada pelo cron. Para cada
--      contato com conversa aberta calcula o percentual do prazo consumido e
--      registra a faixa atingida (150/200/300%). SECURITY DEFINER porque escreve
--      em nome do sistema e precisa ver todos os contatos.
--
--   4. cron.schedule('sla-escalation-5min', '*/5 * * * *') — o agendador.
--      Envolvido em bloco que não quebra a migration se a extensão pg_cron não
--      estiver disponível (ambiente local de replay não a tem) — nesse caso só
--      a função é criada e o agendamento fica a cargo do ambiente.
--
-- RLS em sla_violations: SELECT só para quem VÊ o contato (is_contact_visible_to_user,
-- o mesmo predicado canônico já usado em sla_alert_events). Nenhum papel de
-- cliente escreve: só a função SECURITY DEFINER.
--
-- search_path = pg_catalog, public (nomes públicos qualificados).
-- Sem BEGIN/COMMIT de topo: o gateway/replay controla a transação.

-- ============================================================================
-- 1) Histórico de violações com o nível de escalonamento
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.sla_violations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  queue_id uuid REFERENCES public.queues(id) ON DELETE SET NULL,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  violation_type text NOT NULL CHECK (violation_type IN ('first_response', 'resolution')),
  -- Faixa atingida: 150 = aviso, 200 = crítico, 300 = grave.
  escalation_pct integer NOT NULL CHECK (escalation_pct IN (150, 200, 300)),
  target_minutes integer NOT NULL CHECK (target_minutes > 0),
  elapsed_minutes integer NOT NULL CHECK (elapsed_minutes >= 0),
  detected_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.sla_violations IS
  'SLA-ESC: violações de SLA com faixa de escalonamento (150/200/300%% do prazo). Uma ativa por contato+tipo.';

CREATE UNIQUE INDEX IF NOT EXISTS sla_violations_ativos_uidx
  ON public.sla_violations (contact_id, violation_type)
  WHERE resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS sla_violations_fila_ativa_idx
  ON public.sla_violations (queue_id, escalation_pct, detected_at DESC)
  WHERE resolved_at IS NULL;

ALTER TABLE public.sla_violations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sla_violations'
      AND policyname = 'sla_violations_select_contato_visivel'
  ) THEN
    CREATE POLICY sla_violations_select_contato_visivel
      ON public.sla_violations FOR SELECT
      USING (public.is_contact_visible_to_user(contact_id, auth.uid()));
  END IF;
END
$$;

REVOKE INSERT, UPDATE, DELETE ON public.sla_violations FROM PUBLIC;
GRANT SELECT ON public.sla_violations TO authenticated;

-- ============================================================================
-- 2) Prazo de resolução aplicável ao contato (gêmea do first_response)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.resolve_applicable_resolution_minutes(p_contact_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_company text;
  v_job_title text;
  v_contact_type text;
  v_queue_id uuid;
  v_assigned_to uuid;
  v_minutes integer;
BEGIN
  SELECT c.company, c.job_title, c.contact_type, c.queue_id, c.assigned_to
  INTO v_company, v_job_title, v_contact_type, v_queue_id, v_assigned_to
  FROM public.contacts c
  WHERE c.id = p_contact_id;

  -- Mesma precedência de resolve_applicable_first_response_minutes, numa
  -- consulta só: cada nível vale na ausência dos mais específicos.
  SELECT rule.resolution_minutes
  INTO v_minutes
  FROM public.sla_rules rule
  WHERE rule.is_active = true
    AND (
      (rule.contact_id IS NOT NULL AND rule.contact_id = p_contact_id)
      OR (rule.contact_id IS NULL AND rule.company IS NOT NULL AND rule.company = v_company)
      OR (rule.contact_id IS NULL AND rule.company IS NULL
          AND rule.job_title IS NOT NULL AND rule.job_title = v_job_title)
      OR (rule.contact_id IS NULL AND rule.company IS NULL AND rule.job_title IS NULL
          AND rule.contact_type IS NOT NULL AND rule.contact_type = v_contact_type)
      OR (rule.contact_id IS NULL AND rule.queue_id IS NOT NULL AND rule.queue_id = v_queue_id)
      OR (rule.contact_id IS NULL AND rule.agent_id IS NOT NULL AND rule.agent_id = v_assigned_to)
    )
  ORDER BY
    CASE
      WHEN rule.contact_id IS NOT NULL THEN 1
      WHEN rule.company IS NOT NULL THEN 2
      WHEN rule.job_title IS NOT NULL THEN 3
      WHEN rule.contact_type IS NOT NULL THEN 4
      WHEN rule.queue_id IS NOT NULL THEN 5
      ELSE 6
    END,
    rule.priority DESC,
    rule.created_at,
    rule.id
  LIMIT 1;

  IF v_minutes IS NOT NULL THEN
    RETURN v_minutes;
  END IF;

  SELECT sc.resolution_minutes
  INTO v_minutes
  FROM public.sla_configurations sc
  WHERE sc.is_active = true AND sc.is_default = true
  LIMIT 1;

  RETURN coalesce(v_minutes, 60);
END;
$$;

COMMENT ON FUNCTION public.resolve_applicable_resolution_minutes(uuid) IS
  'SLA-ESC: prazo de resolução (minutos) aplicável ao contato, com a mesma precedência de escopo das regras de primeira resposta.';

-- ============================================================================
-- 3) Varredura de violações (chamada pelo cron)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_sla_violations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_agora timestamptz := now();
  v_novas integer := 0;
  r record;
  v_target integer;
  v_inicio timestamptz;
  v_elapsed integer;
  v_pct integer;
  v_faixa integer;
BEGIN
  -- Só conversas ABERTAS contam como violação viva: quem já foi resolvido não
  -- gera mais escalonamento (o histórico de violação do passado fica na tabela).
  FOR r IN
    SELECT cs.contact_id,
           cs.first_message_at,
           cs.first_response_at,
           c.queue_id,
           c.assigned_to
    FROM public.conversation_sla cs
    JOIN public.contacts c ON c.id = cs.contact_id
    WHERE cs.resolved_at IS NULL
      AND c.conversation_status IS DISTINCT FROM 'resolved'
      AND cs.first_message_at IS NOT NULL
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
    -- primeira mensagem, se o atendente ainda não respondeu).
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
$$;

COMMENT ON FUNCTION public.check_sla_violations() IS
  'SLA-ESC: varre conversas abertas, calcula %% do prazo consumido e registra a faixa 150/200/300%%. Idempotente.';

-- ============================================================================
-- 4) Upsert idempotente de uma faixa de violação
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sla_violation_upsert(
  p_contact_id uuid,
  p_queue_id uuid,
  p_assigned_to uuid,
  p_tipo text,
  p_faixa integer,
  p_target integer,
  p_elapsed integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_id uuid;
  v_faixa_atual integer;
BEGIN
  SELECT v.id, v.escalation_pct
  INTO v_id, v_faixa_atual
  FROM public.sla_violations v
  WHERE v.contact_id = p_contact_id
    AND v.violation_type = p_tipo
    AND v.resolved_at IS NULL
  FOR UPDATE;

  IF v_id IS NULL THEN
    INSERT INTO public.sla_violations
      (contact_id, queue_id, assigned_to, violation_type, escalation_pct, target_minutes, elapsed_minutes)
    VALUES (p_contact_id, p_queue_id, p_assigned_to, p_tipo, p_faixa, p_target, p_elapsed);
    RETURN 1;
  END IF;

  IF v_faixa_atual = p_faixa THEN
    -- Já registrado nesta faixa: só atualiza o tempo decorrido, não conta como nova.
    UPDATE public.sla_violations
    SET elapsed_minutes = p_elapsed
    WHERE id = v_id;
    RETURN 0;
  END IF;

  IF p_faixa > v_faixa_atual THEN
    -- Subiu de faixa: fecha a anterior e abre a nova (histórico preservado).
    UPDATE public.sla_violations
    SET resolved_at = now(), elapsed_minutes = p_elapsed
    WHERE id = v_id;
    INSERT INTO public.sla_violations
      (contact_id, queue_id, assigned_to, violation_type, escalation_pct, target_minutes, elapsed_minutes)
    VALUES (p_contact_id, p_queue_id, p_assigned_to, p_tipo, p_faixa, p_target, p_elapsed);
    RETURN 1;
  END IF;

  RETURN 0;
END;
$$;

REVOKE ALL ON FUNCTION public.sla_violation_upsert(uuid, uuid, uuid, text, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_sla_violations() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.resolve_applicable_resolution_minutes(uuid) FROM PUBLIC;

-- ============================================================================
-- 5) Agendador (só quando pg_cron existe — replay local não o tem)
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sla-escalation-5min') THEN
      PERFORM cron.schedule('sla-escalation-5min', '*/5 * * * *',
                            $cron$SELECT public.check_sla_violations();$cron$);
    END IF;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SLA-ESC: agendamento pg_cron nao aplicado (%) — funcao criada, cron fica para o ambiente.', SQLERRM;
END
$$;
