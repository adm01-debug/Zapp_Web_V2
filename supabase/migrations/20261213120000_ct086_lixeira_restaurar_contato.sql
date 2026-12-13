-- =============================================================================================
-- CT-086 / CT-087 -- Lixeira de contatos: restaurar e listar o que esta na lixeira.
-- Classe: ADITIVA. Nao altera coluna, policy nem funcao existente de `public.contacts`.
-- Reaplicavel (CREATE OR REPLACE + REVOKE/GRANT).
--
-- O que existia: apenas o soft delete (`delete_contact` / `delete_contacts`, desde
-- 20260929370000 e redeclaracoes ate 20261209160000). Nao havia caminho de volta: contatos com
-- `deleted_at` so voltavam por SQL manual (runbook). Medido em 10/12/2026: 1022 contatos na
-- lixeira sem nenhuma forma de restauracao pela UI.
--
-- O que esta entrega faz:
--  1) `restore_contact(p_id)`    -- desfaz o soft delete de UM contato.
--  2) `restore_contacts(p_ids)`  -- o mesmo em lote (barra de acoes da lixeira).
--  3) `list_deleted_contacts()`  -- lista paginada da lixeira, so admin/supervisor.
--
-- Permissao: a MESMA do delete (`can_edit_contact` com os parametros hoisted -- a forma da
-- funcao vigente desde 20260929810000 e usada em 20261209160000). Quem podia excluir pode
-- restaurar; ninguem ganha alcance novo.
--
-- `list_deleted_contacts` e SECURITY DEFINER porque a policy de SELECT de `public.contacts`
-- esconde as linhas com `deleted_at IS NOT NULL` -- sem DEFINER a lixeira viria sempre vazia.
--
-- NAO esta aqui (decisao do dono, registrada em docs/pendencias/lixeira-30-dias-telas-de-
-- lixeira-higiene-de-lega-ct086.md): expurgo definitivo aos 30 dias e quem pode apagar de vez.
-- Nada nesta migration apaga dado: restaurar apenas zera `deleted_at`, preservando contato,
-- mensagens e historico (as linhas derivadas de copilot apagadas pelo delete vigente nao voltam,
-- sao recalculadas pelos jobs).
-- =============================================================================================

-- 1) Restauracao de um contato ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.restore_contact(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_id uuid; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.contacts c
     SET deleted_at = NULL
   WHERE c.id = p_id
     AND c.deleted_at IS NOT NULL
     AND public.can_edit_contact(c.assigned_to, c.queue_id,
              (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
              (SELECT public.get_profile_id_for_user(auth.uid())),
              (SELECT public.is_admin_or_supervisor(auth.uid())))
  RETURNING c.id INTO v_id;

  -- Sem linha: contato inexistente, fora da lixeira ou fora do alcance do chamador. Uma unica
  -- mensagem para os tres casos evita enumeracao de contatos por quem nao pode ver.
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Contato nao encontrado na lixeira ou sem permissao para restaurar.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN v_id;
END;
$function$;

-- 2) Restauracao em lote ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.restore_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_count integer; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.contacts c
     SET deleted_at = NULL
   WHERE c.id = ANY(p_ids)
     AND c.deleted_at IS NOT NULL
     AND public.can_edit_contact(c.assigned_to, c.queue_id,
              (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
              (SELECT public.get_profile_id_for_user(auth.uid())),
              (SELECT public.is_admin_or_supervisor(auth.uid())));

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

-- 3) Listagem da lixeira ---------------------------------------------------------------------
-- Query separada da de contatos ativos: a tela de lixeira precisa de `deleted_at` e de quem
-- excluiu, e nao pode herdar os filtros de visibilidade da listagem normal (que escondem
-- exatamente o que queremos mostrar).
CREATE OR REPLACE FUNCTION public.list_deleted_contacts(
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
 RETURNS TABLE (
   id uuid,
   name text,
   phone text,
   email text,
   contact_type text,
   company text,
   assigned_to uuid,
   queue_id uuid,
   avatar_url text,
   deleted_at timestamptz,
   deleted_by uuid,
   deleted_by_name text
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_offset integer := GREATEST(COALESCE(p_offset, 0), 0);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'Somente admin ou supervisor acessa a lixeira de contatos.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT c.id,
         c.name,
         c.phone,
         c.email,
         c.contact_type,
         c.company,
         c.assigned_to,
         c.queue_id,
         c.avatar_url,
         c.deleted_at,
         a.performed_by,
         p.full_name
    FROM public.contacts c
    LEFT JOIN LATERAL (
      SELECT d.performed_by
        FROM public.contact_deletion_audit d
       WHERE d.contact_id = c.id
         AND d.deleted_at_to IS NOT NULL
       ORDER BY d.performed_at DESC
       LIMIT 1
    ) a ON true
    LEFT JOIN public.profiles p ON p.id = a.performed_by
   WHERE c.deleted_at IS NOT NULL
     AND (
       p_search IS NULL
       OR p_search = ''
       OR c.name ILIKE '%' || p_search || '%'
       OR c.phone ILIKE '%' || p_search || '%'
       OR COALESCE(c.email, '') ILIKE '%' || p_search || '%'
       OR COALESCE(c.company, '') ILIKE '%' || p_search || '%'
     )
   ORDER BY c.deleted_at DESC, c.id
   LIMIT v_limit OFFSET v_offset;
END;
$function$;

-- 4) Superficie de execucao ------------------------------------------------------------------
-- anon nunca chama; authenticated chama (a autorizacao real esta dentro de cada funcao).
REVOKE EXECUTE ON FUNCTION public.restore_contact(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.restore_contacts(uuid[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.list_deleted_contacts(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_contact(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.restore_contacts(uuid[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_deleted_contacts(text, integer, integer) TO authenticated, service_role;

COMMENT ON FUNCTION public.restore_contact(uuid) IS
  'CT-086: desfaz o soft delete de um contato, com a mesma permissao do delete_contact.';
COMMENT ON FUNCTION public.restore_contacts(uuid[]) IS
  'CT-086: desfaz o soft delete em lote; devolve quantas linhas voltaram.';
COMMENT ON FUNCTION public.list_deleted_contacts(text, integer, integer) IS
  'CT-086: lixeira paginada de contatos (admin/supervisor); mostra deleted_at e quem excluiu.';
