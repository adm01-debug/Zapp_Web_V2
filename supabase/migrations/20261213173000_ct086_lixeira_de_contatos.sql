-- 20261213173000_ct086_lixeira_de_contatos
--
-- CT-086 / CT-087 — Lixeira de contatos (retenção de 30 dias): restaurar e expurgar.
--
-- Causa medida (13/12/2026): o módulo Contatos só tinha soft delete — `delete_contact`
-- e `delete_contacts` fazem UPDATE contacts SET deleted_at = now() — e ZERO caminho de
-- volta (`grep restore_contact` = 0 linhas, nenhuma tela de lixeira). Em produção havia
-- 1022 contatos com `deleted_at` sem forma de restaurar fora de SQL manual e nenhum
-- expurgo definitivo depois da retenção: além de trabalho manual, é risco LGPD direto.
--
-- O que entra nesta migration
--   public.contact_trash_purge_after(timestamptz)  -> prazo único de retenção (30 dias)
--   public.contacts_trash(text, integer, integer)  -> lista da lixeira com dias restantes
--   public.restore_contacts(uuid[])                -> volta o contato (deleted_at = NULL)
--   public.purge_contacts(uuid[])                  -> expurgo definitivo (só admin/supervisor,
--                                                     só depois dos 30 dias na lixeira)
--
-- Autorização (mesmo desenho do delete_contact/delete_contacts):
--   * restauração usa o MESMO predicado da exclusão (`can_edit_contact`): quem podia
--     excluir pode restaurar, nem mais nem menos;
--   * expurgo definitivo (irreversível) exige `is_admin_or_supervisor`;
--   * a lista da lixeira só devolve contatos que o chamador pode editar — nunca vaza
--     contato fora do alcance do agente.
--
-- Retenção: os 30 dias moram em UMA função (`contact_trash_purge_after`) e a UI mostra o
-- prazo devolvido pela RPC — a data de expurgo não é recalculada no cliente.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.purge_contacts(uuid[]);
--   DROP FUNCTION IF EXISTS public.restore_contacts(uuid[]);
--   DROP FUNCTION IF EXISTS public.contacts_trash(text, integer, integer);
--   DROP FUNCTION IF EXISTS public.contact_trash_purge_after(timestamptz);

CREATE OR REPLACE FUNCTION public.contact_trash_purge_after(p_deleted_at timestamptz)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_deleted_at + interval '30 days';
$function$;

COMMENT ON FUNCTION public.contact_trash_purge_after(timestamptz) IS
  'CT-086: prazo unico de retencao na lixeira de contatos (30 dias apos o deleted_at). UI e expurgo leem daqui; nao recalcular no cliente.';

CREATE OR REPLACE FUNCTION public.contacts_trash(
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 200,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  name text,
  phone text,
  company text,
  deleted_at timestamptz,
  purge_after timestamptz,
  days_left integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT c.id,
         c.name,
         c.phone,
         c.company,
         c.deleted_at,
         public.contact_trash_purge_after(c.deleted_at) AS purge_after,
         GREATEST(0, ceil(extract(epoch FROM (public.contact_trash_purge_after(c.deleted_at) - now())) / 86400))::integer AS days_left
    FROM public.contacts c
   WHERE c.deleted_at IS NOT NULL
     AND public.can_edit_contact(
           c.assigned_to,
           c.queue_id,
           (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
           (SELECT public.get_profile_id_for_user(auth.uid())),
           (SELECT public.is_admin_or_supervisor(auth.uid()))
         )
     AND (
           v_search IS NULL
           OR c.name ILIKE '%' || v_search || '%'
           OR c.phone ILIKE '%' || v_search || '%'
           OR coalesce(c.company, '') ILIKE '%' || v_search || '%'
         )
   ORDER BY c.deleted_at DESC
   LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 500)
  OFFSET GREATEST(coalesce(p_offset, 0), 0);
END;
$function$;

COMMENT ON FUNCTION public.contacts_trash(text, integer, integer) IS
  'CT-086: lista da lixeira de contatos (soft-deleted) que o chamador pode editar, com prazo de expurgo e dias restantes.';

CREATE OR REPLACE FUNCTION public.restore_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  WITH restaurados AS (
    UPDATE public.contacts c
       SET deleted_at = NULL
     WHERE c.id = ANY(p_ids)
       AND c.deleted_at IS NOT NULL
       AND public.can_edit_contact(
             c.assigned_to,
             c.queue_id,
             (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
             (SELECT public.get_profile_id_for_user(auth.uid())),
             (SELECT public.is_admin_or_supervisor(auth.uid()))
           )
    RETURNING c.id
  )
  SELECT count(*) INTO v_count FROM restaurados;

  IF coalesce(v_count, 0) = 0 THEN
    RAISE EXCEPTION 'Nenhum contato restaurado: sem permissao ou o contato nao esta na lixeira.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN v_count;
END;
$function$;

COMMENT ON FUNCTION public.restore_contacts(uuid[]) IS
  'CT-086: tira contatos da lixeira (deleted_at = NULL) com o mesmo predicado de permissao da exclusao. Retorna quantos foram restaurados.';

CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ids uuid[];
  v_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT coalesce((SELECT public.is_admin_or_supervisor(auth.uid())), false) THEN
    RAISE EXCEPTION 'Expurgo definitivo exige admin ou supervisor.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  SELECT array_agg(c.id) INTO v_ids
    FROM public.contacts c
   WHERE c.id = ANY(p_ids)
     AND c.deleted_at IS NOT NULL
     AND public.contact_trash_purge_after(c.deleted_at) <= now();

  IF v_ids IS NULL THEN
    RAISE EXCEPTION 'Nenhum contato elegivel: o expurgo definitivo so libera depois de 30 dias na lixeira.'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  DELETE FROM public.copilot_sessions        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_feedback        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_help_requests   WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_outcomes        WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_conversation_scores WHERE contact_id = ANY(v_ids);

  BEGIN
    DELETE FROM public.contacts WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_count = ROW_COUNT;
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'Expurgo bloqueado: o contato ainda tem vinculos (conversas/mensagens) que precisam de tratamento antes.'
      USING ERRCODE = 'foreign_key_violation';
  END;

  RETURN v_count;
END;
$function$;

COMMENT ON FUNCTION public.purge_contacts(uuid[]) IS
  'CT-086: expurgo definitivo de contatos da lixeira. Exige admin/supervisor e 30 dias completos de retencao.';

REVOKE ALL ON FUNCTION public.contact_trash_purge_after(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_trash_purge_after(timestamptz) TO authenticated;

REVOKE ALL ON FUNCTION public.contacts_trash(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contacts_trash(text, integer, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.restore_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_contacts(uuid[]) TO authenticated;

REVOKE ALL ON FUNCTION public.purge_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_contacts(uuid[]) TO authenticated;