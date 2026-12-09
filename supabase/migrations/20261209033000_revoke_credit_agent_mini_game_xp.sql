-- revoke_credit_agent_mini_game_xp
-- Rollback (SQL executável):
--   grant execute on function public.credit_agent_mini_game_xp(uuid, text, integer) to authenticated;
--
-- PROBLEMA: a revogação 20261012233536 (ADR-011 D4: agente logado não credita o próprio XP)
-- cobriu 4 RPCs de gamificação e deixou de fora credit_agent_mini_game_xp. No banco oficial ela
-- ainda tem EXECUTE para authenticated (ACL {postgres, authenticated, service_role}), o que é a
-- mesma brecha de D4: até 5 partidas/dia/mini-game com p_xp de 0 a 500 informado pelo cliente.
-- Ninguém no app chama a função (TrainingMiniGames.tsx: "o cliente não credita XP").
--
-- CORREÇÃO: fechar a fronteira invocável pelo cliente, igual às outras 4. service_role mantém
-- EXECUTE. Não muda corpo de função, tabela agent_mini_game_xp_daily, policy nem gatilho.

SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.credit_agent_mini_game_xp(uuid, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_agent_mini_game_xp(uuid, text, integer)
  TO service_role;
