CREATE OR REPLACE FUNCTION public.talkx_validate_interactive(p_value jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_button record;
  v_option text;
  v_index integer;
  v_options integer;
BEGIN
  IF p_value IS NULL OR p_value = '{}'::jsonb THEN
    RETURN true;
  END IF;
  IF jsonb_typeof(p_value) <> 'object' THEN
    RAISE EXCEPTION 'invalid_talkx_interactive' USING ERRCODE = '22023';
  END IF;

  IF (p_value ? 'buttons') AND (p_value ? 'poll') THEN
    RAISE EXCEPTION 'invalid_talkx_interactive: escolha botoes ou enquete, nao os dois'
      USING ERRCODE = '22023';
  END IF;

  IF p_value ? 'buttons' THEN
    IF jsonb_typeof(p_value -> 'buttons') <> 'array'
       OR jsonb_array_length(p_value -> 'buttons') > 3 THEN
      RAISE EXCEPTION 'invalid_talkx_interactive: no maximo 3 botoes' USING ERRCODE = '22023';
    END IF;
    FOR v_button IN
      SELECT elemento.val, elemento.pos
        FROM jsonb_array_elements(p_value -> 'buttons') WITH ORDINALITY AS elemento(val, pos)
    LOOP
      IF jsonb_typeof(v_button.val) <> 'object' THEN
        RAISE EXCEPTION 'invalid_talkx_interactive: botao % invalido', v_button.pos USING ERRCODE = '22023';
      END IF;
      IF COALESCE(length(btrim(v_button.val ->> 'label')), 0) = 0 THEN
        RAISE EXCEPTION 'invalid_talkx_interactive: botao % sem rotulo', v_button.pos USING ERRCODE = '22023';
      END IF;
      IF length(btrim(v_button.val ->> 'label')) > 20 THEN
        RAISE EXCEPTION 'invalid_talkx_interactive: rotulo do botao % acima de 20 caracteres', v_button.pos
          USING ERRCODE = '22023';
      END IF;
      IF COALESCE(v_button.val ->> 'type', '') NOT IN ('reply', 'link') THEN
        RAISE EXCEPTION 'invalid_talkx_interactive: tipo do botao % invalido', v_button.pos USING ERRCODE = '22023';
      END IF;
      IF (v_button.val ->> 'type') = 'link'
         AND COALESCE(v_button.val ->> 'url', '') !~* '^https://\S+$' THEN
        RAISE EXCEPTION 'invalid_talkx_interactive: o link do botao % precisa comecar com https://', v_button.pos
          USING ERRCODE = '22023';
      END IF;
    END LOOP;
  END IF;

  IF p_value ? 'poll' THEN
    IF jsonb_typeof(p_value -> 'poll') <> 'object' THEN
      RAISE EXCEPTION 'invalid_talkx_interactive: enquete invalida' USING ERRCODE = '22023';
    END IF;
    IF COALESCE(length(btrim(p_value -> 'poll' ->> 'question')), 0) = 0 THEN
      RAISE EXCEPTION 'invalid_talkx_interactive: enquete sem pergunta' USING ERRCODE = '22023';
    END IF;
    IF length(btrim(p_value -> 'poll' ->> 'question')) > 255 THEN
      RAISE EXCEPTION 'invalid_talkx_interactive: pergunta da enquete acima de 255 caracteres'
        USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_value -> 'poll' -> 'options') <> 'array' THEN
      RAISE EXCEPTION 'invalid_talkx_interactive: enquete sem opcoes' USING ERRCODE = '22023';
    END IF;
    v_options := jsonb_array_length(p_value -> 'poll' -> 'options');
    IF v_options < 2 OR v_options > 12 THEN
      RAISE EXCEPTION 'invalid_talkx_interactive: enquete precisa de 2 a 12 opcoes' USING ERRCODE = '22023';
    END IF;
    FOR v_index IN 0 .. v_options - 1 LOOP
      CONTINUE WHEN jsonb_typeof(p_value -> 'poll' -> 'options' -> v_index) <> 'string';
      v_option := p_value -> 'poll' -> 'options' ->> v_index;
      IF COALESCE(length(btrim(v_option)), 0) = 0 THEN
        RAISE EXCEPTION 'invalid_talkx_interactive: nenhuma opcao da enquete pode ficar vazia'
          USING ERRCODE = '22023';
      END IF;
    END LOOP;
  END IF;

  RETURN true;
END;
$function$
