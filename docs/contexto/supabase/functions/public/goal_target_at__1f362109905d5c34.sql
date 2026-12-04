CREATE OR REPLACE FUNCTION public.goal_target_at(p_goal_configuration_id uuid, p_at timestamp with time zone DEFAULT now())
 RETURNS TABLE(daily_target integer, weekly_target integer, monthly_target integer, is_active boolean, valid_from timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT h.daily_target, h.weekly_target, h.monthly_target, h.is_active, h.valid_from
  FROM public.goals_configuration_history h
  WHERE h.goal_configuration_id = p_goal_configuration_id
    AND h.valid_from <= p_at
    AND (h.valid_to IS NULL OR h.valid_to > p_at)
  ORDER BY h.valid_from DESC
  LIMIT 1;
$function$
