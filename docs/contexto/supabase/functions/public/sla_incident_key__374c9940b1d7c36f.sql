CREATE OR REPLACE FUNCTION public.sla_incident_key(p_ids text[])
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id text;
  v_i int;
  v_c int;
  v_h1 bigint := 2166136261;   -- 0x811c9dc5
  v_h2 bigint := 3266489909;   -- 0xc2b2ae35
  v_h bigint;
BEGIN
  -- `[...ids].sort()` do JS ordena por UTF-16; id de conversa é uuid em ASCII
  -- minúsculo, onde `COLLATE "C"` dá a mesma ordem.
  FOR v_id IN SELECT t.v FROM unnest(p_ids) AS t(v) ORDER BY t.v COLLATE "C" LOOP
    FOR v_i IN 0 .. char_length(v_id) - 1 LOOP
      -- char_code_at: semântica UTF-16 (o id é ASCII, mas o cálculo é literal)
      v_c := ascii(substr(v_id, v_i + 1, 1));

      -- passada 1: Math.imul(h1 ^ c, 0x01000193)
      v_h := (v_h1 # v_c)::bigint;
      v_h1 := ((v_h & 4294967295) * 16777619) & 4294967295;

      -- passada 2: Math.imul(h2 ^ (c + i), 0x27d4eb2d)
      -- (o ^ é aplicado DEPOIS de somar i: h2 ^ (c + i), nunca (h2 ^ c) + i)
      v_h := (v_h2 # (((v_c + v_i)) & 4294967295))::bigint;
      v_h2 := ((v_h & 4294967295) * 698296877) & 4294967295;
    END LOOP;

    -- 0x2c (virgula): separador para ['a','bc'] != ['ab','c']
    v_h := (v_h1 # 44)::bigint;
    v_h1 := ((v_h & 4294967295) * 16777619) & 4294967295;

    v_h := (v_h2 # 44)::bigint;
    v_h2 := ((v_h & 4294967295) * 698296877) & 4294967295;
  END LOOP;

  -- to_hex(bigint) sai em complemento de dois (16 digitos) quando o bit alto esta
  -- ligado; to_hex(int) devolve o hex natural. O cast int e seguro so DEPOIS do & .
  RETURN 'sla-monitor:v1:' || public.sla_hex32(v_h1) || public.sla_hex32(v_h2);
END
$function$
