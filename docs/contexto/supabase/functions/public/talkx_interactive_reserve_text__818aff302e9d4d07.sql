CREATE OR REPLACE FUNCTION public.talkx_interactive_reserve_text(p_value jsonb, p_body text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_lines text[] := ARRAY[]::text[];
  v_body text := btrim(COALESCE(p_body, ''));
  v_element record;
  v_index integer := 0;
BEGIN
  IF v_body <> '' THEN
    v_lines := v_lines || v_body;
  END IF;
  IF p_value IS NULL THEN
    RETURN array_to_string(v_lines, E'\n');
  END IF;

  IF jsonb_typeof(p_value -> 'buttons') = 'array' THEN
    FOR v_element IN
      SELECT elemento.val
        FROM jsonb_array_elements(p_value -> 'buttons') WITH ORDINALITY AS elemento(val, pos)
       ORDER BY elemento.pos
    LOOP
      -- Botao de resposta rapida nao entra: o cliente responde com o proprio rotulo.
      -- A numeracao so avanca nos que entram (o 1o link e "1.", nao "2.").
      IF (v_element.val ->> 'type') = 'link'
         AND COALESCE(btrim(v_element.val ->> 'url'), '') <> '' THEN
        v_index := v_index + 1;
        v_lines := v_lines || format('%s. %s: %s',
          v_index, btrim(v_element.val ->> 'label'), btrim(v_element.val ->> 'url'));
      END IF;
    END LOOP;
  ELSIF jsonb_typeof(p_value -> 'poll') = 'object' THEN
    v_lines := v_lines || format('Enquete: %s', btrim(p_value -> 'poll' ->> 'question'));
    FOR v_element IN
      SELECT elemento.val
        FROM jsonb_array_elements(p_value -> 'poll' -> 'options') WITH ORDINALITY AS elemento(val, pos)
       ORDER BY elemento.pos
    LOOP
      v_index := v_index + 1;
      IF btrim(COALESCE(v_element.val #>> '{}', '')) <> '' THEN
        v_lines := v_lines || format('%s. %s', v_index, btrim(v_element.val #>> '{}'));
      END IF;
    END LOOP;
  END IF;

  RETURN array_to_string(v_lines, E'\n');
END;
$function$
