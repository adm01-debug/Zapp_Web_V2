-- Rebalanceamento de fila: sair cedo quando nao ha substituto possivel.
--
-- CAUSA
-- `run_queue_rebalance()` chama `reassign_absent_agents()` e
-- `reassign_overloaded_agents()`. As duas tem o mesmo desenho: um laco externo de
-- agentes, um laco interno por CONTATO desse agente e, dentro dele, uma busca de
-- substituto com `COUNT(*)` correlacionado sobre `contacts` por candidato. Nada
-- disso para cedo quando substituto nenhum e possivel.
--
-- ESTADO REAL EM PRODUCAO (`tnnnlkbymytvtqngbbqh`, so leitura, 21/12/2026)
--
--   `max_chats` = 5 para TODOS os 11 perfis ativos, e mesmo assim:
--     2.020 / 2.020 / 1.201 / 18 conversas nos quatro primeiros agentes
--   excesso somado = 5.239 contatos, que e o tamanho do laco interno a cada tick
--
--   a unica fila (`4daa900c-...`) tem 4 membros, com 5, 5, 2.020 e 2.020 chats;
--   como `max_chats` = 5, `5 < 5` e FALSO e NENHUM dos quatro tem folga
--   -> o `SELECT ... INTO v_new_agent` devolve NULL para todo contato
--
--   os agentes com folga (0, 0, 0 e 2 chats) NAO sao membros de fila
--   `user_sessions`: 0 sessoes ativas, ultima atividade em 03/12 (18 dias)
--   -> para `reassign_absent_agents` todo agente conta como ausente, para sempre
--
-- O PRECO DISSO
--   pg_stat_statements: `run_queue_rebalance_tick()` com 4.061 chamadas,
--   3.535,8 ms de media, 14.359 s acumulados -- perto de 4 horas de CPU de banco.
--
--   `conversation_events` desde 01/09/2026: ZERO eventos `absence_reassign` e
--   apenas 5 `overload_reassign`, todos em 04/12. Quatro horas de CPU para cinco
--   reatribuicoes em quatro meses: o trabalho e desperdicio integral, como o
--   reaper de lease do `ai_jobs`.
--
-- A CORRECAO
-- Uma guarda em cada funcao, antes do laco. A condicao de cada guarda e um
-- SUPERCONJUNTO da que o laco interno exige (ela ignora a fila do contato e a
-- exclusao do proprio agente): se o superconjunto e vazio, o conjunto exato
-- tambem e, logo nenhuma reatribuicao era possivel e `RETURN 0` e exatamente o
-- que o laco faria depois de 5.239 buscas. Nenhuma regra muda.
--
-- VERIFICADO em Postgres 16.15 descartavel, com o cenario exato de producao
-- (11 perfis com max_chats = 5, a mesma fila com os mesmos 4 membros, a mesma
-- distribuicao 2.020/2.020/1.201/18/5/5/5/2, 5.792 contatos com 5.276
-- atribuidos, nenhuma sessao ativa):
--
-- Medido com ESTE arquivo aplicado, contra as funcoes de producao preservadas
-- lado a lado com sufixo `_orig`, na mesma sessao e no mesmo banco:
--
--   estado de hoje (sem folga na fila, sem sessao ativa) -- as duas devolvem 0:
--     reassign_overloaded_agents  1.105,6 ms -> 1,1 ms   (996x)
--     reassign_absent_agents         67,1 ms -> 0,8 ms   ( 87x)
--
--   caminho feliz (tres agentes com folga postos na fila, com sessao ativa),
--   cada versao numa transacao propria com ROLLBACK, conferido depois que o
--   estado voltou ao de producao:
--     _orig          -> over=13, absent=5.261, 5.274 eventos, 3 destinos
--     este arquivo   -> over=13, absent=5.261, 5.274 eventos, os MESMOS 3
--   ou seja, a guarda nao mata o rebalanceamento: quando ha substituto, as duas
--   versoes reatribuem o mesmo, para os mesmos agentes.
--
-- O QUE ESTA MIGRATION NAO FAZ
-- Nao mexe em `max_chats`, nao poe ninguem na fila e nao toca `user_sessions`.
-- Que o teto de 5 conviva com 2.020 conversas, e que os agentes com folga
-- estejam fora da fila, e decisao do dono -- aqui so para de pagar 3,5 s por
-- tick para descobrir o que da para saber numa consulta.
--
-- ROLLBACK
-- Reaplicar os corpos anteriores com CREATE OR REPLACE: a unica diferenca e o
-- bloco `IF NOT EXISTS (...) THEN RETURN 0; END IF;` de cada funcao. Assinatura,
-- retorno, SECURITY DEFINER e search_path ficam iguais.

create or replace function public.reassign_overloaded_agents() returns integer
 language plpgsql security definer set search_path to 'public','pg_temp' as $function$
DECLARE v_overloaded RECORD; v_new_agent UUID; v_reassigned INTEGER := 0; v_contact RECORD;
BEGIN
  IF (current_setting('request.jwt.claims', true)::jsonb->>'role') = 'authenticated'
     AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'reassign_overloaded_agents: requer perfil admin ou supervisor';
  END IF;
  -- GUARDA: sem nenhum membro de fila com folga, o SELECT do laco interno devolve
  -- NULL para TODO contato e nada e reatribuido. A condicao aqui e um superconjunto
  -- da do laco (ignora a fila e a exclusao do proprio agente): vazia aqui implica
  -- vazia la.
  IF NOT EXISTS (
    SELECT 1 FROM queue_members qm JOIN profiles p ON p.id = qm.profile_id
    WHERE qm.is_active = true AND p.is_active = true
      AND (p.max_chats IS NULL OR (SELECT COUNT(*) FROM contacts cc WHERE cc.assigned_to = p.id) < p.max_chats)
  ) THEN
    RETURN 0;
  END IF;
  FOR v_overloaded IN
    SELECT p.id AS agent_id, p.max_chats, COUNT(c.id) AS current_chats
    FROM profiles p JOIN contacts c ON c.assigned_to = p.id
    WHERE p.is_active = true AND p.max_chats IS NOT NULL AND p.max_chats > 0
    GROUP BY p.id, p.max_chats HAVING COUNT(c.id) > p.max_chats
  LOOP
    FOR v_contact IN
      SELECT c.id, c.queue_id FROM contacts c WHERE c.assigned_to = v_overloaded.agent_id
      ORDER BY c.updated_at ASC LIMIT (v_overloaded.current_chats - v_overloaded.max_chats)
    LOOP
      SELECT qm.profile_id INTO v_new_agent
      FROM queue_members qm JOIN profiles p ON p.id = qm.profile_id
      WHERE (v_contact.queue_id IS NULL OR qm.queue_id = v_contact.queue_id)
        AND qm.is_active = true AND p.is_active = true AND p.id != v_overloaded.agent_id
        AND (p.max_chats IS NULL OR (SELECT COUNT(*) FROM contacts cc WHERE cc.assigned_to = p.id) < p.max_chats)
      ORDER BY (SELECT COUNT(*) FROM contacts cc WHERE cc.assigned_to = qm.profile_id) ASC LIMIT 1;
      IF v_new_agent IS NOT NULL THEN
        UPDATE contacts SET assigned_to = v_new_agent WHERE id = v_contact.id;
        INSERT INTO conversation_events (contact_id, event_type, from_agent_id, to_agent_id, metadata)
        VALUES (v_contact.id, 'overload_reassign', v_overloaded.agent_id, v_new_agent,
                jsonb_build_object('reason','max_chats_exceeded','max_chats',v_overloaded.max_chats));
        v_reassigned := v_reassigned + 1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN v_reassigned;
END; $function$;

create or replace function public.reassign_absent_agents(inactive_minutes integer DEFAULT 30) returns integer
 language plpgsql security definer set search_path to 'public','pg_temp' as $function$
DECLARE v_absent RECORD; v_new_agent UUID; v_reassigned INTEGER := 0; v_contact RECORD;
BEGIN
  IF (current_setting('request.jwt.claims', true)::jsonb->>'role') = 'authenticated'
     AND NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'reassign_absent_agents: requer perfil admin ou supervisor';
  END IF;
  -- GUARDA: mesma ideia -- sem nenhum membro de fila com sessao recente nao ha
  -- substituto possivel para contato nenhum.
  IF NOT EXISTS (
    SELECT 1 FROM queue_members qm JOIN profiles p ON p.id = qm.profile_id
    WHERE qm.is_active = true AND p.is_active = true
      AND EXISTS (SELECT 1 FROM user_sessions us WHERE us.user_id = p.user_id AND us.is_active = true
                  AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
  ) THEN
    RETURN 0;
  END IF;
  FOR v_absent IN
    SELECT p.id AS agent_id FROM profiles p
    WHERE p.is_active = true AND EXISTS (SELECT 1 FROM contacts c WHERE c.assigned_to = p.id)
      AND NOT EXISTS (SELECT 1 FROM user_sessions us WHERE us.user_id = p.user_id AND us.is_active = true
        AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
  LOOP
    FOR v_contact IN SELECT c.id, c.queue_id FROM contacts c WHERE c.assigned_to = v_absent.agent_id
    LOOP
      SELECT qm.profile_id INTO v_new_agent FROM queue_members qm JOIN profiles p ON p.id = qm.profile_id
      WHERE (v_contact.queue_id IS NULL OR qm.queue_id = v_contact.queue_id)
        AND qm.is_active = true AND p.is_active = true AND p.id != v_absent.agent_id
        AND EXISTS (SELECT 1 FROM user_sessions us WHERE us.user_id = p.user_id AND us.is_active = true
          AND us.last_activity_at > now() - (inactive_minutes || ' minutes')::interval)
      ORDER BY (SELECT COUNT(*) FROM contacts cc WHERE cc.assigned_to = qm.profile_id) ASC LIMIT 1;
      IF v_new_agent IS NOT NULL THEN
        UPDATE contacts SET assigned_to = v_new_agent WHERE id = v_contact.id;
        INSERT INTO conversation_events (contact_id, event_type, from_agent_id, to_agent_id, metadata)
        VALUES (v_contact.id, 'absence_reassign', v_absent.agent_id, v_new_agent,
                jsonb_build_object('reason','agent_inactive','inactive_minutes',inactive_minutes));
        v_reassigned := v_reassigned + 1;
      END IF;
    END LOOP;
  END LOOP;
  RETURN v_reassigned;
END; $function$;
