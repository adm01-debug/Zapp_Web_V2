SET search_path = public, pg_temp

REVOKE EXECUTE ON FUNCTION public.credit_agent_mini_game_xp(uuid, text, integer)
  FROM PUBLIC, anon, authenticated

GRANT EXECUTE ON FUNCTION public.credit_agent_mini_game_xp(uuid, text, integer)
  TO service_role
