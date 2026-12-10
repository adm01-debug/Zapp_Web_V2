-- Copiloto RADAR (cluster C1) — liga as tabelas das Fases 13-15 que estavam orfas.
--
-- Estado medido em producao (2026-12-09, SUPABASE - ZAPP WEB V2 - MCP, somente leitura):
-- as 7 tabelas copilot_* da migration 20261031100000 tem 0 linhas e nenhum consumidor no
-- codigo. Esta migration entrega o lado do banco do que a UI passa a usar:
--
--   1. copilot_sessions / copilot_insights: SELECT para admin/supervisor. Sem isso o
--      supervisor nao le etapa, temperatura nem briefing do vendedor e o pedido de ajuda
--      chega sem contexto (CV-123).
--   2. copilot_help_requests: resolved_at/resolved_by + UPDATE so do supervisor (so essas
--      duas colunas) + um pedido aberto por conversa. Sem isso a fila nao esvazia e nao ha
--      "tempo de resposta do supervisor" (CV-123).
--   3. copilot_objection_catalog: CHECK de status, reviewed_by/reviewed_at, UPDATE so do
--      supervisor (so status/reviewed_*), INSERT sempre como 'pending_review' e SELECT
--      fechado: aprovada = todos; pendente/rejeitada = autor e supervisor. Antes qualquer
--      autenticado lia sugestao nao revisada e o vendedor podia gravar status='approved'
--      direto (CV-130 "nada entra sem aprovacao humana", CV-139).
--   4. copilot_outcomes: SELECT tambem para admin/supervisor (CV-137).
--   5. enqueue_copilot_tick_on_contact_message: respeita o opt-out de
--      copilot_seller_settings (opted_in = false) antes de criar sessao e job de IA (CV-116).
--   6. LGPD (CV-115): delete_contact/delete_contacts tambem apagam nota, momentos de
--      aprendizado e sugestoes de objecao da conversa (conversation_id = contact_id).
--
-- Nenhuma tabela e criada ou removida; nenhum dado existente e reescrito (todas com 0 linhas).
--
-- Rollback:
--   DROP POLICY IF EXISTS copilot_sessions_supervisor_select ON public.copilot_sessions;
--   DROP POLICY IF EXISTS copilot_insights_supervisor_select ON public.copilot_insights;
--   DROP POLICY IF EXISTS copilot_help_requests_update ON public.copilot_help_requests;
--   DROP INDEX IF EXISTS public.copilot_help_requests_open_per_conversation;
--   ALTER TABLE public.copilot_help_requests DROP COLUMN IF EXISTS resolved_at, DROP COLUMN IF EXISTS resolved_by;
--   DROP POLICY IF EXISTS copilot_objection_catalog_update ON public.copilot_objection_catalog;
--   ALTER TABLE public.copilot_objection_catalog DROP CONSTRAINT IF EXISTS copilot_objection_catalog_status_check,
--     DROP COLUMN IF EXISTS reviewed_by, DROP COLUMN IF EXISTS reviewed_at;
--   (policies de SELECT/INSERT de objection_catalog e outcomes: reaplicar 20261107133000)
--   (funcoes: reaplicar 20261115010000 e 20261129200100 com CREATE OR REPLACE)

-- 1. Supervisor le sessao e insights do copiloto ---------------------------------
DROP POLICY IF EXISTS copilot_sessions_supervisor_select ON public.copilot_sessions;
CREATE POLICY copilot_sessions_supervisor_select ON public.copilot_sessions
  FOR SELECT TO authenticated USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS copilot_insights_supervisor_select ON public.copilot_insights;
CREATE POLICY copilot_insights_supervisor_select ON public.copilot_insights
  FOR SELECT TO authenticated USING (public.is_admin_or_supervisor(auth.uid()));

-- 2. Pedido de ajuda: atendimento pelo supervisor --------------------------------
ALTER TABLE public.copilot_help_requests
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS resolved_by uuid;

-- Um pedido aberto por conversa por vez.
CREATE UNIQUE INDEX IF NOT EXISTS copilot_help_requests_open_per_conversation
  ON public.copilot_help_requests (conversation_id) WHERE resolved_at IS NULL;

DROP POLICY IF EXISTS copilot_help_requests_update ON public.copilot_help_requests;
CREATE POLICY copilot_help_requests_update ON public.copilot_help_requests
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()) AND resolved_by = auth.uid());

-- O supervisor so marca o atendimento; seller_id/conversation_id nao se reescrevem.
REVOKE UPDATE ON public.copilot_help_requests FROM authenticated;
GRANT UPDATE (resolved_at, resolved_by) ON public.copilot_help_requests TO authenticated;

-- 3. Catalogo de objecoes: revisao humana ----------------------------------------
ALTER TABLE public.copilot_objection_catalog
  ADD COLUMN IF NOT EXISTS reviewed_by uuid,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'copilot_objection_catalog_status_check'
       AND conrelid = 'public.copilot_objection_catalog'::regclass
  ) THEN
    ALTER TABLE public.copilot_objection_catalog
      ADD CONSTRAINT copilot_objection_catalog_status_check
      CHECK (status IN ('pending_review', 'approved', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS copilot_objection_catalog_status_created_idx
  ON public.copilot_objection_catalog (status, created_at DESC);

DROP POLICY IF EXISTS copilot_objection_catalog_insert ON public.copilot_objection_catalog;
CREATE POLICY copilot_objection_catalog_insert ON public.copilot_objection_catalog
  FOR INSERT TO authenticated WITH CHECK (
    submitted_by = auth.uid() AND status = 'pending_review' AND reviewed_by IS NULL
  );

DROP POLICY IF EXISTS copilot_objection_catalog_select ON public.copilot_objection_catalog;
CREATE POLICY copilot_objection_catalog_select ON public.copilot_objection_catalog
  FOR SELECT TO authenticated USING (
    status = 'approved'
    OR submitted_by = auth.uid()
    OR public.is_admin_or_supervisor(auth.uid())
  );

DROP POLICY IF EXISTS copilot_objection_catalog_update ON public.copilot_objection_catalog;
CREATE POLICY copilot_objection_catalog_update ON public.copilot_objection_catalog
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()) AND reviewed_by = auth.uid());

REVOKE UPDATE ON public.copilot_objection_catalog FROM authenticated;
GRANT UPDATE (status, reviewed_by, reviewed_at) ON public.copilot_objection_catalog TO authenticated;

-- 4. Desfecho da venda: supervisor compara vencedoras e perdidas -----------------
DROP POLICY IF EXISTS copilot_outcomes_select ON public.copilot_outcomes;
CREATE POLICY copilot_outcomes_select ON public.copilot_outcomes
  FOR SELECT TO authenticated USING (
    seller_id = auth.uid()
    OR public.is_admin_or_supervisor(auth.uid())
  );

-- 5. Gatilho do motor respeita o opt-out do vendedor -----------------------------
-- Igual a 20261115010000, com um unico acrescimo: sai cedo quando o vendedor dono do
-- contato desligou o copiloto (copilot_seller_settings.opted_in = false). Sem linha = ligado.
CREATE OR REPLACE FUNCTION public.enqueue_copilot_tick_on_contact_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_contact  record;
  v_user_id  uuid;
  v_session  uuid;
BEGIN
  BEGIN
    IF EXISTS (
      SELECT 1 FROM public.feature_flags
       WHERE key = 'ai.capability.copilot_live' AND enabled = false
    ) THEN
      RETURN NEW;
    END IF;

    SELECT c.id, c.assigned_to, c.deleted_at, c.is_lid_legacy, c.contact_type
      INTO v_contact
      FROM public.contacts c
     WHERE c.id = NEW.contact_id;
    IF NOT FOUND
       OR v_contact.deleted_at IS NOT NULL
       OR coalesce(v_contact.is_lid_legacy, false)
       -- copiloto de VENDAS: só cliente (colaborador, fornecedor, transportadora… ficam fora)
       OR coalesce(v_contact.contact_type, 'cliente') <> 'cliente'
       OR v_contact.assigned_to IS NULL THEN
      RETURN NEW;
    END IF;

    -- contacts.assigned_to guarda profiles.id; as tabelas do copiloto usam auth.users.id.
    SELECT p.user_id INTO v_user_id FROM public.profiles p WHERE p.id = v_contact.assigned_to;
    IF v_user_id IS NULL THEN
      RETURN NEW;
    END IF;

    -- Opt-out do vendedor (CV-116): desligado = nenhuma sessao e nenhum tick de IA.
    IF EXISTS (
      SELECT 1 FROM public.copilot_seller_settings s
       WHERE s.seller_id = v_user_id AND s.opted_in = false
    ) THEN
      RETURN NEW;
    END IF;

    INSERT INTO public.copilot_sessions (conversation_id, contact_id, profile_id, last_contact_message_at)
    VALUES (NEW.contact_id, NEW.contact_id, v_user_id, NEW.created_at)
    ON CONFLICT (conversation_id) DO UPDATE
      SET last_contact_message_at = GREATEST(
            coalesce(public.copilot_sessions.last_contact_message_at, EXCLUDED.last_contact_message_at),
            EXCLUDED.last_contact_message_at),
          profile_id = EXCLUDED.profile_id
    RETURNING id INTO v_session;

    INSERT INTO public.ai_jobs (idempotency_key, kind, function_name, user_id, payload, priority, available_at, max_attempts)
    VALUES (
      'copilot.tick:' || NEW.contact_id::text || ':' || floor(extract(epoch FROM now()) / 4)::bigint::text,
      'copilot.tick',
      'copilot-live',
      v_user_id,
      jsonb_build_object(
        'session_id', v_session,
        'contact_id', NEW.contact_id,
        'profile_id', v_user_id,
        'trigger_message_id', NEW.id
      ),
      50,
      now() + interval '4 seconds',
      3
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'copilot tick nao agendado para a mensagem %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_copilot_tick_on_contact_message() FROM PUBLIC, anon, authenticated;

-- 6. LGPD (CV-115): contato excluido leva nota, marcacoes e sugestoes do copiloto ----
-- Iguais a 20261129200100, com 3 DELETE a mais. conversation_id = contact_id (definido no
-- gatilho acima). copilot_sessions leva copilot_insights pela FK ON DELETE CASCADE.
CREATE OR REPLACE FUNCTION public.delete_contact(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_id uuid; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.contacts c
     SET deleted_at = now()
   WHERE c.id = p_id
     AND c.deleted_at IS NULL
     AND public.can_edit_contact(c.assigned_to, c.queue_id,
              (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
              (SELECT public.get_profile_id_for_user(auth.uid())),
              (SELECT public.is_admin_or_supervisor(auth.uid())))
  RETURNING c.id INTO v_id;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Contato nao encontrado ou sem permissao para excluir.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  DELETE FROM public.copilot_sessions WHERE contact_id = v_id;
  DELETE FROM public.copilot_feedback WHERE contact_id = v_id;
  DELETE FROM public.copilot_help_requests WHERE contact_id = v_id;
  DELETE FROM public.copilot_outcomes WHERE contact_id = v_id;
  DELETE FROM public.copilot_conversation_scores WHERE conversation_id = v_id;
  DELETE FROM public.copilot_learning_moments WHERE conversation_id = v_id;
  DELETE FROM public.copilot_objection_catalog WHERE conversation_id = v_id;

  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_count integer; v_ids uuid[]; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  WITH excluidos AS (
    UPDATE public.contacts c
       SET deleted_at = now()
     WHERE c.id = ANY(p_ids)
       AND c.deleted_at IS NULL
       AND public.can_edit_contact(c.assigned_to, c.queue_id,
                (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
                (SELECT public.get_profile_id_for_user(auth.uid())),
                (SELECT public.is_admin_or_supervisor(auth.uid())))
    RETURNING c.id
  )
  SELECT array_agg(id), count(*) INTO v_ids, v_count FROM excluidos;

  v_count := coalesce(v_count, 0);

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Nenhum contato excluido: sem permissao ou ja excluido.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  DELETE FROM public.copilot_sessions WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_feedback WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_help_requests WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_outcomes WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_conversation_scores WHERE conversation_id = ANY(v_ids);
  DELETE FROM public.copilot_learning_moments WHERE conversation_id = ANY(v_ids);
  DELETE FROM public.copilot_objection_catalog WHERE conversation_id = ANY(v_ids);

  RETURN v_count;
END;
$function$;
