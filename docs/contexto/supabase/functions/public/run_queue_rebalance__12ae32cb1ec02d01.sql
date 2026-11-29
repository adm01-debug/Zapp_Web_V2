CREATE OR REPLACE FUNCTION public.run_queue_rebalance()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_auto        boolean := true;
  v_inactive    integer := 30;
  v_settings    text;
  v_absent      integer := 0;
  v_overloaded  integer := 0;
BEGIN
  -- Chave ausente = ligado. É a falha segura: com a automação desligada por
  -- engano, a conversa de quem saiu continua parada e ninguém percebe.
  SELECT value INTO v_settings FROM app_settings WHERE key = 'queue_rebalance_auto';
  IF v_settings IS NOT NULL THEN
    v_auto := lower(trim(v_settings)) IN ('true', '1', 'on', 'yes', 'sim');
  END IF;

  IF NOT v_auto THEN
    RETURN jsonb_build_object('enabled', false, 'absent', 0, 'overloaded', 0);
  END IF;

  -- Valor inválido cai no padrão em vez de derrubar a rodada inteira.
  SELECT value INTO v_settings FROM app_settings WHERE key = 'queue_rebalance_inactive_minutes';
  IF v_settings IS NOT NULL THEN
    BEGIN
      IF trim(v_settings) ~ '^[0-9]+$' THEN
        v_inactive := GREATEST(trim(v_settings)::integer, 5);
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_inactive := 30;
    END;
  END IF;

  -- As duas regras já existentes, na ordem em que fazem sentido: primeiro devolve
  -- o que está com quem saiu, depois distribui o que estourou o teto.
  v_absent := COALESCE(reassign_absent_agents(v_inactive), 0);
  v_overloaded := COALESCE(reassign_overloaded_agents(), 0);

  RETURN jsonb_build_object(
    'enabled', true,
    'absent', v_absent,
    'overloaded', v_overloaded,
    'inactive_minutes', v_inactive
  );
END;
$function$
