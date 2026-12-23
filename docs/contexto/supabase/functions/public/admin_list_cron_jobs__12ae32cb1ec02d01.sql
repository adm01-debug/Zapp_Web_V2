CREATE OR REPLACE FUNCTION public.admin_list_cron_jobs()
 RETURNS TABLE(jobname text, schedule text, active boolean, last_status text, last_run_at timestamp with time zone, last_return_message text, permitido boolean, runs_24h integer, failures_24h integer, failures_7d integer, last_failure_at timestamp with time zone, last_failure_message text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'admin_list_cron_jobs: acesso restrito a administradores'
      using errcode = '42501';
  end if;

  return query
  select j.jobname::text,
         j.schedule::text,
         j.active,
         d.status,
         d.start_time,
         left(coalesce(d.return_message, ''), 200),
         j.jobname = any (public.admin_cron_jobs_permitidos()),
         coalesce(h.runs_24h, 0)::integer,
         coalesce(h.failures_24h, 0)::integer,
         coalesce(h.failures_7d, 0)::integer,
         f.start_time,
         left(coalesce(f.return_message, ''), 200)
  from cron.job j
  left join lateral (
    select r.status, r.start_time, r.return_message
    from cron.job_run_details r
    where r.jobid = j.jobid
    order by r.start_time desc
    limit 1
  ) d on true
  left join lateral (
    select r.start_time, r.return_message
    from cron.job_run_details r
    where r.jobid = j.jobid
      and r.status is distinct from 'succeeded'
      and r.start_time > now() - interval '7 days'
    order by r.start_time desc
    limit 1
  ) f on true
  left join lateral (
    select count(*) filter (where r.start_time > now() - interval '24 hours') as runs_24h,
           count(*) filter (where r.start_time > now() - interval '24 hours'
                              and r.status is distinct from 'succeeded') as failures_24h,
           count(*) filter (where r.status is distinct from 'succeeded') as failures_7d
    from cron.job_run_details r
    where r.jobid = j.jobid
      and r.start_time > now() - interval '7 days'
  ) h on true
  order by j.jobname;
end;
$function$
