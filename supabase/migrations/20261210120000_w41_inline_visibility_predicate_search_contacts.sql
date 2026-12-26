-- RECONSTRUCAO RETROATIVA. Este arquivo nao e prova do SQL que rodou em
-- producao: o registro `20261210120000 | w41_inline_visibility_predicate_search_contacts`
-- existe no ledger com `statements` VAZIO (zero elementos) e nunca teve arquivo no Git.
-- O conteudo abaixo foi extraido do estado real do banco oficial
-- `tnnnlkbymytvtqngbbqh` por `pg_get_functiondef` e pelo catalogo (`pg_proc.proacl`)
-- em 20/12/2026, conforme a regra 10 de `docs/agentes/banco.md` ("o ledger ao vivo e
-- a verdade"). O drift foi acusado pelo run do db-live-guard de 15/12.
--
-- Regra de negocio: `search_contacts` e a busca da agenda de contatos (filtro,
-- ordenacao e paginacao em uma chamada). Ela carrega o recorte de visibilidade
-- dentro do proprio WHERE: admin e supervisor veem todos; os demais so veem contato
-- atribuido a agente visivel para eles ou contato de fila em que sao membros ativos.
--
-- Ha uma unica sobrecarga de `search_contacts` no banco (11 argumentos); nenhuma
-- outra assinatura existe em producao.

CREATE OR REPLACE FUNCTION public.search_contacts(search_term text DEFAULT ''::text, contact_type_filter text DEFAULT NULL::text, company_filter text DEFAULT NULL::text, job_title_filter text DEFAULT NULL::text, tag_filter text DEFAULT NULL::text, date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, sort_field text DEFAULT 'name'::text, sort_direction text DEFAULT 'asc'::text, page_size integer DEFAULT 50, page_offset integer DEFAULT 0, include_legacy boolean DEFAULT false)
 RETURNS TABLE(id uuid, name text, nickname text, surname text, job_title text, company text, phone text, email text, avatar_url text, tags text[], notes text, contact_type text, created_at timestamp with time zone, updated_at timestamp with time zone, latitude double precision, longitude double precision, address text, address_number text, neighborhood text, city text, state text, postal_code text, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE
  v_search text;
  v_is_admin boolean;
  v_visible_agent_ids uuid[];
  v_profile_id uuid;
BEGIN
  v_search := NULLIF(TRIM(search_term), '');
  v_is_admin := COALESCE(public.is_admin_or_supervisor(auth.uid()), false);
  SELECT COALESCE(array_agg(v), ARRAY[]::uuid[]) INTO v_visible_agent_ids
    FROM public.get_visible_agent_ids(auth.uid()) v;
  v_profile_id := public.get_profile_id_for_user(auth.uid());

  RETURN QUERY
  SELECT
    c.id, c.name, c.nickname, c.surname, c.job_title, c.company,
    c.phone, c.email, c.avatar_url, c.tags, c.notes, c.contact_type,
    c.created_at, c.updated_at, c.latitude, c.longitude,
    c.address, c.address_number, c.neighborhood, c.city, c.state, c.postal_code,
    COUNT(*) OVER () AS total_count
  FROM public.contacts c
  WHERE
    c.deleted_at IS NULL
    AND (include_legacy OR (c.is_lid_legacy = false AND c.phone ~ '^[0-9]{10,15}$'))
    AND (v_search IS NULL OR (
      c.name      ILIKE '%' || v_search || '%' OR
      c.nickname  ILIKE '%' || v_search || '%' OR
      c.surname   ILIKE '%' || v_search || '%' OR
      c.phone     ILIKE '%' || v_search || '%' OR
      c.email     ILIKE '%' || v_search || '%' OR
      c.company   ILIKE '%' || v_search || '%' OR
      c.job_title ILIKE '%' || v_search || '%'
    ))
    AND (contact_type_filter IS NULL OR c.contact_type = contact_type_filter)
    AND (company_filter       IS NULL OR c.company      = company_filter)
    AND (job_title_filter     IS NULL OR c.job_title    = job_title_filter)
    AND (tag_filter           IS NULL OR tag_filter = ANY(c.tags))
    AND (date_from            IS NULL OR c.created_at  >= date_from)
    AND COALESCE(
          v_is_admin
          OR c.assigned_to = ANY (v_visible_agent_ids)
          OR EXISTS (
               SELECT 1
               FROM public.queue_members qm
               WHERE qm.queue_id = c.queue_id
                 AND qm.profile_id = v_profile_id
                 AND qm.is_active = true
             ),
          false
        )
  ORDER BY
    CASE WHEN sort_field='name'       AND sort_direction='asc'  THEN c.name       END ASC  NULLS LAST,
    CASE WHEN sort_field='name'       AND sort_direction='desc' THEN c.name       END DESC NULLS LAST,
    CASE WHEN sort_field='created_at' AND sort_direction='asc'  THEN c.created_at END ASC  NULLS LAST,
    CASE WHEN sort_field='created_at' AND sort_direction='desc' THEN c.created_at END DESC NULLS LAST,
    CASE WHEN sort_field='updated_at' AND sort_direction='asc'  THEN c.updated_at END ASC  NULLS LAST,
    CASE WHEN sort_field='updated_at' AND sort_direction='desc' THEN c.updated_at END DESC NULLS LAST,
    c.name ASC NULLS LAST,
    c.id   ASC
  LIMIT page_size OFFSET page_offset;
END;
$function$
;

-- Grants medidos no banco oficial em 20/12/2026 (`pg_proc.proacl` =
-- postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres):
-- EXECUTE para `authenticated` e `service_role`, mais o dono (`postgres`);
-- PUBLIC nao tem EXECUTE.
REVOKE ALL ON FUNCTION public.search_contacts(text, text, text, text, text, timestamp with time zone, text, text, integer, integer, boolean) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.search_contacts(text, text, text, text, text, timestamp with time zone, text, text, integer, integer, boolean) TO authenticated, service_role;
