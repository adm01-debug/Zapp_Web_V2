-- SL-062 (docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md:3.6):
-- "departments.whatsapp_api_key ? Vault".
--
-- ESTADO ANTERIOR: departments.whatsapp_api_key e departments.whatsapp_instance_id guardavam o
-- segredo do WhatsApp de departamento em TEXTO PURO na tabela. As F10/F62 ja fecharam a LEITURA de tela
-- (get_department_whatsapp_config devolve `has_api_key`, nunca a chave) e a ACL por coluna fechou a
-- escrita direta (20260930530000). Faltava o valor sair da tabela ? e a coluna continuava exposta a
-- quem le as colunas de segredo por caminho privilegiado (backup, pg_dump, snapshot de contexto).
--
-- ENTREGA:
--   1) departments.whatsapp_api_key_vault_id: referencia ao segredo no Vault (UUID de vault.secrets).
--   2) Migracao dos valores NAO VAZIOS: cada chave vira um segredo no Vault
--      (nome `department_whatsapp_api_key_<department_id>`) e a referencia e gravada.
--      Idempotente: segredo ja existente e reaproveitado; linha ja migrada nao duplica.
--   3) set_department_whatsapp_config passa a gravar no Vault (vault.create_secret/update_secret) e
--      nunca em texto puro. Comportamentos preservados byte a byte: guarda canonica
--      (public.is_admin_or_supervisor), vocabulario de modo, 'department_not_found', auditoria
--      'whatsapp_updated' com has_api_key medindo o ESTADO ARMAZENADO, e "p_api_key NULL = manter".
--   4) get_department_whatsapp_credentials e get_department_whatsapp_api_key (service_role-only,
--      consumidores de servidor) passam a ler a referencia e decifrar pelo Vault; assinatura,
--      permissoes e formato de retorno identicos.
--   5) DROP COLUMN whatsapp_api_key: a tabela deixa de ter o segredo em claro. A DDL aborta se sobrar
--      valor sem referencia no Vault (zero perda de dado).
--
-- Vault ausente no ambiente (Postgres descartavel sem a extensao supabase_vault): o passo de semear e
-- pulado, mas o DROP so acontece quando NAO existe valor pendente ? o contrato de teste sobe o Vault
-- falso (schema vault + create_secret/update_secret/decrypted_secrets) para provar o caminho real.
--
-- Rollback (recria e devolve os valores a partir do Vault):
--   ALTER TABLE public.departments ADD COLUMN whatsapp_api_key text;
--   UPDATE public.departments d SET whatsapp_api_key = s.decrypted_secret
--     FROM vault.decrypted_secrets s WHERE s.id = d.whatsapp_api_key_vault_id;
--   ALTER TABLE public.departments DROP COLUMN whatsapp_api_key_vault_id;
--   DELETE FROM vault.secrets WHERE name LIKE 'department_whatsapp_api_key_%';
--   e recriar set/get com as versoes de 20261006213734 / 20260928550000.

ALTER TABLE public.departments ADD COLUMN IF NOT EXISTS whatsapp_api_key_vault_id uuid;

COMMENT ON COLUMN public.departments.whatsapp_api_key_vault_id IS
  'SL-062: id do segredo em vault.secrets com a chave da instancia WhatsApp. O valor nunca fica em coluna de tabela.';

-- 1) Semear o Vault com os valores que ainda estao em texto puro (idempotente).
DO $$
DECLARE
  v_vault_ok  boolean := to_regclass('vault.secrets') IS NOT NULL
                         AND to_regprocedure('vault.create_secret(text,text,text)') IS NOT NULL;
  v_tem_coluna boolean;
  r            record;
  v_id         uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'departments'
      AND column_name = 'whatsapp_api_key'
  ) INTO v_tem_coluna;

  IF NOT v_vault_ok THEN
    RAISE NOTICE 'SL-062: Vault ausente neste ambiente ? migracao dos valores nao executada.';
  ELSIF NOT v_tem_coluna THEN
    RAISE NOTICE 'SL-062: coluna em texto puro ja removida ? nada a migrar.';
  ELSE
    FOR r IN
      SELECT d.id, d.whatsapp_api_key
      FROM public.departments d
      WHERE NULLIF(d.whatsapp_api_key, '') IS NOT NULL
        AND d.whatsapp_api_key_vault_id IS NULL
      ORDER BY d.id
    LOOP
      SELECT s.id INTO v_id
      FROM vault.secrets s
      WHERE s.name = 'department_whatsapp_api_key_' || r.id::text
      LIMIT 1;

      IF v_id IS NULL THEN
        v_id := vault.create_secret(
          r.whatsapp_api_key,
          'department_whatsapp_api_key_' || r.id::text,
          'SL-062: chave da instancia WhatsApp do departamento ' || r.id::text
        );
      END IF;

      UPDATE public.departments
      SET whatsapp_api_key_vault_id = v_id
      WHERE id = r.id;
    END LOOP;
  END IF;
END;
$$;

-- 2) Escrita: grava a chave no Vault e deixa a referencia na tabela.
CREATE OR REPLACE FUNCTION public.set_department_whatsapp_config(
  p_department_id uuid,
  p_whatsapp_mode text,
  p_api_key text DEFAULT NULL::text,
  p_instance_id text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_profile_id   uuid := public.current_profile_id();
  v_vault_ok     boolean := to_regclass('vault.secrets') IS NOT NULL
                            AND to_regprocedure('vault.create_secret(text,text,text)') IS NOT NULL
                            AND to_regprocedure('vault.update_secret(uuid,text)') IS NOT NULL;
  v_secret_name  text := 'department_whatsapp_api_key_' || p_department_id::text;
  v_vault_id     uuid;
  v_has_api_key  boolean;
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authorized');
  END IF;

  IF p_whatsapp_mode NOT IN ('none','evolution','official') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_mode');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.departments WHERE id = p_department_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'department_not_found');
  END IF;

  -- Chave enviada: guarda no Vault (cria na primeira vez, atualiza a partir da segunda).
  IF p_api_key IS NOT NULL AND btrim(p_api_key) <> '' THEN
    IF NOT v_vault_ok THEN
      RETURN jsonb_build_object('ok', false, 'error', 'vault_unavailable');
    END IF;

    SELECT s.id INTO v_vault_id
    FROM vault.secrets s
    WHERE s.name = v_secret_name
    LIMIT 1;

    IF v_vault_id IS NULL THEN
      v_vault_id := vault.create_secret(p_api_key, v_secret_name,
        'SL-062: chave da instancia WhatsApp do departamento ' || p_department_id::text);
    ELSE
      PERFORM vault.update_secret(v_vault_id, p_api_key);
    END IF;
  ELSE
    -- "em branco = manter atual".
    SELECT d.whatsapp_api_key_vault_id INTO v_vault_id
    FROM public.departments d
    WHERE d.id = p_department_id;
  END IF;

  UPDATE public.departments
  SET
    whatsapp_mode          = p_whatsapp_mode,
    whatsapp_api_key_vault_id = COALESCE(v_vault_id, whatsapp_api_key_vault_id),
    whatsapp_instance_id   = COALESCE(p_instance_id, whatsapp_instance_id),
    updated_at             = now()
  WHERE id = p_department_id
  RETURNING whatsapp_api_key_vault_id IS NOT NULL INTO v_has_api_key;

  INSERT INTO public.department_audit_logs(department_id, action, profile_id, details)
  VALUES (
    p_department_id,
    'whatsapp_updated',
    v_profile_id,
    jsonb_build_object('mode', p_whatsapp_mode, 'has_api_key', COALESCE(v_has_api_key, false))
  );

  RETURN jsonb_build_object('ok', true);
END;
$function$;

-- 3) Leitura de TELA: mesma assinatura, mesmo retorno (mode, instance_id, has_api_key), mesma guarda;
--    o indicador passa a ser "existe referencia no Vault" em vez de "a coluna tem texto".
CREATE OR REPLACE FUNCTION public.get_department_whatsapp_config(p_department_id uuid)
RETURNS TABLE (mode text, instance_id text, has_api_key boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT d.whatsapp_mode,
           d.whatsapp_instance_id,
           (d.whatsapp_api_key_vault_id IS NOT NULL)
    FROM public.departments d
    WHERE d.id = p_department_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_config(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_config(uuid) TO authenticated;

-- 4) Leitores de servidor (service_role): mesma assinatura, mesmo retorno, chave decifrada do Vault.
CREATE OR REPLACE FUNCTION public.get_department_whatsapp_credentials(p_department_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row public.departments%ROWTYPE;
  v_key text;
BEGIN
  IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN
    RAISE EXCEPTION 'access_denied';
  END IF;

  SELECT * INTO v_row FROM public.departments WHERE id = p_department_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_row.whatsapp_api_key_vault_id IS NOT NULL
     AND to_regclass('vault.decrypted_secrets') IS NOT NULL THEN
    SELECT s.decrypted_secret INTO v_key
    FROM vault.decrypted_secrets s
    WHERE s.id = v_row.whatsapp_api_key_vault_id;
  END IF;

  RETURN jsonb_build_object(
    'whatsapp_mode', v_row.whatsapp_mode,
    'whatsapp_api_key', v_key,
    'whatsapp_instance_id', v_row.whatsapp_instance_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_department_whatsapp_api_key(p_department_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_key text;
BEGIN
  IF current_setting('request.jwt.claims', true)::jsonb ->> 'role' <> 'service_role' THEN
    RAISE EXCEPTION 'access_denied';
  END IF;

  SELECT s.decrypted_secret INTO v_key
  FROM public.departments d
  JOIN vault.decrypted_secrets s ON s.id = d.whatsapp_api_key_vault_id
  WHERE d.id = p_department_id;

  RETURN v_key;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_api_key(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_api_key(uuid) TO service_role;
REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_credentials(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_credentials(uuid) TO service_role;

-- 5) Fecha a coluna em texto puro ? mas nunca perdendo valor.
DO $$
DECLARE
  v_pendentes int;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'departments'
      AND column_name = 'whatsapp_api_key'
  ) THEN
    SELECT count(*) INTO v_pendentes
    FROM public.departments
    WHERE NULLIF(whatsapp_api_key, '') IS NOT NULL
      AND whatsapp_api_key_vault_id IS NULL;

    IF v_pendentes > 0 THEN
      RAISE NOTICE 'SL-062: % chave(s) sem referencia no Vault ? DROP adiado para nao perder dado.', v_pendentes;
    ELSE
      ALTER TABLE public.departments DROP COLUMN whatsapp_api_key;
    END IF;
  END IF;
END;
$$;
