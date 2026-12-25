-- SLA · um ciclo por conversa: o ON CONFLICT de register_first_response_internal nunca casava
--
-- CAUSA
-- `register_first_response_internal` termina com:
--     ON CONFLICT (contact_id) WHERE first_response_at IS NULL
--     DO UPDATE SET first_response_at = EXCLUDED.first_response_at, ...
-- O árbitro é o índice parcial `ux_conversation_sla_open_per_contact`, que indexa
-- APENAS linhas com `first_response_at IS NULL`. O INSERT sempre grava
-- `first_response_at = p_responded_at` (não nulo), então a linha nova nunca entra
-- nesse índice e nunca conflita: o DO UPDATE é código morto e cada chamada
-- INSERE um ciclo novo.
-- O gatilho `trg_messages_sla_first_response` dispara a cada mensagem de agente
-- que vira 'sent'. Resultado: um ciclo de SLA por RESPOSTA, não por conversa.
--
-- MEDIDO EM PRODUÇÃO (tnnnlkbymytvtqngbbqh, 21/12/2026)
--   conversation_sla ................ 4.445 linhas, 4.415 abertas, 873 contatos
--   linhas com first_response_at NULL ... 0  → o índice árbitro está VAZIO
--   funções que inserem na tabela ....... 1  (só esta)
--   ciclos excedentes ............... 3.393  (4.266 abertos a mais que contatos)
--   pior caso ......................... 173 ciclos num único contato
--   linhas já fechadas em toda a história  30
--
-- EFEITO EM CASCATA DO VAZAMENTO (medido, não estimado)
--   · `check_sla_violations()` percorre 3.909 ciclos para 873 contatos
--     (6.376 chamadas, mínimo 721,2 ms, média 1.333,2 ms, 8.500 s acumulados).
--   · `sla_alert_events` tem 984 alertas ativos para os mesmos 873 contatos,
--     817 deles com mais de 7 dias. O UPDATE de fechamento em
--     `check_sla_alert_events()` só fecha alerta de contato SEM ciclo aberto —
--     e como os ciclos nunca fecham, esses 817 não têm como fechar nunca.
--   · O War Room e `crisis_room_snapshot` contam "SLA aberto" ~5x inflado.
--
-- O QUE MUDA
-- A primeira resposta passa a pertencer ao ciclo que já está correndo:
--   1. Se o contato tem ciclo aberto AINDA SEM resposta → grava nele.
--   2. Se o contato tem ciclo aberto JÁ respondido → não faz nada.
--      "Primeira resposta" se grava uma vez por ciclo; a segunda resposta da
--      mesma conversa não abre ciclo nem sobrescreve a primeira.
--   3. Só quando o contato NÃO tem ciclo aberto é que um novo é criado.
-- O `ON CONFLICT` morto sai: o `pg_advisory_xact_lock` no topo da função já
-- serializa por contato, então a checagem `NOT EXISTS` basta.
--
-- O QUE NÃO MUDA
--   · Assinatura, retorno (void) e os três chamadores
--     (`mark_first_response`, `messages_sla_first_response_trigger`, `sla_mon_run`).
--   · O cálculo de `v_first_message_at` e o alvo de minutos
--     (`resolve_applicable_first_response_minutes`), intocados.
--   · O índice `ux_conversation_sla_open_per_contact`, mantido.
--   · As 4.266 linhas excedentes que já existem: esta migration PARA o vazamento,
--     não limpa o passivo. Fechar os ciclos excedentes é escrita de dado em
--     produção — decisão do dono, registrada em
--     docs/pendencias/consumo-de-banco-vereditos.md.
--
-- VERIFICADO em Postgres 16.15 descartável, cada versão numa transação com
-- ROLLBACK, comparando contagem de ciclos, qual linha recebeu a resposta e o
-- valor de first_response_breached. Resultados no corpo da PR.

CREATE OR REPLACE FUNCTION public.register_first_response_internal(p_contact_id uuid, p_responded_at timestamp with time zone, p_before_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_first_message_at timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_contact_id::text, 42));

  SELECT min(m.created_at)
  INTO v_first_message_at
  FROM public.messages m
  WHERE m.contact_id = p_contact_id
    AND m.sender = 'contact'
    AND m.created_at <= p_responded_at
    AND m.created_at > coalesce(
      (SELECT max(r.created_at)
       FROM public.messages r
       WHERE r.contact_id = p_contact_id
         AND r.sender = 'agent'
         AND r.status IN ('sent','delivered','read')
         AND r.created_at < coalesce(p_before_created_at, p_responded_at)),
      timestamptz '-infinity'
    );

  IF v_first_message_at IS NULL THEN
    RETURN;
  END IF;

  -- (1) Ciclo em aberto ainda sem resposta: a primeira resposta e dele.
  --     O relogio corre desde o first_message_at DO CICLO, nao desde o
  --     v_first_message_at recem-calculado.
  UPDATE public.conversation_sla cs
     SET first_response_at = p_responded_at,
         first_response_breached = p_responded_at > cs.first_message_at
           + make_interval(mins => public.resolve_applicable_first_response_minutes(p_contact_id)),
         updated_at = now()
   WHERE cs.id = (
     SELECT c2.id
       FROM public.conversation_sla c2
      WHERE c2.contact_id = p_contact_id
        AND c2.resolved_at IS NULL
      ORDER BY c2.created_at DESC, c2.id DESC
      LIMIT 1
   )
     AND cs.first_response_at IS NULL;

  IF NOT FOUND THEN
    -- (2) Ciclo em aberto ja respondido -> nada a fazer.
    -- (3) Nenhum ciclo em aberto -> abre um.
    IF NOT EXISTS (
      SELECT 1
        FROM public.conversation_sla c3
       WHERE c3.contact_id = p_contact_id
         AND c3.resolved_at IS NULL
    ) THEN
      INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at, first_response_breached)
      VALUES (
        p_contact_id,
        v_first_message_at,
        p_responded_at,
        p_responded_at > v_first_message_at
          + make_interval(mins => public.resolve_applicable_first_response_minutes(p_contact_id))
      );
    END IF;
  END IF;
END;
$function$;

COMMENT ON FUNCTION public.register_first_response_internal(uuid, timestamptz, timestamptz) IS
  'Grava a primeira resposta no ciclo de SLA em aberto do contato; so cria ciclo novo quando nao ha nenhum aberto. Antes de 20261219316000 o ON CONFLICT nunca casava e cada resposta inseria um ciclo.';

-- O guard sla-granular-contract exige que a migration que redefine o registro
-- reafirme os REVOKE: CREATE OR REPLACE nao mexe em grant, mas um CREATE puro
-- futuro reabriria a funcao. Reafirmar aqui torna o arquivo auto-suficiente.
REVOKE ALL ON FUNCTION public.register_first_response_internal(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.resolve_applicable_first_response_minutes(uuid) FROM PUBLIC, anon, authenticated;
