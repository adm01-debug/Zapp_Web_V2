CREATE OR REPLACE FUNCTION public.historico_nao_se_apaga()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION '%: o histórico do WhaTicket não se altera nem se apaga', TG_TABLE_NAME USING ERRCODE = '42501';
END;
$function$
