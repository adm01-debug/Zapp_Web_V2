-- record_sla_alert fecha o 'warning' obsoleto ao registrar 'breached'
--
-- CAUSA
-- `sla_alert_events` tem indice unico parcial (contact_id, alert_type, severity)
-- WHERE resolved_at IS NULL: um contato pode ter UM 'warning' e UM 'breached'
-- ativos ao mesmo tempo para o mesmo tipo de alerta. A escada de severidade e
-- monotonica (80% do prazo -> warning; 100% -> breached, nunca volta), entao um
-- 'warning' ativo cujo 'breached' ja nasceu e lixo: o painel mostra duas linhas
-- para o mesmo problema e conta o contato duas vezes.
--
-- `notify_sla_violations` ja fecha o warning quando a faixa sobe (o UPDATE com
-- `severity = 'warning'`, comentado na propria funcao). O OUTRO gravador --
-- `record_sla_alert`, usado por `check_sla_alert_events` (cron
-- `sla-monitor-alerts-2min`, */2) -- nao fecha. Resultado: todo contato que
-- cruza os 80% e depois os 100% dentro da varredura de 24h deixa um warning
-- orfao, e `notify_sla_violations` nunca o alcanca porque so processa violacao
-- com `notified_at IS NULL`.
--
-- MEDIDO EM PRODUCAO (21/12/2026, so leitura)
--   sla_alert_events ativos: 996 (877 'breached' + 119 'warning'), todos de
--     alert_type = 'resolution'
--   contatos com warning E breached ativos ao mesmo tempo: 119 -- ou seja,
--     100% dos warnings vivos estao obsoletos
--   warning mais antigo: 2026-12-12 13:50 (9 dias aberto)
--   warning mais novo:   2026-12-21 14:10 (ainda nascendo)
--
-- EFEITO NA TELA
-- `useSlaAlertEvents` (src/hooks/sla/useSlaAlertEvents.ts:106) le os ativos; com
-- 119 pares o painel de SLA mostra 996 alertas onde ha 877 problemas.
--
-- O QUE MUDA
-- 1. `record_sla_alert` passa a fechar o warning do mesmo contato+tipo quando
--    registra 'breached' -- o mesmo colapso de `notify_sla_violations`, no outro
--    gravador. Isso resolve os contatos que a varredura de 24h ainda visita.
-- 2. Saneamento unico do passivo: fecha os warnings ativos cujo 'breached' ja
--    esta ativo. Sem ele, os 85 warnings fora da janela de 24h ficariam abertos
--    para sempre (`check_sla_alert_events` nao os revisita). Nenhuma linha e
--    apagada: so recebe `resolved_at`; `resolved_by` fica NULL = fechado pelo
--    sistema, como nos demais fechamentos automaticos.
--
-- ESCOPO
-- Nao mexe na escada de severidade, nos prazos, no indice unico, nem em
-- `notify_sla_violations`. Nao fecha warning cujo breached nao exista.
--
-- ROLLBACK
--   -- funcao: reaplicar a versao anterior (sem o bloco `IF p_severity =
--   -- 'breached'`), em supabase/migrations/ pelo historico da funcao.
--   -- dado: UPDATE public.sla_alert_events SET resolved_at = NULL
--   --        WHERE severity = 'warning' AND resolved_by IS NULL
--   --          AND resolved_at = '<timestamp do apply>';

CREATE OR REPLACE FUNCTION public.record_sla_alert(p_contact_id uuid, p_alert_type text, p_severity text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_queue_id uuid;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL AND coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'sessao_nao_autenticada' USING ERRCODE = '42501';
  END IF;

  IF p_alert_type IS NULL OR p_alert_type NOT IN ('first_response', 'resolution') THEN
    RAISE EXCEPTION 'alert_type_invalido' USING ERRCODE = '22023';
  END IF;

  IF p_severity IS NULL OR p_severity NOT IN ('warning', 'breached') THEN
    RAISE EXCEPTION 'severity_invalida' USING ERRCODE = '22023';
  END IF;

  SELECT c.queue_id INTO v_queue_id
    FROM public.contacts c
   WHERE c.id = p_contact_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'contato_inexistente' USING ERRCODE = '23503';
  END IF;

  IF auth.uid() IS NOT NULL
     AND NOT (
       public.is_admin_or_supervisor(auth.uid())
       OR public.is_contact_visible_to_user(p_contact_id, auth.uid())
     ) THEN
    RAISE EXCEPTION 'sem_permissao_para_o_contato' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.sla_alert_events (contact_id, alert_type, severity, queue_id)
  VALUES (p_contact_id, p_alert_type, p_severity, v_queue_id)
  ON CONFLICT (contact_id, alert_type, severity) WHERE resolved_at IS NULL
  DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT e.id INTO v_id
      FROM public.sla_alert_events e
     WHERE e.contact_id = p_contact_id
       AND e.alert_type = p_alert_type
       AND e.severity = p_severity
       AND e.resolved_at IS NULL;
  END IF;

  -- A escada de severidade e monotonica: com o 'breached' registrado, o
  -- 'warning' do mesmo contato+tipo descreve o mesmo problema num nivel que ja
  -- passou. Fechar evita duas linhas ativas no painel. Mesmo colapso que
  -- `notify_sla_violations` faz no outro gravador. resolved_by NULL = sistema.
  IF p_severity = 'breached' THEN
    UPDATE public.sla_alert_events
       SET resolved_at = now()
     WHERE contact_id = p_contact_id
       AND alert_type = p_alert_type
       AND severity = 'warning'
       AND resolved_at IS NULL;
  END IF;

  RETURN v_id;
END;
$function$;

COMMENT ON FUNCTION public.record_sla_alert(uuid, text, text) IS
  'Registra alerta de SLA do contato (idempotente pelo indice unico parcial em contact_id+alert_type+severity WHERE resolved_at IS NULL). Ao registrar breached, fecha o warning ativo do mesmo contato+tipo: a escada de severidade e monotonica e dois alertas ativos para o mesmo problema contam o contato duas vezes no painel.';

-- Saneamento unico: fecha os warnings ativos cujo breached ja esta ativo.
UPDATE public.sla_alert_events w
   SET resolved_at = now()
 WHERE w.resolved_at IS NULL
   AND w.severity = 'warning'
   AND EXISTS (
     SELECT 1
       FROM public.sla_alert_events b
      WHERE b.contact_id = w.contact_id
        AND b.alert_type = w.alert_type
        AND b.severity = 'breached'
        AND b.resolved_at IS NULL
   );
