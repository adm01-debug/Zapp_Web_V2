-- L-39 — codigos de backup do 2FA
--
-- O componente `MFABackupCodes` existia desde o inicio do projeto e gerava os
-- codigos no navegador, mas NENHUMA tela o importava e nada do banco os
-- conhecia: quem perdia o celular ficava trancado fora da conta (o TOTP era a
-- unica credencial). Aqui nasce a persistencia, e as RPCs sao o unico caminho
-- de leitura/escrita — nenhum cliente seleciona a tabela.
--
-- Decisao de seguranca: o codigo e guardado com bcrypt (`crypt`/`gen_salt('bf')`),
-- nunca em claro. Um codigo de 8 caracteres base36 tem 2.8e12 combinacoes: com
-- SHA-256 puro um vazamento de banco seria quebrado em minutos numa GPU, com
-- bcrypt cada tentativa custa caro. A comparacao para no primeiro acerto porque
-- cada `crypt` sobre um hash custa dezenas de milissegundos.

CREATE TABLE IF NOT EXISTS public.mfa_backup_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  -- Codigo trocado ao gerar um lote novo. Nao apagamos a linha: o historico do
  -- que foi emitido (e do que foi usado) continua auditavel.
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_mfa_backup_codes_pendentes
  ON public.mfa_backup_codes (user_id)
  WHERE used_at IS NULL AND revoked_at IS NULL;

ALTER TABLE public.mfa_backup_codes ENABLE ROW LEVEL SECURITY;

-- Sem policy: a tabela so e tocada pelas funcoes SECURITY DEFINER abaixo.
REVOKE ALL ON public.mfa_backup_codes FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.mfa_gerar_codigos_backup(p_codigos text[])
RETURNS TABLE (gerados integer, restantes integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_qtd integer := coalesce(array_length(p_codigos, 1), 0);
  v_invalido boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF v_qtd < 5 OR v_qtd > 20 THEN
    RAISE EXCEPTION 'quantidade_invalida' USING ERRCODE = '22023';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM unnest(p_codigos) AS c
     WHERE c IS NULL OR length(btrim(c)) < 8
  ) INTO v_invalido;
  IF v_invalido THEN
    RAISE EXCEPTION 'codigo_invalido' USING ERRCODE = '22023';
  END IF;

  -- Lote anterior deixa de valer no mesmo instante em que o novo nasce.
  UPDATE public.mfa_backup_codes
     SET revoked_at = now()
   WHERE user_id = v_user AND used_at IS NULL AND revoked_at IS NULL;

  INSERT INTO public.mfa_backup_codes (user_id, code_hash)
  SELECT v_user, extensions.crypt(btrim(upper(c)), extensions.gen_salt('bf'))
    FROM unnest(p_codigos) AS c;

  RETURN QUERY SELECT v_qtd, v_qtd;
END;
$$;

CREATE OR REPLACE FUNCTION public.mfa_consumir_codigo_backup(p_codigo text)
RETURNS TABLE (ok boolean, restantes integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_achou uuid;
  v_codigo text := btrim(upper(coalesce(p_codigo, '')));
  r record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF length(v_codigo) < 8 THEN
    RETURN QUERY SELECT false, (
      SELECT count(*)::integer FROM public.mfa_backup_codes c
       WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL
    );
    RETURN;
  END IF;

  FOR r IN
    SELECT c.id, c.code_hash FROM public.mfa_backup_codes c
     WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL
  LOOP
    IF extensions.crypt(v_codigo, r.code_hash) = r.code_hash THEN
      v_achou := r.id;
      EXIT;
    END IF;
  END LOOP;

  IF v_achou IS NOT NULL THEN
    UPDATE public.mfa_backup_codes c
       SET used_at = now()
     WHERE c.id = v_achou AND c.used_at IS NULL;
  END IF;

  RETURN QUERY SELECT v_achou IS NOT NULL, (
    SELECT count(*)::integer FROM public.mfa_backup_codes c
     WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mfa_backup_restantes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_total integer;
BEGIN
  -- Sem sessao nao existe "saldo do chamador": devolver 0 seria mentir.
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  SELECT count(*)::integer INTO v_total
    FROM public.mfa_backup_codes c
   WHERE c.user_id = v_user AND c.used_at IS NULL AND c.revoked_at IS NULL;
  RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.mfa_gerar_codigos_backup(text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mfa_consumir_codigo_backup(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mfa_backup_restantes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mfa_gerar_codigos_backup(text[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mfa_consumir_codigo_backup(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mfa_backup_restantes() TO authenticated, service_role;

COMMENT ON TABLE public.mfa_backup_codes IS
  'L-39: codigos de backup do 2FA (bcrypt). Acesso somente pelas RPCs mfa_gerar_codigos_backup / mfa_consumir_codigo_backup / mfa_backup_restantes.';
