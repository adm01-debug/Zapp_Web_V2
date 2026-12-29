CREATE OR REPLACE FUNCTION public.confere_endereco_de_anexo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
$function$
