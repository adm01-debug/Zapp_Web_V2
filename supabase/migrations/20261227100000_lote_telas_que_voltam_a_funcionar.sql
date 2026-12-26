-- LOTE DE BANCO 1: telas e rotinas que hoje falham ou nao aparecem.
--
-- Um arquivo so, dividido em partes marcadas (">>> PARTE X" / "<<< PARTE X"): cada parte e a
-- migration de uma PR, com o motivo e a volta dela. Junto porque o caminho oficial de aplicacao
-- (.github/workflows/db-migrate.yml) aceita uma versao pendente por vez.
-- Teste de cada parte: scripts/db-audit/parte-da-migration.sh extrai o trecho.
--
-- Nao apaga linha de nenhuma tabela. Reaplicavel (ensaiado duas vezes sobre a estrutura real).
-- Rollback: cada parte traz o seu; a volta completa e ensaiada fica com o coordenador
-- (estado anterior das funcoes, politicas e gatilhos tocados).
SET LOCAL lock_timeout = '5s';

-- >>> PARTE IDENTIDADES
-- PR #4613: aba Identidades da administracao volta a abrir
-- (veio de 20261226141200_get_identity_matrix_email_text.sql)
-- PLPG-04: a aba Identidades da administracao sempre falhava com 42804
-- "Returned type character varying(255) does not match expected type text in column 2":
-- auth.users.email e varchar(255) e a coluna de retorno e declarada text.
-- Unica mudanca no corpo: u.email::text. Assinatura, guarda de papel, SECURITY DEFINER,
-- search_path, dono e ACL permanecem (CREATE OR REPLACE preserva dono e grants).
CREATE OR REPLACE FUNCTION public.get_identity_matrix()
 RETURNS TABLE(auth_user_id uuid, email text, last_sign_in_at timestamp with time zone, is_banned boolean, profile_id uuid, display_name text, is_active boolean, profile_role_cached text, access_level text, user_roles_list text, effective_permissions text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: admin or supervisor role required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    u.id                                                                AS auth_user_id,
    u.email::text,
    u.last_sign_in_at,
    (u.banned_until IS NOT NULL)                                        AS is_banned,
    p.id                                                                AS profile_id,
    p.name                                                              AS display_name,
    p.is_active,
    p.role                                                              AS profile_role_cached,
    p.access_level,
    (
      SELECT string_agg(r.role::text, ',' ORDER BY r.role::text)
      FROM public.user_roles r WHERE r.user_id = u.id
    )                                                                   AS user_roles_list,
    (
      SELECT string_agg(pm.name, ',' ORDER BY pm.name)
      FROM public.user_roles r
      JOIN public.role_permissions rp ON rp.role = r.role
      JOIN public.permissions pm      ON pm.id = rp.permission_id
      WHERE r.user_id = u.id
    )                                                                   AS effective_permissions,
    u.created_at
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  ORDER BY u.created_at;
END;
$function$;

-- <<< PARTE IDENTIDADES
