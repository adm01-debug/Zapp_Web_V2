-- A7A/A7B — índice keyset com desempate por id e trecho na busca do Team Chat.
--
-- 1) O cursor de `get_team_messages_page` desempata por `id` quando dois
--    `created_at` coincidem (`m.created_at = v_before_at AND m.id < v_before_id`),
--    mas o índice só cobria `(conversation_id, created_at DESC)`. Sem a terceira
--    coluna o desempate volta a varrer a página inteira.
-- 2) `search_team_messages` devolvia o conteúdo inteiro; a tela precisa do
--    recorte em volta do termo para o atendente achar o que casou.

CREATE INDEX IF NOT EXISTS idx_team_messages_conv_created_id
  ON public.team_messages (conversation_id, created_at DESC, id DESC);

-- O índice antigo é prefixo do novo: manter os dois seria custo de escrita sem
-- ganho de leitura.
DROP INDEX IF EXISTS public.idx_team_messages_conv_created;

-- A coluna `snippet` muda a assinatura de retorno, e isso exige recriar a função.
DROP FUNCTION IF EXISTS public.search_team_messages(uuid, text, integer);

CREATE FUNCTION public.search_team_messages(
  p_conversation_id uuid,
  p_query text,
  p_limit integer DEFAULT 20
)
 RETURNS TABLE(
   id uuid,
   sender_id uuid,
   content text,
   created_at timestamp with time zone,
   sender_name text,
   snippet text
 )
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.team_conversation_members
     WHERE conversation_id = p_conversation_id AND profile_id = v_profile_id
  ) THEN RAISE EXCEPTION 'not_member'; END IF;

  RETURN QUERY
  SELECT
    m.id, m.sender_id, m.content, m.created_at, p.name,
    CASE
      -- Mensagem curta: o recorte é a própria mensagem, sem reticências.
      WHEN length(m.content) <= 160 THEN m.content
      ELSE
        CASE WHEN greatest(c.pos - 60, 1) > 1 THEN '…' ELSE '' END ||
        substr(m.content, greatest(c.pos - 60, 1), 160) ||
        CASE WHEN c.pos + 100 < length(m.content) THEN '…' ELSE '' END
    END
  FROM public.team_messages m
  LEFT JOIN public.profiles p ON p.id = m.sender_id
  CROSS JOIN LATERAL (
    SELECT position(lower(coalesce(p_query, '')) in lower(m.content)) AS pos
  ) c
   WHERE m.conversation_id = p_conversation_id
     AND m.content ILIKE '%' || p_query || '%'
   ORDER BY m.created_at DESC, m.id DESC
   LIMIT LEAST(p_limit, 100);
END;
$function$;

REVOKE ALL ON FUNCTION public.search_team_messages(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_team_messages(uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_team_messages(uuid, text, integer) TO service_role;
