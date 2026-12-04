CREATE OR REPLACE FUNCTION public.goals_configurations_historico()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_autor uuid;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.daily_target IS NOT DISTINCT FROM OLD.daily_target
     AND NEW.weekly_target IS NOT DISTINCT FROM OLD.weekly_target
     AND NEW.monthly_target IS NOT DISTINCT FROM OLD.monthly_target
     AND NEW.is_active IS NOT DISTINCT FROM OLD.is_active THEN
    RETURN NEW;
  END IF;

  SELECT p.id INTO v_autor FROM public.profiles p WHERE p.user_id = auth.uid();

  UPDATE public.goals_configuration_history
     SET valid_to = now()
   WHERE goal_configuration_id = NEW.id
     AND valid_to IS NULL;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.goals_configuration_history (
      goal_configuration_id, profile_id, queue_id, goal_type,
      daily_target, weekly_target, monthly_target, is_active, valid_from, changed_by
    ) VALUES (
      NEW.id, NEW.profile_id, NEW.queue_id, NEW.goal_type,
      NEW.daily_target, NEW.weekly_target, NEW.monthly_target, COALESCE(NEW.is_active, true), COALESCE(NEW.created_at, now()), v_autor
    );
    RETURN NEW;
  END IF;

  -- UPDATE: também atualiza as chaves de dono, caso tenham mudado (não deveriam, mas o
  -- histórico não pode divergir da configuração).
  INSERT INTO public.goals_configuration_history (
    goal_configuration_id, profile_id, queue_id, goal_type,
    daily_target, weekly_target, monthly_target, is_active, valid_from, changed_by
  ) VALUES (
    NEW.id, NEW.profile_id, NEW.queue_id, NEW.goal_type,
    NEW.daily_target, NEW.weekly_target, NEW.monthly_target, COALESCE(NEW.is_active, true), now(), v_autor
  );
  RETURN NEW;
END;
$function$
