-- FILA-PER — a dispensa de alerta de fila deixa de morrer no recarregamento.
--
-- Antes: `dismissedAlerts` era `useState<Set<string>>` em QueuesView — ao recarregar a tela o
-- alerta voltava e não havia quem dispensou, quando, nem qual era o valor medido.
-- Agora: cada dispensa (e cada "reexibir") vira uma linha imutável aqui. A tela lê o registro
-- mais recente por fila/tipo/usuário e só esconde quando a dispensa é do mesmo porte ou pior que
-- o alerta atual — alerta que PIORA volta a aparecer sozinho.
-- Append-only de propósito: é o histórico do alerta, então não há UPDATE nem DELETE.

create table if not exists public.queue_alert_dismissals (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.queues(id) on delete cascade,
  alert_type text not null check (alert_type in ('waiting_contacts', 'wait_time', 'messages_pending', 'assignment_rate')),
  kind text not null default 'dismiss' check (kind in ('dismiss', 'restore')),
  severity text not null default 'warning' check (severity in ('warning', 'critical')),
  metric_value numeric,
  threshold_value numeric,
  profile_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.queue_alert_dismissals is
  'FILA-PER: historico de dispensa/reexibicao de alerta de fila por usuario. Append-only.';

create index if not exists queue_alert_dismissals_latest_idx
  on public.queue_alert_dismissals (queue_id, alert_type, profile_id, created_at desc);

grant select, insert on public.queue_alert_dismissals to authenticated;

alter table public.queue_alert_dismissals enable row level security;

drop policy if exists "queue_alert_dismissals_own_read" on public.queue_alert_dismissals;
create policy "queue_alert_dismissals_own_read"
  on public.queue_alert_dismissals
  for select
  to authenticated
  using (profile_id = (select auth.uid()));

drop policy if exists "queue_alert_dismissals_own_insert" on public.queue_alert_dismissals;
create policy "queue_alert_dismissals_own_insert"
  on public.queue_alert_dismissals
  for insert
  to authenticated
  with check (
    profile_id = (select auth.uid())
    and (
      public.is_admin_or_supervisor((select auth.uid()))
      or exists (
        select 1
          from public.queue_members m
         where m.queue_id = queue_alert_dismissals.queue_id
           and m.profile_id = (select auth.uid())
           and m.is_active
      )
    )
  );