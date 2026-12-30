-- Anexo enviado: formato do endereco e pasta do contato.
--
-- O QUE MUDA
-- Mensagem que uma pessoa envia com anexo passa por uma conferencia unica, na gravacao, qualquer que seja o
-- caminho (conversa, grupo ou agendada): o endereco tem de estar no formato que o app gera, e a pasta tem de
-- ser do contato, do grupo ou de um contato que a pessoa atende.
--
-- O QUE NAO MUDA
-- Mensagem recebida, eco do aparelho e gravacao do proprio servidor (sem pessoa logada) nao passam por aqui.
-- As funcoes de envio nao sao recriadas. Nenhuma linha existente e tocada.
--
-- Idempotente.
--
-- ROLLBACK
--   DROP TRIGGER IF EXISTS trg_confere_endereco_de_anexo ON public.messages;
--   DROP FUNCTION IF EXISTS public.confere_endereco_de_anexo();
--   DROP FUNCTION IF EXISTS public.pasta_do_anexo(text);

SET lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.pasta_do_anexo(p_url text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  v_partes text[];
BEGIN
  IF p_url IS NULL THEN
    RETURN NULL;
  END IF;
  IF p_url !~ '^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?/'
     OR p_url ~ '[[:cntrl:][:space:]]'
     OR position(chr(92) IN p_url) > 0 THEN
    RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
  END IF;
  IF p_url !~* '^https://([A-Za-z0-9.-]+\.)?supabase\.(co|in)\.?(:[0-9]+)?/'
     AND p_url !~* '/storage/v1/' THEN
    IF p_url ~* '/(whatsapp-media|audio-messages)/' THEN
      RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
    END IF;
    RETURN NULL;
  END IF;

  -- Armazenamento do sistema: <espaco>/<pasta>/.../<arquivo>.
  v_partes := regexp_match(
    p_url,
    '^https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/storage/v1/(?:object|render/image)/(?:public|sign|authenticated)/'
    || '([a-z0-9_-]+)/((?:[A-Za-z0-9._-]+/)*)([!-~]+)$'
  );
  IF v_partes IS NULL THEN
    RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
  END IF;
  v_partes[3] := regexp_replace(v_partes[3], '\?token=[A-Za-z0-9._~-]+$', '');
  IF v_partes[3] !~ '^[^/?#]+$'
     OR position('..' IN v_partes[2] || v_partes[3]) > 0
     OR ('/' || v_partes[2] || v_partes[3] || '/') ~ '/\./'
     OR ('/' || v_partes[2]) ~* '/(whatsapp-media|audio-messages)/'
     OR v_partes[3] ~* '%(2e|2f|5c|25|7f|[01][0-9a-f])'
     OR v_partes[3] ~ '%(?![0-9A-Fa-f]{2})' THEN
    RAISE EXCEPTION 'invalid_outbound_media_url' USING ERRCODE = '22023';
  END IF;
  RETURN v_partes[1] || '/' || split_part(v_partes[2], '/', 1);
END;
$function$;

COMMENT ON FUNCTION public.pasta_do_anexo(text) IS
  'Devolve <espaco>/<pasta> de um endereco do armazenamento no formato do app; NULL para endereco de fora; erro 22023 fora do formato.';

CREATE OR REPLACE FUNCTION public.confere_endereco_de_anexo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_quem uuid := auth.uid();
  v_lugar text;
  v_pasta text;
BEGIN
  -- Sem pessoa logada quem grava e o servidor: mensagem recebida, eco do aparelho, campanha.
  IF v_quem IS NULL THEN
    RETURN NEW;
  END IF;
  v_lugar := public.pasta_do_anexo(NEW.media_url);
  IF v_lugar IS NULL OR split_part(v_lugar, '/', 1) NOT IN ('whatsapp-media', 'audio-messages') THEN
    RETURN NEW;
  END IF;
  v_pasta := split_part(v_lugar, '/', 2);
  IF v_pasta = NEW.contact_id::text
     OR (NEW.contact_id IS NULL AND v_pasta IN (NEW.whatsapp_group_id::text, v_quem::text)) THEN
    RETURN NEW;
  END IF;
  IF v_pasta ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND public.is_contact_visible_to_user(v_pasta::uuid, v_quem) IS TRUE THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'media_url_out_of_contact_scope' USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.pasta_do_anexo(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pasta_do_anexo(text) TO service_role;
REVOKE ALL ON FUNCTION public.confere_endereco_de_anexo() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_confere_endereco_de_anexo ON public.messages;
CREATE TRIGGER trg_confere_endereco_de_anexo
  BEFORE INSERT ON public.messages
  FOR EACH ROW
  WHEN (NEW.sender = 'agent' AND NEW.media_url IS NOT NULL)
  EXECUTE FUNCTION public.confere_endereco_de_anexo();

RESET lock_timeout;

DO $confere$
BEGIN
  IF public.pasta_do_anexo('https://x.supabase.co/storage/v1/object/public/whatsapp-media/c/a.png') IS DISTINCT FROM 'whatsapp-media/c'
     OR public.pasta_do_anexo('https://imagedelivery.net/conta/foto/public') IS NOT NULL THEN
    RAISE EXCEPTION 'pasta_do_anexo: formato inesperado';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.messages'::regclass
                 AND tgname = 'trg_confere_endereco_de_anexo' AND tgenabled = 'O') THEN
    RAISE EXCEPTION 'gatilho do endereco de anexo ausente';
  END IF;
END;
$confere$;
