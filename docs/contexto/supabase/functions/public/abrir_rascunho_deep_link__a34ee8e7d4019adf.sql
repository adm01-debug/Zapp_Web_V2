CREATE OR REPLACE FUNCTION public.abrir_rascunho_deep_link(p_usuario uuid, p_referencia text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_usuario uuid := p_usuario;
  v_texto text;
  v_destinatario text;
BEGIN
  IF v_usuario IS NULL OR p_referencia IS NULL OR p_referencia !~ '^[0-9a-f]{32}$' THEN
    RETURN NULL;
  END IF;
  SELECT r.texto, r.destinatario INTO v_texto, v_destinatario
  FROM public.rascunhos_deep_link r
  WHERE r.referencia = p_referencia
    AND r.consumido_em IS NULL
    AND r.valido_ate > now()
  FOR UPDATE;
  IF v_texto IS NULL THEN
    RETURN NULL;
  END IF;
  -- destinatário = telefone do usuário no perfil (profiles.user_id = p_usuario,
  -- profiles.phone normalizado como no deep link).
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = v_usuario
      AND regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g') = v_destinatario
  ) THEN
    RETURN NULL;
  END IF;
  UPDATE public.rascunhos_deep_link SET consumido_em = now() WHERE referencia = p_referencia;
  RETURN v_texto;
END;
$function$
