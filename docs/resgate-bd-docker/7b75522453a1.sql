-- Resgatado de volume Docker orfao (esquema 7b75522453a1); NAO e migration.
-- Itens: FUNCTION:talkx_bridge_contact_ids, FUNCTION:talkx_bridge_company_ids
-- Bancos de origem (exemplos): a59e5c56e846/postgres, b0bbaab79135/postgres, ee69d506a0e9/postgres (+0)

CREATE FUNCTION public.talkx_bridge_company_ids(p_ramo text, p_uf text) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT COALESCE(array_agg(co.id ORDER BY co.id), ARRAY[]::uuid[])
  FROM public.companies co
  LEFT JOIN public.company_addresses ad ON ad.company_id = co.id AND ad.is_primary = true
  WHERE (p_ramo IS NULL
         OR co.ramo_atividade = p_ramo
         OR (p_ramo = 'Não informado' AND (co.ramo_atividade IS NULL OR btrim(co.ramo_atividade) = '')))
    AND (p_uf IS NULL OR ad.estado = p_uf)
$$;
CREATE FUNCTION public.talkx_bridge_contact_ids(p_ramo text, p_uf text) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT COALESCE(array_agg(ct.id ORDER BY ct.id), ARRAY[]::uuid[])
  FROM public.companies co
  LEFT JOIN public.company_addresses ad ON ad.company_id = co.id AND ad.is_primary = true
  JOIN public.contacts ct ON ct.company_id = co.id
  WHERE (p_ramo IS NULL
         OR co.ramo_atividade = p_ramo
         OR (p_ramo = 'Não informado' AND (co.ramo_atividade IS NULL OR btrim(co.ramo_atividade) = '')))
    AND (p_uf IS NULL OR ad.estado = p_uf)
$$;
