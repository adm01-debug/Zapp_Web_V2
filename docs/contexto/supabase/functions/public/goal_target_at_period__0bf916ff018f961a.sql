CREATE OR REPLACE FUNCTION public.goal_target_at_period(p_goal_configuration_ids uuid[], p_at timestamp with time zone DEFAULT now())
 RETURNS TABLE(goal_configuration_id uuid, daily_target integer, weekly_target integer, monthly_target integer, is_active boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT DISTINCT ON (h.goal_configuration_id)
         h.goal_configuration_id, h.daily_target, h.weekly_target, h.monthly_target, h.is_active
  FROM public.goals_configuration_history h
  WHERE h.goal_configuration_id = ANY (p_goal_configuration_ids)
    AND h.valid_from <= p_at
    AND (h.valid_to IS NULL OR h.valid_to > p_at)
  ORDER BY h.goal_configuration_id, h.valid_from DESC;
$function$
