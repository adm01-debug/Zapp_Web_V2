CREATE OR REPLACE FUNCTION public.talkx_template_interactive_valid(p_interactive jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_buttons jsonb;
  v_poll jsonb;
  v_has_buttons boolean;
  v_has_poll boolean;
BEGIN
  IF p_interactive IS NULL OR p_interactive = '{}'::jsonb THEN
    RETURN true;
  END IF;
  IF jsonb_typeof(p_interactive) <> 'object' THEN
    RETURN false;
  END IF;

  v_buttons := p_interactive -> 'buttons';
  v_poll := p_interactive -> 'poll';
  v_has_buttons := jsonb_typeof(v_buttons) = 'array' AND jsonb_array_length(v_buttons) > 0;
  v_has_poll := jsonb_typeof(v_poll) = 'object';
  IF v_has_buttons = v_has_poll THEN
    RETURN false;
  END IF;

  IF v_has_buttons THEN
    IF jsonb_array_length(v_buttons) > 3 THEN
      RETURN false;
    END IF;
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_buttons) AS button
      WHERE jsonb_typeof(button) <> 'object'
         OR COALESCE(button ->> 'type', '') NOT IN ('reply', 'link')
         OR length(btrim(COALESCE(button ->> 'label', ''))) NOT BETWEEN 1 AND 20
         OR (button ->> 'type' = 'link'
             AND COALESCE(button ->> 'url', '') !~* '^https://\S+$')
    ) THEN
      RETURN false;
    END IF;
    RETURN true;
  END IF;

  IF length(btrim(COALESCE(v_poll ->> 'question', ''))) NOT BETWEEN 1 AND 255 THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(v_poll -> 'options') <> 'array'
     OR jsonb_array_length(v_poll -> 'options') NOT BETWEEN 2 AND 12 THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(v_poll -> 'options') AS option
    WHERE length(btrim(option)) NOT BETWEEN 1 AND 24
  ) THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$function$
