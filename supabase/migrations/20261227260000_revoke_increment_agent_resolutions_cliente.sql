-- revoke_increment_agent_resolutions_cliente
--
-- PROBLEMA: increment_agent_resolutions(uuid) ficou de fora do fechamento das RPCs de
-- gamificacao (20261012233536 / 20261113170600 revogaram so as outras quatro). Segue
-- SECURITY DEFINER com EXECUTE para authenticated: o guard do corpo so confere o dono do
-- perfil, entao o agente soma conversas resolvidas ao proprio contador quantas vezes quiser
-- (admin/supervisor, ao de qualquer um), sem encerrar conversa nenhuma.
--
-- CORRECAO: mesma fronteira das outras quatro, so service_role. Nao muda corpo, gatilho,
-- tabela nem policy. A contagem real vem de handle_conversation_closure_gamification()
-- (trg_gamification_on_closure), que escreve direto em agent_stats e nao chama esta funcao;
-- front, edges, pg_cron e outras funcoes SQL tambem nao a chamam.
--
-- Rollback (SQL executavel):
--   grant execute on function public.increment_agent_resolutions(uuid) to authenticated, service_role;

SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.increment_agent_resolutions(uuid)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.increment_agent_resolutions(uuid)
  TO service_role;
