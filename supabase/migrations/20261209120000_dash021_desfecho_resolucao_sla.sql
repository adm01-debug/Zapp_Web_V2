-- ============================================================================
-- DASH-021: o SLA de RESOLUCAO passa a ter desfecho gravado.
--
-- DEFEITO FECHADO: conversation_sla.resolved_at e resolution_breached nunca eram
-- escritos por ninguem. As colunas existiam (20251215173646) e varios consumidores
-- as leem — src/lib/slaTimeline.ts monta o marco de resolucao, useNextBestAction
-- pondera resolution_breached — mas como o valor era sempre NULL/false, o SLA de
-- resolucao simplesmente nao existia no dado. useSLAHistory declarava "so SLA de
-- 1a resposta conta" (teste src/hooks/__tests__/useSLAHistory.test.tsx:130) porque
-- nao havia o que contar.
--
-- O QUE ESTA MIGRATION FAZ
--
--   1. public.record_sla_resolution_outcome(contact_id, resolved_at) — grava o
--      desfecho da conversa mais recente do contato: resolved_at e
--      resolution_breached comparando o instante da resolucao com
--      inicio + prazo aplicavel. "Inicio" e' a 1a resposta (ou a 1a mensagem,
--      quando o atendente nunca respondeu), a mesma base que check_sla_violations
--      usa para a faixa de resolucao. O prazo vem de
--      resolve_applicable_resolution_minutes (precedencia por contato/empresa/
--      cargo/tipo/fila/agente/default). Idempotente: conversa ja com desfecho
--      nao e' reescrita.
--
--   2. Trigger trg_sla_desfecho_resolucao em contacts (AFTER UPDATE OF
--      conversation_status) — e' o ponto unico por onde a conversa e' resolvida
--      (set_conversation_status, resolve_conversation, sync de
--      conversation_closures). Nao depende de qual RPC fechou. Ao REABRIR
--      (status sai de 'resolved') o desfecho e' liberado, para o proximo
--      fechamento gerar um novo resultado.
--
--   3. Backfill dos ultimos 90 dias — sem isso a metrica nasceria zerada e o
--      historico ficaria sem SLA de resolucao para sempre. Usa
--      conversation_status_changed_at como instante do fechamento.
--
-- RLS/ACL: a funcao escreve em nome do sistema e e' chamada pelo trigger; EXECUTE
-- fechado para PUBLIC/anon/authenticated (a trigger nao precisa de grant do
-- chamador: o trigger roda como a funcao SECURITY DEFINER).
--
-- Depende de: 20261005151753 (conversation_sla/messages canonicos) e
-- 20261129120000 (resolve_applicable_resolution_minutes).
-- search_path = pg_catalog, public. Sem BEGIN/COMMIT de topo.

-- ============================================================================
-- 1) Desfecho do SLA de resolucao
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_sla_resolution_outcome(
  p_contact_id uuid,
  p_resolved_at timestamptz DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_agora timestamptz := coalesce(p_resolved_at, now());
  v_sla public.conversation_sla%ROWTYPE;
  v_target integer;
  v_inicio timestamptz;
BEGIN
  IF p_contact_id IS NULL THEN
    RETURN false;
  END IF;

  -- Ciclo mais recente do contato (conversation_sla pode ter mais de uma linha
  -- quando a conversa e' reaberta e volta a ser atendida).
  SELECT *
    INTO v_sla
    FROM public.conversation_sla cs
   WHERE cs.contact_id = p_contact_id
   ORDER BY cs.created_at DESC, cs.id DESC
   LIMIT 1
     FOR UPDATE;

  IF NOT FOUND OR v_sla.resolved_at IS NOT NULL THEN
    RETURN false;
  END IF;

  v_target := public.resolve_applicable_resolution_minutes(p_contact_id);
  v_inicio := coalesce(v_sla.first_response_at, v_sla.first_message_at);

  UPDATE public.conversation_sla
     SET resolved_at = v_agora,
         resolution_breached = CASE
           WHEN v_target IS NULL OR v_inicio IS NULL THEN false
           ELSE v_agora > v_inicio + make_interval(mins => v_target)
         END
   WHERE id = v_sla.id;

  RETURN true;
END;
$$;

COMMENT ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) IS
  'DASH-021: grava o desfecho do SLA de resolucao (resolved_at + resolution_breached) no ciclo mais recente do contato. Idempotente.';

REVOKE ALL ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_sla_resolution_outcome(uuid, timestamptz) TO service_role;

-- ============================================================================
-- 2) Trigger: o desfecho acompanha o status da conversa
-- ============================================================================

CREATE OR REPLACE FUNCTION public.trg_sla_desfecho_resolucao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.conversation_status = 'resolved'
     AND OLD.conversation_status IS DISTINCT FROM 'resolved' THEN
    PERFORM public.record_sla_resolution_outcome(
      NEW.id,
      coalesce(NEW.conversation_status_changed_at, now())
    );
  ELSIF OLD.conversation_status = 'resolved'
        AND NEW.conversation_status IS DISTINCT FROM 'resolved' THEN
    -- Reabertura: o desfecho anterior deixa de ser o resultado vigente. O ciclo
    -- de primeira resposta NAO e' reescrito (o historico do que ja aconteceu
    -- fica); apenas resolved_at/resolution_breached sao liberados.
    UPDATE public.conversation_sla
       SET resolved_at = NULL,
           resolution_breached = NULL
     WHERE contact_id = NEW.id
       AND resolved_at IS NOT NULL;
  END IF;

  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.trg_sla_desfecho_resolucao() IS
  'DASH-021: ao fechar a conversa grava o desfecho do SLA de resolucao; ao reabrir libera o desfecho para o proximo fechamento.';

DROP TRIGGER IF EXISTS trg_sla_desfecho_resolucao ON public.contacts;
CREATE TRIGGER trg_sla_desfecho_resolucao
  AFTER UPDATE OF conversation_status ON public.contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_sla_desfecho_resolucao();

-- ============================================================================
-- 3) Backfill da janela visivel dos dashboards (90 dias)
-- ============================================================================

UPDATE public.conversation_sla cs
   SET resolved_at = coalesce(c.conversation_status_changed_at, cs.updated_at),
       resolution_breached = CASE
         WHEN public.resolve_applicable_resolution_minutes(cs.contact_id) IS NULL THEN false
         ELSE coalesce(c.conversation_status_changed_at, cs.updated_at)
              > coalesce(cs.first_response_at, cs.first_message_at)
                + make_interval(mins => public.resolve_applicable_resolution_minutes(cs.contact_id))
       END
  FROM public.contacts c
 WHERE c.id = cs.contact_id
   AND c.conversation_status = 'resolved'
   AND cs.resolved_at IS NULL
   AND coalesce(c.conversation_status_changed_at, cs.updated_at) >= now() - interval '90 days';
