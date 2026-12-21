-- R9/F12 — "Nada lê profiles.role": get_department_whatsapp_mode (migration
-- 20261005111312, reendurecida em 20261009170000) ainda decide admin/supervisor
-- lendo `profiles.role` direto:
--   SELECT (role IN ('admin','supervisor')) INTO v_is_admin FROM public.profiles ...
-- O irmao que GRAVA o mesmo dado (set_department_whatsapp_config, 20260928540000)
-- ja usa o helper canonico:
--   IF NOT public.is_admin_or_supervisor(auth.uid()) THEN ...
--
-- Confirmado no banco oficial (SELECT): profiles.role e user_roles.role JA
-- DIVERGEM hoje (2 perfis admin so em profiles.role, 2 outros admin so em
-- user_roles) — exatamente o "Admin por user_roles pode ser negado" que o
-- item descreve, e, no sentido inverso, um admin legado desatualizado em
-- profiles.role continuaria lendo o modo de WhatsApp de qualquer departamento.
--
-- Rollback: recriar com o corpo anterior (profiles.role), exatamente como
-- 20261009170000_p1_department_whatsapp_mode.sql registrou:
--   CREATE OR REPLACE FUNCTION public.get_department_whatsapp_mode(p_department_id uuid)
--   RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
--   DECLARE
--     v_profile_id uuid;
--     v_is_admin boolean;
--     v_mode text;
--   BEGIN
--     v_profile_id := public.current_profile_id();
--     IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501'; END IF;
--     SELECT (role IN ('admin','supervisor')) INTO v_is_admin FROM public.profiles WHERE id = v_profile_id;
--     IF v_is_admin IS NOT TRUE THEN RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501'; END IF;
--     SELECT whatsapp_mode INTO v_mode FROM public.departments WHERE id = p_department_id;
--     RETURN v_mode;
--   END;
--   $f$;
--
-- ACL (REVOKE EXECUTE ... FROM PUBLIC, anon; GRANT EXECUTE ... TO authenticated)
-- ja esta correta desde 20261009170000 e nao muda aqui.

CREATE OR REPLACE FUNCTION public.get_department_whatsapp_mode(p_department_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_profile_id uuid;
  v_mode text;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  -- is_admin_or_supervisor() nunca devolve NULL (EXISTS e sempre boolean):
  -- deny-by-default fica implicito no NOT, sem precisar de IS NOT TRUE.
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT whatsapp_mode INTO v_mode FROM public.departments WHERE id = p_department_id;
  RETURN v_mode;
END;
$f$;
