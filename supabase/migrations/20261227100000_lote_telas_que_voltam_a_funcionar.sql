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

-- >>> PARTE MODELO_STATUS
-- PR #4614: aprovar, devolver, revisar e arquivar modelo do Talk X
-- (veio de 20261226141100_talkx_template_status_e_arquivo_no_guard.sql)
-- Talk X: aprovar, devolver, enviar para revisao e arquivar template voltam a funcionar.
--
-- Causa: guard_talkx_template_update() so libera UPDATE com snapshot na mesma
-- instrucao ou incremento de use_count. talkx_set_template_status (X090) nao
-- grava snapshot, e a X096 (20261206090000) recriou o gatilho sem o ramo de
-- archived_at da 20261126213000. As RPCs levantavam 42501
-- talkx_template_update_requires_authorized_rpc.
--
-- Correcao: um ramo novo, antes dos de snapshot, libera a mudanca que toca
-- SOMENTE status/approved_by/approved_at/rejection_reason/archived_at e SOMENTE
-- quando quem executa e o dono da tabela, isto e, dentro das RPCs SECURITY
-- DEFINER, que conferem o papel. UPDATE direto do cliente (authenticated/anon)
-- continua barrado; os demais ramos ficam iguais aos da X096. O mesmo ramo
-- cobre o ON DELETE SET NULL de approved_by (a acao referencial roda como o dono
-- da tabela).
--
-- Rollback: reaplicar o CREATE OR REPLACE FUNCTION public.guard_talkx_template_update()
-- da secao 1 de 20261206090000_x096_interactive_no_template.sql.

CREATE OR REPLACE FUNCTION public.guard_talkx_template_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_state_columns constant text[] :=
    ARRAY['status', 'approved_by', 'approved_at', 'rejection_reason', 'archived_at'];
BEGIN
  IF current_user = 'service_role'::name THEN
    RETURN NEW;
  END IF;

  IF current_user = (
       SELECT pg_get_userbyid(relation.relowner)
       FROM pg_catalog.pg_class AS relation
       WHERE relation.oid = TG_RELID
     )
     AND (to_jsonb(NEW) - v_state_columns) = (to_jsonb(OLD) - v_state_columns) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.name IS NOT DISTINCT FROM OLD.name
     AND NEW.description IS NOT DISTINCT FROM OLD.description
     AND NEW.category IS NOT DISTINCT FROM OLD.category
     AND NEW.content IS NOT DISTINCT FROM OLD.content
     AND NEW.media_url IS NOT DISTINCT FROM OLD.media_url
     AND NEW.media_type IS NOT DISTINCT FROM OLD.media_type
     AND NEW.tags IS NOT DISTINCT FROM OLD.tags
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.custom_variables IS NOT DISTINCT FROM OLD.custom_variables
     AND NEW.interactive IS NOT DISTINCT FROM OLD.interactive
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at
     AND NEW.use_count = OLD.use_count + 1 THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND NEW.use_count IS NOT DISTINCT FROM OLD.use_count
     AND EXISTS (
    SELECT 1
    FROM public.talkx_template_versions AS history
    WHERE history.template_id = OLD.id
      AND history.created_at = statement_timestamp()
      AND history.saved_by = public.get_profile_id_for_user(auth.uid())
      AND history.name IS NOT DISTINCT FROM OLD.name
      AND history.description IS NOT DISTINCT FROM OLD.description
      AND history.category IS NOT DISTINCT FROM OLD.category
      AND history.content IS NOT DISTINCT FROM OLD.content
      AND history.media_url IS NOT DISTINCT FROM OLD.media_url
      AND history.media_type IS NOT DISTINCT FROM OLD.media_type
      AND history.tags IS NOT DISTINCT FROM OLD.tags
      AND history.status IS NOT DISTINCT FROM OLD.status
      AND history.custom_variables IS NOT DISTINCT FROM OLD.custom_variables
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'talkx_template_update_requires_authorized_rpc'
    USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_talkx_template_update()
  FROM PUBLIC, anon, authenticated;

-- <<< PARTE MODELO_STATUS
