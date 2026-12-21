create table if not exists public.queue_alert_dismissals (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.queues(id) on delete cascade,
  alert_type text not null,
  kind text not null default 'dismiss',
  severity text not null default 'warning',
  metric_value numeric,
  threshold_value numeric,
  profile_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint queue_alert_dismissals_alert_type_check
    check (alert_type = any (array['waiting_contacts'::text, 'wait_time'::text, 'messages_pending'::text, 'assignment_rate'::text])),
  constraint queue_alert_dismissals_kind_check
    check (kind = any (array['dismiss'::text, 'restore'::text])),
  constraint queue_alert_dismissals_severity_check
    check (severity = any (array['warning'::text, 'critical'::text]))
)

create index if not exists queue_alert_dismissals_latest_idx
  on public.queue_alert_dismissals using btree (queue_id, alert_type, profile_id, created_at desc)

alter table public.queue_alert_dismissals enable row level security

do $blk1$
begin
  if not exists (
    select 1 from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'queue_alert_dismissals'
      and p.polname = 'queue_alert_dismissals_own_read'
  ) then
    create policy queue_alert_dismissals_own_read
      on public.queue_alert_dismissals for select to authenticated
      using (profile_id = (select auth.uid()));
  end if;
end;
$blk1$

do $blk2$
begin
  if not exists (
    select 1 from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'queue_alert_dismissals'
      and p.polname = 'queue_alert_dismissals_own_insert'
  ) then
    create policy queue_alert_dismissals_own_insert
      on public.queue_alert_dismissals for insert to authenticated
      with check (
        profile_id = (select auth.uid())
        and (
          public.is_admin_or_supervisor((select auth.uid()))
          or exists (
            select 1 from public.queue_members m
            where m.queue_id = queue_alert_dismissals.queue_id
              and m.profile_id = (select auth.uid())
              and m.is_active
          )
        )
      );
  end if;
end;
$blk2$

grant select, insert, update, delete on public.queue_alert_dismissals to authenticated

grant select, insert, update, delete, truncate, references, trigger on public.queue_alert_dismissals to service_role

do $blk3$
begin
  if exists (select 1 from pg_roles where rolname = 'zapp_agente_leitura') then
    execute 'grant select on public.queue_alert_dismissals to zapp_agente_leitura';
  end if;
end;
$blk3$
