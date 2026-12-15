-- X119 + X130 (V4) - rascunho e envio de campanha com botoes/enquete.
--
-- Antes: `interactive` era coluna SO de talkx_templates (X083). A campanha tinha
-- `message_template` e `media_*`, mas nao existia onde guardar os botoes que o
-- operador monta no wizard, `save_talkx_campaign_draft` nao lia o campo e a Edge
-- talkx-send so sabia POSTar /message/sendText (texto puro). Resultado: o
-- TalkXInteractiveEditor (X096) existia sem nenhuma tela que o montasse e o
-- operador nao conseguia mandar CTA nenhum numa campanha.
--
-- Agora:
--   1. talkx_campaigns.interactive jsonb + CHECK (talkx_validate_interactive).
--   2. talkx_validate_interactive(jsonb) - a MESMA regra do
--      validateTalkxInteractive do front (talkxInteractive.ts): no maximo 3
--      botoes (reply | link https, rotulo <= 20) OU enquete (pergunta <= 255,
--      2 a 12 opcoes nao vazias), nunca os dois.
--   3. save_talkx_campaign_draft passa a ler `interactive` do payload, valida
--      pelo CHECK e entra na comparacao de replay (idempotencia).
--   4. talkx_campaign_send_payload(campaign, recipient) devolve o que a Edge
--      deve mandar, com o texto reserva ja montado: a Edge tenta o interativo e,
--      se o provedor recusar, manda o texto que o cliente consegue ler.
--
-- Reversao:
--   alter table public.talkx_campaigns drop constraint if exists talkx_campaigns_interactive_valid;
--   alter table public.talkx_campaigns drop column if exists interactive;
--   drop function if exists public.talkx_interactive_reserve_text(jsonb, text);
--   drop function if exists public.talkx_interactive_is_valid(jsonb);
--   drop function if exists public.talkx_validate_interactive(jsonb);
--   drop function if exists public.talkx_campaign_send_payload(uuid, uuid);

-- ============================================================================
-- 1. Regra unica do interativo (espelha src/components/talkx/talkxInteractive.ts)
-- ============================================================================
-- Drop defensivo: versao anterior devolvia void.
DROP FUNCTION IF EXISTS public.talkx_validate_interactive(jsonb);

-- Levanta 22023 com o motivo em pt-BR. Existe a variante booleana abaixo
-- porque CHECK nao aceita funcao que levanta: ele precisa de um valor.
CREATE OR REPLACE FUNCTION public.talkx_validate_interactive(p_value jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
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
$function$;

REVOKE ALL ON FUNCTION public.talkx_validate_interactive(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talkx_validate_interactive(jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION public.talkx_validate_interactive(jsonb) IS
  'Talk X (X119/X130): regra unica do interativo (botoes OU enquete), igual ao validateTalkxInteractive do front. Levanta 22023 com mensagem em pt-BR e devolve true quando valido (NULL/{} inclusive).';

-- Variante para CHECK: devolve false em vez de levantar, para o erro do INSERT
-- citar a constraint (e nao a mensagem interna da funcao).
CREATE OR REPLACE FUNCTION public.talkx_interactive_is_valid(p_value jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
BEGIN
  PERFORM public.talkx_validate_interactive(p_value);
  RETURN true;
EXCEPTION WHEN sqlstate '22023' THEN
  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION public.talkx_interactive_is_valid(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talkx_interactive_is_valid(jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION public.talkx_interactive_is_valid(jsonb) IS
  'Talk X (X119): talkx_validate_interactive sem excecao. Usada pelo CHECK talkx_campaigns_interactive_valid; false = interativo invalido.';

-- ============================================================================
-- 2. Texto reserva - o que o cliente recebe quando o aparelho nao exibe o interativo
-- ============================================================================
CREATE OR REPLACE FUNCTION public.talkx_interactive_reserve_text(p_value jsonb, p_body text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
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
$function$;

REVOKE ALL ON FUNCTION public.talkx_interactive_reserve_text(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talkx_interactive_reserve_text(jsonb, text) TO authenticated, service_role;

COMMENT ON FUNCTION public.talkx_interactive_reserve_text(jsonb, text) IS
  'Talk X (X064/X130): texto que o cliente consegue ler quando o aparelho nao exibe botoes/enquete. Mesmo formato de talkxInteractiveReserveText no front.';

-- ============================================================================
-- 3. Coluna + CHECK na campanha
-- ============================================================================
ALTER TABLE public.talkx_campaigns
  ADD COLUMN IF NOT EXISTS interactive jsonb;

COMMENT ON COLUMN public.talkx_campaigns.interactive IS
  'Talk X (X119): botoes OU enquete da mensagem da campanha. NULL = mensagem simples. Forma igual a talkx_templates.interactive.';

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.talkx_campaigns'::regclass
       AND conname = 'talkx_campaigns_interactive_valid'
  ) THEN
    -- Registros legados nunca tinham a coluna; o NOT VALID deixaria o CHECK
    -- sem efeito nas linhas futuras. Como a coluna acabou de nascer NULL, a
    -- validacao completa e barata e pode ser feita ja.
    ALTER TABLE public.talkx_campaigns
      ADD CONSTRAINT talkx_campaigns_interactive_valid
      CHECK (public.talkx_interactive_is_valid(interactive)) NOT VALID;
  END IF;
END;
$do$;

ALTER TABLE public.talkx_campaigns VALIDATE CONSTRAINT talkx_campaigns_interactive_valid;