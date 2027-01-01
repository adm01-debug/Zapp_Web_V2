-- E339 / issue #4086: rascunho de mensagem entregue por referência.
--
-- Lado emissor (sistemas Promo): a edge `deep-link-draft` autentica o usuário
-- e chama `criar_rascunho_deep_link`, que guarda o texto e devolve SOMENTE a
-- referência (32 hex). O texto nunca entra no link, no histórico nem no log.
-- Lado Zapp: quem abre o link está logado; a edge chama
-- `abrir_rascunho_deep_link` e o texto sai uma vez, no corpo da resposta.
--
-- Prazo e tamanho num ponto só: 24 h de validade e 2000 caracteres (mesmo teto
-- do texto na URL, `DEEP_LINK_TEXTO_MAX`). Escolha de mecanismo declarada na
-- PR — a ordem não fixa valor de negócio.
SET lock_timeout = '3s';

CREATE TABLE public.rascunhos_deep_link (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criador_id uuid NOT NULL DEFAULT auth.uid(),
  destinatario text NOT NULL CHECK (destinatario ~ '^[0-9]{8,15}$'),
  origem text,
  ref text,
  texto text NOT NULL CHECK (char_length(texto) BETWEEN 1 AND 2000),
  referencia text NOT NULL UNIQUE CHECK (referencia ~ '^[0-9a-f]{32}$'),
  criado_em timestamptz NOT NULL DEFAULT now(),
  valido_ate timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  consumido_em timestamptz
);

CREATE INDEX rascunhos_deep_link_criador_idx ON public.rascunhos_deep_link (criador_id);
CREATE INDEX rascunhos_deep_link_validade_idx ON public.rascunhos_deep_link (valido_ate)
  WHERE consumido_em IS NULL;

ALTER TABLE public.rascunhos_deep_link ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.rascunhos_deep_link FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.rascunhos_deep_link TO authenticated;
GRANT ALL ON TABLE public.rascunhos_deep_link TO service_role;

-- Cada usuário só enxerga e apaga os próprios rascunhos (os que criou).
CREATE POLICY "rascunhos_deep_link_do_criador" ON public.rascunhos_deep_link
  FOR SELECT TO authenticated USING (criador_id = auth.uid());
CREATE POLICY "rascunhos_deep_link_criar_do_criador" ON public.rascunhos_deep_link
  FOR INSERT TO authenticated WITH CHECK (criador_id = auth.uid());
CREATE POLICY "rascunhos_deep_link_apagar_do_criador" ON public.rascunhos_deep_link
  FOR DELETE TO authenticated USING (criador_id = auth.uid());

-- Emissão: grava e devolve só a referência. Chamada pela edge (service_role)
-- com o usuário autenticado em p_autor.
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

-- Abertura: uso único, para o destinatário logado, antes do prazo.
-- inválida, vencida, usada ou de outro destinatário → NULL (recusa genérica).
-- O usuário vem por parâmetro (como em criar_rascunho_deep_link): com a chave
-- service_role o JWT não traz sub, auth.uid() é nulo e a função sairia sempre.
-- Quem chama é a edge, com o id do JWT que ela mesma validou.
CREATE FUNCTION public.abrir_rascunho_deep_link(p_usuario uuid, p_referencia text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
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
$function$;

REVOKE ALL ON FUNCTION public.criar_rascunho_deep_link(uuid, text, text, text, text),
  public.abrir_rascunho_deep_link(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_rascunho_deep_link(uuid, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.abrir_rascunho_deep_link(uuid, text) TO service_role;

RESET lock_timeout;
