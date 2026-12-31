CREATE OR REPLACE FUNCTION public.historico_contato_nao_anonimiza()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.historico_conversas h WHERE h.contact_id = NEW.id) THEN
    RAISE EXCEPTION 'contato com histórico do WhaTicket não pode ser anonimizado' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$
