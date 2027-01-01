-- E440 · painel lista as conversas que esperam resposta e conta cada conversa uma vez
--
-- CAUSA
--  1) Nenhuma tela lista as conversas que esperam a primeira resposta. O contador `pending` do
--     painel de SLA (sla_first_response_metrics) conta LINHAS de conversation_sla: cada resposta
--     do atendente abre um ciclo novo (20261219316000, passo 3), entao a mesma conversa com
--     varias respostas conta varias pendencias.
--  2) `sla_first_response_by_actor` (visao por fila) tambem conta por linha: um contato com N
--     ciclos respondidos e 1 sem resposta aparece N+1 vezes (avaliadas N, pendente 1), o
--     indicador duplica e o total por fila nunca bate com o painel.
--
-- O QUE MUDA
--  * public.sla_conversas_aguardando(p_since, p_queue_id): lista as conversas com um ciclo em
--    aberto de primeira resposta (conversation_sla.first_response_at IS NULL) e a espera de cada
--    uma, em segundos, desde first_message_at do ciclo (o mesmo relogio que o registro usa para
--    classificar o prazo). Uma linha por conversa: o ciclo em aberto mais antigo do contato.
--    SECURITY INVOKER: a RLS de conversation_sla/contacts continua valendo para quem chama.
--  * public.sla_first_response_pendencias(p_since): uma linha por conversa com ciclo sem
--    resposta (mais antigo) e a fila do instante do fato (ultima transferencia de fila ate
--    now(), senao a fila atual do contato).
--  * public.sla_first_response_metrics_v2(p_since): mesmo formato JSON de sla_first_response_metrics
--    (overall e byAgent), contando cada CONVERSA uma vez: a historica (primeira resposta mais
--    recente do contato) conta no grupo dela; a conversa sem resposta so como pendencia, na fila
--    e no agente do instante do fato. A soma dos pendentes por agente fecha com overall.pending.
--    A RPC antiga fica intacta (outras telas ainda a leem) e sera substituida depois que a nova
--    estiver publicada e medida.
--
-- NAO MUDA: prazos, gatilhos, fluxo de encerramento/reabertura (#4749), nada de mensagem ao
-- cliente. Nao ha carga do passado: le a tabela como ela esta.
--
-- Rollback (SQL executavel, na ordem):
--   DROP FUNCTION IF EXISTS public.sla_first_response_metrics_v2(timestamptz);
--   DROP FUNCTION IF EXISTS public.sla_first_response_pendencias(timestamptz);
--   DROP FUNCTION IF EXISTS public.sla_conversas_aguardando(timestamptz, uuid);
CREATE OR REPLACE FUNCTION public.sla_conversas_aguardando(
  p_since timestamptz DEFAULT NULL,
  p_queue_id uuid DEFAULT NULL
)
RETURNS TABLE (
  sla_id uuid,
  contact_id uuid,
  contact_name text,
  queue_id uuid,
  assigned_to uuid,
  waiting_since timestamptz,
  waiting_seconds bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH abertos AS (
    SELECT DISTINCT ON (s.contact_id)
           s.id, s.contact_id, s.first_message_at
      FROM public.conversation_sla s
     WHERE s.first_response_at IS NULL
       AND coalesce(s.first_response_breached, false) IS NOT TRUE
       AND (p_since IS NULL OR s.created_at >= p_since)
     ORDER BY s.contact_id, s.first_message_at ASC, s.created_at ASC, s.id ASC
  )
  SELECT a.id AS sla_id,
         a.contact_id,
         c.name AS contact_name,
         c.queue_id,
         c.assigned_to,
         a.first_message_at AS waiting_since,
         greatest(0, floor(extract(epoch FROM (now() - a.first_message_at))))::bigint AS waiting_seconds
    FROM abertos a
    LEFT JOIN public.contacts c ON c.id = a.contact_id
   WHERE p_queue_id IS NULL OR c.queue_id = p_queue_id
   ORDER BY a.first_message_at ASC, a.id ASC;
$function$;

REVOKE ALL ON FUNCTION public.sla_conversas_aguardando(timestamptz, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sla_conversas_aguardando(timestamptz, uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.sla_conversas_aguardando(timestamptz, uuid) IS
  'Conversas que esperam a primeira resposta agora (uma linha por conversa, ciclo em aberto mais antigo), com a espera em segundos. RLS de conversation_sla/contacts vale para quem chama.';

CREATE OR REPLACE FUNCTION public.sla_first_response_pendencias(p_since timestamptz DEFAULT NULL)
RETURNS TABLE (
  contact_id uuid,
  queue_id uuid,
  waiting_since timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH abertos AS (
    SELECT DISTINCT ON (s.contact_id)
           s.contact_id, s.first_message_at
      FROM public.conversation_sla s
     WHERE s.first_response_at IS NULL
       AND coalesce(s.first_response_breached, false) IS NOT TRUE
       AND (p_since IS NULL OR s.created_at >= p_since)
     ORDER BY s.contact_id, s.first_message_at ASC, s.created_at ASC, s.id ASC
  )
  SELECT a.contact_id,
         coalesce((
           SELECT coalesce(ev.to_queue_id, ev.from_queue_id)
             FROM public.conversation_events ev
            WHERE ev.contact_id = a.contact_id
              AND ev.event_type IN ('queue_transfer', 'transfer')
              AND ev.created_at <= now()
            ORDER BY ev.created_at DESC
            LIMIT 1
         ), c.queue_id) AS queue_id,
         a.first_message_at AS waiting_since
    FROM abertos a
    LEFT JOIN public.contacts c ON c.id = a.contact_id;
$function$;

REVOKE ALL ON FUNCTION public.sla_first_response_pendencias(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sla_first_response_pendencias(timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.sla_first_response_pendencias(timestamptz) IS
  'Uma linha por conversa aguardando a primeira resposta (ciclo em aberto mais antigo) com a fila do instante do fato (ultima transferencia de fila ate agora, senao a fila atual).';

-- E440 Â· painel lista as conversas que esperam resposta e conta cada conversa uma vez
--
-- CAUSA
--  1) Nenhuma tela lista as conversas que esperam a primeira resposta. O contador `pending` do
--     painel de SLA (sla_first_response_metrics) conta LINHAS de conversation_sla: cada resposta
--     do atendente abre um ciclo novo (20261219316000, passo 3), entao a mesma conversa com
--     varias respostas conta varias pendencias.
--  2) `sla_first_response_by_actor` (usada pela visao por fila) faz o mesmo por linha: um contato
--     com N ciclos respondidos e 1 sem resposta aparece N+1 vezes (avaliadas N, pendente 1) e o
--     indicador duplica; o total por fila nunca bate com o painel.
--
-- O QUE MUDA
--  * public.sla_conversas_aguardando(p_since, p_queue_id): lista as conversas com um ciclo em
--    aberto de primeira resposta (conversation_sla.first_response_at IS NULL) e a espera de cada
--    uma, em segundos, desde first_message_at do ciclo (o mesmo relogio que o registro usa para
--    classificar o prazo). Uma linha por conversa: o ciclo em aberto mais antigo do contato.
--    SECURITY INVOKER: a RLS de conversation_sla/contacts continua valendo para quem chama.
--  * public.sla_first_response_pendencias(p_since): uma linha por conversa com ciclo sem
--    resposta (mais antigo) e a fila do instante do fato (ultima transferencia de fila ate
--    now(), senao a fila atual do contato). Substitui a contagem por linha na visao por fila.
--  * public.sla_first_response_by_actor e public.sla_first_response_metrics passam a contar cada
--    CONVERSA uma vez: a historica (primeira resposta mais recente do contato) conta no grupo
--    dela; a conversa sem resposta nunca esta avaliada e aparece so como pendencia. Assinatura,
--    SECURITY INVOKER, search_path, grants e formato de retorno identicos; por agente e por
--    fila, a soma dos pendentes fecha com o overall.pending do painel.
--
-- NAO MUDA: prazos, gatilhos, fluxo de encerramento/reabertura (#4749), nada de mensagem ao
-- cliente. Nao ha carga do passado: le a tabela como ela esta.
--
-- Rollback (SQL executavel, na ordem):
--   DROP FUNCTION IF EXISTS public.sla_conversas_aguardando(timestamptz, uuid);
--   DROP FUNCTION IF EXISTS public.sla_first_response_pendencias(timestamptz);
--   (e reaplicar os corpos de sla_first_response_by_actor e sla_first_response_metrics das
--    migrations 20261209180000 e 20261204091000)

CREATE OR REPLACE FUNCTION public.sla_first_response_metrics_v2(p_since timestamptz DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH base AS MATERIALIZED (
    SELECT s.id, s.contact_id, s.first_response_at,
           coalesce(s.first_response_breached, false) AS breached,
           s.first_response_at IS NOT NULL OR s.first_response_breached IS TRUE AS avaliada,
           c.assigned_to AS current_agent
      FROM public.conversation_sla s
      LEFT JOIN public.contacts c ON c.id = s.contact_id
     WHERE p_since IS NULL OR s.created_at >= p_since
  ),
  historico AS (
    SELECT DISTINCT ON (b.contact_id) b.id, b.contact_id, b.first_response_at, b.breached, b.avaliada, b.current_agent
      FROM base b
     WHERE b.avaliada
     ORDER BY b.contact_id, b.first_response_at DESC NULLS LAST, b.id DESC
  ),
  fato AS (
    SELECT h.id, h.avaliada, h.first_response_at, h.breached,
           COALESCE((
             SELECT ev.to_agent_id FROM public.conversation_events ev
              WHERE ev.contact_id = h.contact_id
                AND ev.event_type IN ('assign', 'transfer', 'overload_reassign', 'absence_reassign', 'agent', 'transfer_to_human')
                AND ev.to_agent_id IS NOT NULL
                AND ev.created_at <= coalesce(h.first_response_at, now())
              ORDER BY ev.created_at DESC LIMIT 1), h.current_agent) AS agent_id
      FROM historico h
  ),
  pendentes AS (
    SELECT p.contact_id, c.assigned_to AS agent_id
      FROM public.sla_first_response_pendencias(p_since) p
      LEFT JOIN public.contacts c ON c.id = p.contact_id
  ),
  contagem AS (
    SELECT agent_id, avaliada, breached FROM fato
    UNION ALL
    SELECT agent_id, false, false FROM pendentes
  )
  SELECT jsonb_build_object(
    'overall', jsonb_build_object(
      'totalConversations', count(*),
      'evaluated', count(*) FILTER (WHERE avaliada),
      'onTime', count(*) FILTER (WHERE avaliada AND NOT breached),
      'breached', count(*) FILTER (WHERE avaliada AND breached),
      'pending', count(*) FILTER (WHERE NOT avaliada)
    ),
    'byAgent', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'agentId', agent_id, 'evaluated', avaliadas, 'onTime', no_prazo,
        'breached', violadas, 'pending', pendentes) ORDER BY agent_id)
      FROM (
        SELECT f.agent_id,
          count(*) FILTER (WHERE f.avaliada) AS avaliadas,
          count(*) FILTER (WHERE f.avaliada AND NOT f.breached) AS no_prazo,
          count(*) FILTER (WHERE f.avaliada AND f.breached) AS violadas,
          count(*) FILTER (WHERE NOT f.avaliada) AS pendentes
        FROM contagem f WHERE f.agent_id IS NOT NULL GROUP BY f.agent_id
      ) por_agente
    ), '[]'::jsonb)
  )
  FROM contagem;
$function$;

REVOKE ALL ON FUNCTION public.sla_first_response_metrics_v2(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sla_first_response_metrics_v2(timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.sla_first_response_metrics_v2(timestamptz) IS
  'E440: totais do SLA de 1a resposta por CONVERSA (uma por contato) - a avaliada vem da primeira resposta mais recente do contato, a pendente da conversa aguardando agora (fila/conversa sem resposta). byAgent com a autoria do instante do fato.';
