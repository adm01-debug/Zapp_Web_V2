CREATE OR REPLACE FUNCTION public.sla_hex32(p_valor bigint)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_resto bigint := p_valor & 4294967295;
  v_saida text := '';
  v_dig int;
BEGIN
  IF v_resto = 0 THEN
    RETURN '00000000';
  END IF;
  WHILE v_resto > 0 LOOP
    v_dig := (v_resto % 16)::int;
    v_saida := substr('0123456789abcdef', v_dig + 1, 1) || v_saida;
    v_resto := v_resto / 16;
  END LOOP;
  RETURN lpad(v_saida, 8, '0');
END
$function$
