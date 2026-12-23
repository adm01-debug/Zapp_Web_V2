-- FILA-PER: corrige o vinculo de `profile_id` em queue_alert_dismissals.
--
-- A tabela nasceu (migration 20261212070000) com `profile_id uuid default auth.uid() references
-- profiles(id)` e policies comparando `profile_id = auth.uid()`. Em `profiles` o id NAO e o id do
-- `auth.users` — o vinculo e `profiles.user_id`. Resultado: nenhuma dispensa entrava (FK violada)
-- e a tela continuava mostrando o alerta mesmo depois de dispensado.
--
-- Esta migration:
--  1) garante a tabela em ambiente novo (idempotente quando a 20261212070000 ja aplicou);
--  2) troca o default e as policies para `current_profile_id()`, o mesmo criterio das outras
--     tabelas que guardam `profile_id` (ex.: queue_members);
--  3) normaliza no servidor quem ainda manda `auth.uid()` no insert, para que a tela em uso nao
--     perca a dispensa enquanto o cliente nao é atualizado.
-- FILA-PER — a dispensa de alerta de fila deixa de morrer no recarregamento.
--
-- Antes: `dismissedAlerts` era `useState<Set<string>>` em QueuesView — ao recarregar a tela o
-- alerta voltava e nao havia quem dispensou, quando, nem qual era o valor medido.
-- Agora: cada dispensa (e cada "reexibir") vira uma linha imutavel aqui. A tela le a dispensa
-- mais recente por fila/tipo/usuario e so esconde quando a dispensa e do mesmo porte ou pior que
-- o alerta atual — alerta que PIORA volta a aparecer sozinho. Append-only de proposito.
--
-- `profile_id` aponta para `profiles(id)`, e nao para `auth.users(id)`: em `profiles` o id NAO e
-- o id do `auth.users` (o vinculo e `profiles.user_id`). O default e as policies usam
-- `current_profile_id()`, o mesmo criterio de `queue_members`, e o gatilho normaliza quem ainda
-- manda `auth.uid()` no insert, para a tela em uso nao perder a dispensa.

create table if not exists public.queue_alert_dismissals (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.queues(id) on delete cascade,
  alert_type text not null check (alert_type in ('waiting_contacts', 'wait_time', 'messages_pending', 'assignment_rate')),
  kind text not null default 'dismiss' check (kind in ('dismiss', 'restore')),
  severity text not null default 'warning' check (severity in ('warning', 'critical')),
  metric_value numeric,
  threshold_value numeric,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.queue_alert_dismissals is
  'FILA-PER: historico de dispensa/reexibicao de alerta de fila por usuario. Append-only.';

-- O default errado (`auth.uid()`) nao existe em `profiles.id`.
alter table public.queue_alert_dismissals
  alter column profile_id set default public.current_profile_id();

create index if not exists queue_alert_dismissals_latest_idx
  on public.queue_alert_dismissals (queue_id, alert_type, profile_id, created_at desc);

-- Quem ainda envia `auth.uid()` (cliente anterior a esta correcao) tem o valor trocado pelo
-- profile real do usuario logado ANTES do WITH CHECK da policy. Valor de outro usuario nao e
-- tocado: a policy recusa, como deve.
create or replace function public.queue_alert_dismissals_normaliza_profile()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.profile_id is null or new.profile_id = auth.uid() then
    new.profile_id := public.current_profile_id();
  end if;
  return new;
end;
$function$;

drop trigger if exists queue_alert_dismissals_normaliza_profile on public.queue_alert_dismissals;
create trigger queue_alert_dismissals_normaliza_profile
  before insert on public.queue_alert_dismissals
  for each row execute function public.queue_alert_dismissals_normaliza_profile();

alter table public.queue_alert_dismissals enable row level security;

-- Leitura: so o proprio historico.
drop policy if exists queue_alert_dismissals_own_read on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_read on public.queue_alert_dismissals
  for select to authenticated
  using (profile_id = public.current_profile_id());

-- Escrita: em nome proprio e so em fila de que o usuario e membro ativo (admin/supervisor
-- dispensam em nome proprio sem pertencer a fila). Sem policy de UPDATE/DELETE: append-only.
drop policy if exists queue_alert_dismissals_own_insert on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_insert on public.queue_alert_dismissals
  for insert to authenticated
  with check (
    profile_id = public.current_profile_id()
    and (
      public.is_admin_or_supervisor(auth.uid())
      or exists (
        select 1
        from public.queue_members m
        where m.queue_id = queue_alert_dismissals.queue_id
          and m.profile_id = public.current_profile_id()
          and m.is_active
      )
    )
  );

grant select, insert on public.queue_alert_dismissals to authenticated;
