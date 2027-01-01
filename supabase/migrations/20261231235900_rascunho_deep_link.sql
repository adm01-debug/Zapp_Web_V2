-- E339 / issue #4086: rascunho de mensagem entregue por referência.
-- O emissor cria o rascunho autenticado (edge `deep-link-draft`, POST) e recebe
-- só a referência; quem abre é o destinatário, logado no Zapp, e o texto sai
-- uma única vez no corpo da resposta da edge. Nada existente muda.
SET lock_timeout = '3s';

CREATE TABLE public.rascunhos_deep_link (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- identidade do emissor (JWT) que criou o rascunho: só ela lê de volta
  criador_id uuid NOT NULL DEFAULT auth.uid(),
  destinatario text NOT NULL,
  origem text,
  ref text,
  texto text NOT NULL CHECK (char_length(texto) BETWEEN 1 AND 2000),
  -- 32 hex = 128 bits; a referência viaja no link, nunca o texto
  referencia text NOT NULL UNIQUE CHECK (referencia ~ '^[0-9a-f]{32}$'),
  criado_em timestamptz NOT NULL DEFAULT now(),
  -- janela de uso, num único lugar: a edge e a função de abertura leem daqui
  valido_ate timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  consumido_em timestamptz,
  CHECK (destinatario ~ '^[0-9]{8,15}$')
);

CREATE INDEX rascunhos_deep_link_criador_idx ON public.rascunhos_deep_link (criador_id);
CREATE INDEX rascunhos_deep_link_vencendo_idx ON public.rascunhos_deep_link (valido_ate)
  WHERE consumido_em IS NULL;

ALTER TABLE public.rascunhos_deep_link ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.rascunhos_deep_link FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.rascunhos_deep_link TO authenticated;
GRANT ALL ON TABLE public.rascunhos_deep_link TO service_role;

-- Cada usuário só enxerga os próprios rascunhos (os que criou). O destinatário
-- abre pelo caminho da edge (service_role); o atendente não lista rascunho alheio.
CREATE POLICY "rascunhos_deep_link_do_criador" ON public.rascunhos_deep_link
  FOR SELECT TO authenticated USING (criador_id = auth.uid());
CREATE POLICY "rascunhos_deep_link_criar_do_criador" ON public.rascunhos_deep_link
  FOR INSERT TO authenticated WITH CHECK (criador_id = auth.uid());
CREATE POLICY "rascunhos_deep_link_apagar_do_criador" ON public.rascunhos_deep_link
  FOR DELETE TO authenticated USING (criador_id = auth.uid());

-- Cria o rascunho e devolve SOMENTE a referência (nunca o texto).
-- Quem chama é a edge autenticada, com service_role; o criador chega por p_autor.
CREATE FUNCTION public.criar_rascunho_deep_link(
  p_autor uuid,
  p_destinatario text,
  p_texto text,
  p_origem text DEFAULT NULL,
  p_ref text DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_referencia text;
BEGIN
  IF p_autor IS NULL THEN
    RAISE EXCEPTION 'rascunho_deep_link_sem_autor' USING ERRCODE = '42501';
  END IF;
  IF p_texto IS NULL OR char_length(p_texto) < 1 OR char_length(p_texto) > 2000 THEN
    RAISE EXCEPTION 'rascunho_deep_link_texto_invalido' USING ERRCODE = '22023';
  END IF;
  IF p_destinatario IS NULL OR p_destinatario !~ '^[0-9]{8,15}$' THEN
    RAISE EXCEPTION 'rascunho_deep_link_destinatario_invalido' USING ERRCODE = '22023';
  END IF;
  v_referencia := encode(extensions.gen_random_bytes(16), 'hex');
  INSERT INTO public.rascunhos_deep_link (id, criador_id, destinatario, origem, ref, texto, referencia, valido_ate)
  VALUES (gen_random_uuid(), p_autor, p_destinatario, p_origem, p_ref, p_texto, v_referencia,
          now() + interval '24 hours');
  RETURN v_referencia;
END;
$function$;

-- Abre o rascunho para o destinatário logado. Uso único: a primeira leitura
-- marca consumido_em e devolve o texto; a segunda (ou vencida, ou inválida, ou
-- de outro destinatário) devolve NULL, sem dizer o motivo.
CREATE FUNCTION public.abrir_rascunho_deep_link(p_referencia text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_usuario uuid := auth.uid();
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
  -- destinatário = telefone do usuário logado no perfil (profiles.user_id =
  -- auth.uid(), profiles.phone normalizado como no deep link); quem não tem
  -- telefone no perfil não abre.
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
$function$;

REVOKE ALL ON FUNCTION public.criar_rascunho_deep_link(uuid, text, text, text, text),
  public.abrir_rascunho_deep_link(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_rascunho_deep_link(uuid, text, text, text, text) TO service_role;

RESET lock_timeout;
