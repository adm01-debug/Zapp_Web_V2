-- 20261204230000_admin_list_cron_jobs_falhas
-- A aba "Tarefas agendadas" (src/components/admin/CronJobsTab.tsx) le apenas a
-- ULTIMA execucao de cada job, porque admin_list_cron_jobs() devolve so
-- last_status/last_run_at/last_return_message. Resultado medido em producao
-- (tnnnlkbymytvtqngbbqh, leitura, 07/12/2026 02:45 UTC):
--
--   select j.jobname, count(*) from cron.job_run_details d
--     join cron.job j on j.jobid=d.jobid where d.status='failed' group by 1;
--   -> run_queue_rebalance: 1534 falhas entre 29/11 08:40 e 05/12 23:25
--      (ERROR: authentication_required, em resolve_contact_guard_actor() via
--       trigger prevent_contact_assignee_hijack())
--      e, nas ultimas 36 h, 431 execucoes 'succeeded' e 1 'failed'.
--
-- Ou seja: a tela mostra "Sucesso" para um job que falhou 1.534 vezes na semana,
-- porque a ultima execucao deu certo. O mesmo vale para tasks-notify-due (4),
-- dispatch-scheduled-messages (3), close-stale-calls (2), sla-escalation-5min (2)
-- e outbound-sending-sweeper (1).
--
-- Esta migration acrescenta 5 colunas ao retorno: runs_24h, failures_24h,
-- failures_7d, last_failure_at e last_failure_message. Nada mais muda: mesmo gate
-- de admin (is_admin), mesmos grants, o COMANDO SQL do job continua FORA do
-- retorno (a tela nao pode mostra-lo) e a mensagem de falha continua truncada em
-- 200 caracteres.
--
-- Precisa de DROP: mudar as colunas de uma funcao que devolve TABLE nao e aceito
-- por CREATE OR REPLACE ("cannot change return type of existing function"). DROP e
-- CREATE ficam na MESMA transacao da migration, entao nao ha janela em que a
-- funcao nao exista. A versao nova e compativel para frente: o front antigo le as
-- 7 colunas de antes e ignora as novas.
--
-- Janela de deploy: se a migration aplicar ANTES do deploy do front desta PR, a
-- tela antiga continua funcionando (colunas extras ignoradas). Se o front subir
-- antes do apply, as 5 colunas chegam ausentes e o hook as trata como nulas.
--
-- rollback: reaplicar o corpo de admin_list_cron_jobs() da migration
--   20261126120000_admin_cron_jobs_allowlist.sql (ou a ultima que a definiu).

DROP FUNCTION IF EXISTS public.admin_list_cron_jobs();

CREATE FUNCTION public.admin_list_cron_jobs()
RETURNS TABLE(
  jobname text,
  schedule text,
  active boolean,
  last_status text,
  last_run_at timestamptz,
  last_return_message text,
  permitido boolean,
  runs_24h integer,
  failures_24h integer,
  failures_7d integer,
  last_failure_at timestamptz,
  last_failure_message text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
  -- Ultima execucao que NAO deu certo: e dela que vem o motivo mostrado ao lado
  -- da contagem. Sem isto o admin ve "1.534 falhas" e nenhuma pista do porque.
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
$$;

REVOKE ALL ON FUNCTION public.admin_list_cron_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_cron_jobs() TO authenticated;

COMMENT ON FUNCTION public.admin_list_cron_jobs() IS
  'Agenda do pg_cron para a aba "Tarefas agendadas" (2026-12-07): por job, ultima '
  'execucao mais runs_24h, failures_24h, failures_7d, last_failure_at e '
  'last_failure_message (ultima execucao nao bem-sucedida dos 7 dias). O comando SQL '
  'do job NUNCA entra no retorno. Somente admin (is_admin); EXECUTE fechado a PUBLIC/anon.';
