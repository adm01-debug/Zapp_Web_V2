-- E029 (plano de pendências, P1 · Origem: n 2558, 3117, 3211)
--
-- Dois buracos no mesmo fluxo de "nota":
--
-- 1) `csat_surveys`: a policy de INSERT de `authenticated` só exigia `agent_id` do
--    próprio atendente. Qualquer atendente podia gravar um convite já `scheduled`,
--    com `message_text` livre e `send_at` no passado, para QUALQUER contato — o cron
--    (trigger_csat_dispatch) enviaria o texto ao cliente. O claim não deduplicava:
--    dois convites devidos do mesmo contato saíam no mesmo lote.
--
-- 2) `training_sessions`: a tela calculava a nota no navegador e gravava
--    `score/feedback/status/completed_at` por UPDATE direto; nada impedia concluir
--    uma sessão já concluída nem inventar a nota no console.
--
-- Correções: INSERT de `authenticated` em `csat_surveys` passa a exigir o status de
-- convite pendente (`scheduled`), `message_text` vazio e `send_at` não passado, e o
-- contato da própria carteira (ou admin/supervisor). O claim passa a levar no máximo
-- um convite por contato (`DISTINCT ON`). `training_sessions` ganha a RPC
-- `complete_training_session` (a nota é calculada NO SERVIDOR, a partir do que o
-- atendente escreveu) e um gatilho que barra INSERT já concluído e o UPDATE de
-- nota/resultado pelo cliente.
--
-- Rollback executável no rodapé (formato `-- ROLLBACK (SQL executavel:`).

-- ── 1. csat_surveys: convite do atendente é só pendente, vazio e para contato visível ──
DROP POLICY IF EXISTS "Users can insert CSAT surveys" ON public.csat_surveys;
CREATE POLICY "Users can insert CSAT surveys" ON public.csat_surveys
  FOR INSERT TO authenticated
  WITH CHECK (
    (agent_id IS NULL OR agent_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()))
    AND status = 'scheduled'
    AND (message_text IS NULL OR btrim(message_text) = '')
    AND (send_at IS NULL OR send_at >= now() - interval '5 minutes')
    AND conversation_id IS NOT NULL
    AND EXISTS (
      SELECT 1
        FROM public.conversations conv
       WHERE conv.id = csat_surveys.conversation_id
         AND conv.contact_id = csat_surveys.contact_id
         AND (
           conv.assigned_to IN (SELECT id FROM profiles WHERE user_id = auth.uid())
           OR public.is_admin_or_supervisor(auth.uid())
         )
    )
  );

-- ── 2. claim: um convite por contato no mesmo lote ──
CREATE OR REPLACE FUNCTION public.claim_due_csat_surveys(p_limit integer DEFAULT 50)
RETURNS TABLE (
  id uuid,
  contact_id uuid,
  agent_id uuid,
  phone text,
  message_text text,
  send_at timestamptz,
  conversation_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit integer;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 THEN
    RAISE EXCEPTION 'invalid_csat_limit' USING errcode = '22023';
  END IF;
  v_limit := least(p_limit, 200);

  UPDATE public.csat_surveys s
     SET status = 'failed'
   WHERE s.status = 'scheduled'
     AND NOT EXISTS (
       SELECT 1
         FROM public.contacts c
        WHERE c.id = s.contact_id
          AND c.deleted_at IS NULL
          AND coalesce(c.consent_status, 'unknown') <> 'revoked'
     );

  -- E029: DISTINCT ON + FOR UPDATE SKIP LOCKED não se combinam na mesma query
  -- (`FOR UPDATE is not allowed with DISTINCT`), então o desempate por contato é
  -- feito aqui e o travamento por linha vem no UPDATE final.
  RETURN QUERY
  WITH devidos AS (
    SELECT DISTINCT ON (s.contact_id)
           s.id, s.contact_id, s.agent_id, c.phone, s.message_text, s.send_at, s.conversation_id
      FROM public.csat_surveys s
      JOIN public.contacts c ON c.id = s.contact_id
     WHERE s.status = 'scheduled'
       AND s.send_at <= now()
       AND c.deleted_at IS NULL
       AND coalesce(c.consent_status, 'unknown') <> 'revoked'
       AND NOT EXISTS (
         SELECT 1
           FROM public.csat_surveys anterior
          WHERE anterior.contact_id = s.contact_id
            AND anterior.id <> s.id
            AND anterior.status IN ('sent', 'responded')
            AND anterior.created_at > now() - interval '30 days'
       )
     ORDER BY s.contact_id, s.send_at
  ), lote AS (
    SELECT * FROM devidos
     ORDER BY send_at
     LIMIT v_limit
  )
  UPDATE public.csat_surveys s
     SET status = 'sent'
    FROM lote d
   WHERE s.id = d.id
     AND s.status = 'scheduled'
  RETURNING s.id, d.contact_id, d.agent_id, d.phone, d.message_text, d.send_at, d.conversation_id;
END;
$$;

-- ── 3. training_sessions: nota calculada no servidor ──
CREATE OR REPLACE FUNCTION public.training_session_score(p_respostas text[])
RETURNS TABLE (score integer, feedback text)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_respostas text[] := coalesce(p_respostas, ARRAY[]::text[]);
  v_total integer;
  v_atendidos integer := 0;
  v_score integer;
  v_detalhe boolean;
  v_acao boolean;
  v_empatia boolean;
  v_texto text;
  v_faltas text[] := ARRAY[]::text[];
  v_prefixo text;
  v_lista text;
BEGIN
  IF array_length(v_respostas, 1) IS NULL THEN
    RETURN QUERY SELECT 40, 'Nenhuma resposta do atendente foi registrada nesta sessão.'::text;
    RETURN;
  END IF;

  v_total := 3 * array_length(v_respostas, 1);
  v_detalhe := true;
  v_acao := true;
  v_empatia := true;

  FOREACH v_texto IN ARRAY v_respostas LOOP
    v_texto := btrim(coalesce(v_texto, ''));
    IF length(v_texto) >= 60 THEN
      v_atendidos := v_atendidos + 1;
    ELSE
      v_detalhe := false;
    END IF;
    IF v_texto ~* '\m(vou|irei|vamos|encaminh\w*|verific\w*|resolv\w*|solucion\w*|providenci\w*|ajust\w*|chec\w*|analis\w*)\M' THEN
      v_atendidos := v_atendidos + 1;
    ELSE
      v_acao := false;
    END IF;
    IF v_texto ~* '\m(entendo|entendi|compreendo|compreendi|desculpe|desculpa|sinto muito|lamento|imagino)\M' THEN
      v_atendidos := v_atendidos + 1;
    ELSE
      v_empatia := false;
    END IF;
  END LOOP;

  v_score := least(100, greatest(40, 40 + round((60.0 * v_atendidos) / v_total)::integer));

  IF v_score >= 80 THEN
    RETURN QUERY SELECT v_score, 'Excelente! Respostas completas, com empatia e próximo passo claro.'::text;
    RETURN;
  END IF;

  IF NOT v_detalhe THEN v_faltas := v_faltas || 'detalhar mais a resposta'::text; END IF;
  IF NOT v_acao THEN v_faltas := v_faltas || 'declarar o próximo passo'::text; END IF;
  IF NOT v_empatia THEN v_faltas := v_faltas || 'reconhecer a situação do cliente'::text; END IF;

  v_prefixo := CASE WHEN v_score >= 60 THEN 'Bom, mas faltou' ELSE 'Precisa melhorar: faltou' END;
  IF array_length(v_faltas, 1) = 1 THEN
    v_lista := v_faltas[1];
  ELSE
    v_lista := array_to_string(v_faltas[1:array_length(v_faltas, 1) - 1], ', ') || ' e ' || v_faltas[array_length(v_faltas, 1)];
  END IF;
  RETURN QUERY SELECT v_score, (v_prefixo || ' ' || v_lista || '.')::text;
END;
$$;

COMMENT ON FUNCTION public.training_session_score(text[]) IS
  'Nota do modo treinamento a partir das respostas do atendente (detalhe >= 60 chars, próximo passo e empatia), faixa 40..100. Mesmo texto => mesma nota (E029).';

REVOKE ALL ON FUNCTION public.training_session_score(text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.training_session_score(text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.complete_training_session(p_session_id uuid)
RETURNS TABLE (id uuid, score integer, feedback text, status text, completed_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sessao public.training_sessions%ROWTYPE;
  v_respostas text[];
  v_nota integer;
  v_feedback text;
  v_eu uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'training_session_unauthenticated' USING errcode = '28000';
  END IF;

  SELECT * INTO v_sessao
    FROM public.training_sessions t
   WHERE t.id = p_session_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'training_session_not_found' USING errcode = 'P0002';
  END IF;

  SELECT p.id INTO v_eu FROM public.profiles p WHERE p.user_id = auth.uid() LIMIT 1;

  IF v_sessao.profile_id IS DISTINCT FROM v_eu THEN
    RAISE EXCEPTION 'training_session_not_owner' USING ERRCODE = '42501';
  END IF;

  IF coalesce(v_sessao.status, 'in_progress') <> 'in_progress' THEN
    RAISE EXCEPTION 'training_session_already_completed' USING errcode = '23505';
  END IF;

  SELECT coalesce(array_agg(m->>'content' ORDER BY ord), ARRAY[]::text[])
    INTO v_respostas
    FROM jsonb_array_elements(coalesce(v_sessao.messages, '[]'::jsonb)) WITH ORDINALITY AS t(m, ord)
   WHERE m->>'role' = 'agent';

  SELECT s.score, s.feedback INTO v_nota, v_feedback
    FROM public.training_session_score(v_respostas) s;

  PERFORM set_config('zapp.training_session_rpc', p_session_id::text, true);

  UPDATE public.training_sessions t
     SET score = v_nota,
         feedback = v_feedback,
         status = 'completed',
         completed_at = now()
   WHERE t.id = p_session_id;

  RETURN QUERY
  SELECT t.id, t.score, t.feedback, t.status, t.completed_at
    FROM public.training_sessions t
   WHERE t.id = p_session_id;
END;
$$;

COMMENT ON FUNCTION public.complete_training_session(uuid) IS
  'Conclui a sessão de treino do próprio usuário e grava a nota calculada no servidor (E029). Só em sessão de treino ainda in_progress.';

REVOKE ALL ON FUNCTION public.complete_training_session(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_training_session(uuid) TO authenticated, service_role;

-- ── 4. guarda: nota e conclusão não vêm do cliente ──
CREATE OR REPLACE FUNCTION public.guard_training_session_client_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF coalesce(NEW.status, 'in_progress') <> 'in_progress'
       OR NEW.score IS NOT NULL
       OR NEW.completed_at IS NOT NULL THEN
      RAISE EXCEPTION 'training_session_completion_is_server_side' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- A RPC marca a transacao; o UPDATE legitimo dela passa, o do navegador nao.
  IF current_setting('zapp.training_session_rpc', true) = OLD.id::text THEN
    RETURN NEW;
  END IF;

  IF NEW.score IS DISTINCT FROM OLD.score
     OR NEW.feedback IS DISTINCT FROM OLD.feedback
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.completed_at IS DISTINCT FROM OLD.completed_at THEN
    RAISE EXCEPTION 'training_session_completion_is_server_side' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_training_session_client_write ON public.training_sessions;
CREATE TRIGGER trg_guard_training_session_client_write
  BEFORE INSERT OR UPDATE OF score, feedback, status, completed_at ON public.training_sessions
  FOR EACH ROW EXECUTE FUNCTION public.guard_training_session_client_write();

-- ROLLBACK (SQL executavel:
--   DROP TRIGGER IF EXISTS trg_guard_training_session_client_write ON public.training_sessions;
--   DROP FUNCTION IF EXISTS public.guard_training_session_client_write();
--   DROP FUNCTION IF EXISTS public.complete_training_session(uuid);
--   DROP FUNCTION IF EXISTS public.training_session_score(text[]);
--   DROP POLICY IF EXISTS "Users can insert CSAT surveys" ON public.csat_surveys;
--   CREATE POLICY "Users can insert CSAT surveys" ON public.csat_surveys FOR INSERT TO authenticated
--     WITH CHECK (agent_id IS NULL OR agent_id IN (SELECT id FROM profiles WHERE user_id = auth.uid()) OR public.is_admin_or_supervisor(auth.uid()));
--   -- claim_due_csat_surveys: recriar com o corpo de 20261015210626_csat_pipeline.sql.
-- )
