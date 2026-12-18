-- FILA-PER — dispensa de alerta de fila persistida.
--
-- RESGATE DE INFORMAÇÃO IRRECUPERÁVEL, não DDL nova.
--
-- Esta versão (20261212070000) consta como APLICADA em
-- `supabase_migrations.schema_migrations` do banco oficial
-- (tnnnlkbymytvtqngbbqh), mas o arquivo não existia na `main` nem em NENHUMA
-- branch, e a coluna `statements` do ledger está NULL — o SQL original não foi
-- guardado em lugar nenhum. Só sobrava o nome.
--
-- O conteúdo abaixo foi reconstruído do schema vivo em 18/12/2026
-- (`information_schema.columns`, `pg_constraint`, `pg_policy`), e reproduz o
-- estado COMO ELE ESTÁ EM PRODUÇÃO — inclusive o defeito, de propósito: o
-- histórico tem que dizer o que de fato rodou. A correção vem depois, na
-- migration 20261219220000 (PR #4246).
--
-- O DEFEITO QUE ESTE ARQUIVO PRESERVA (corrigido só na 20261219220000):
-- `profile_id` é FK para `profiles(id)`, mas o DEFAULT é `auth.uid()` (id de
-- `auth.users`) e as policies comparam `profile_id = auth.uid()`. Dos 11 perfis
-- do banco, ZERO têm `profiles.id = profiles.user_id` — então todo insert
-- violava a FK (pelo default) ou era barrado pela RLS (com o id certo).
-- Resultado medido: `row_count = 0` desde a criação, e a tela caiu de volta no
-- `useState` em memória (alerta dispensado volta no F5).
create table if not exists public.queue_alert_dismissals (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.queues(id) on delete cascade,
  alert_type text not null check (
    alert_type in ('waiting_contacts', 'wait_time', 'messages_pending', 'assignment_rate')
  ),
  kind text not null default 'dismiss' check (kind in ('dismiss', 'restore')),
  severity text not null default 'warning' check (severity in ('warning', 'critical')),
  metric_value numeric,
  threshold_value numeric,
  profile_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.queue_alert_dismissals enable row level security;

drop policy if exists queue_alert_dismissals_own_read on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_read
  on public.queue_alert_dismissals
  for select
  to authenticated
  using (profile_id = (select auth.uid()));

drop policy if exists queue_alert_dismissals_own_insert on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_insert
  on public.queue_alert_dismissals
  for insert
  to authenticated
  with check (
    profile_id = (select auth.uid())
    and (
      public.is_admin_or_supervisor((select auth.uid()))
      or exists (
        select 1
        from public.queue_members as m
        where m.queue_id = queue_alert_dismissals.queue_id
          and m.profile_id = (select auth.uid())
          and m.is_active
      )
    )
  );
