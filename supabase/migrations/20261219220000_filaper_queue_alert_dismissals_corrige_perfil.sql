-- FILA-PER — `queue_alert_dismissals`: registra a tabela no repositório e
-- conserta a contradição que a deixava inutilizável.
--
-- PARTE 1 (reconciliação). A tabela já existe em produção (`tnnnlkbymytvtqngbbqh`)
-- mas nunca teve migration no repositório — DDL aplicado fora do fluxo de
-- `docs/agentes/banco.md`. O `create table if not exists` abaixo é a cópia do que
-- está ao vivo (conferido em `information_schema.columns` + `pg_constraint` em
-- 18/12/2026) e não altera nada num banco que já a tem.
--
-- PARTE 2 (correção de defeito real). Como estava, NENHUM insert podia dar certo:
--   - `profile_id` é FK para `profiles(id)`, mas o DEFAULT era `auth.uid()`, que é
--     o id do usuário em `auth.users` — nos 11 perfis do banco, ZERO têm
--     `profiles.id = profiles.user_id`, então o default sempre violava a FK;
--   - a policy de INSERT exigia `profile_id = auth.uid()` (mesma confusão) e a de
--     SELECT filtrava por `profile_id = auth.uid()`, que nunca casa;
--   - o segundo ramo da policy de INSERT comparava `queue_members.profile_id =
--     auth.uid()`, e `queue_members.profile_id` também é FK para `profiles(id)`.
-- Resultado medido: `row_count = 0` desde a criação, e a tela caiu de volta no
-- `useState` em memória (o alerta dispensado volta no F5 — é o defeito que a
-- PR #4214 relata). A correção resolve `auth.uid()` → `profiles.id` com o helper
-- que já existe no banco (`public.get_profile_id_for_user`), em vez de comparar
-- identificadores de domínios diferentes.
--
-- Seguro de aplicar: a tabela está vazia, então não há dado a migrar.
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
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.queue_alert_dismissals is
  'FILA-PER: histórico de dispensa/reexibição de alerta de fila, por atendente. Uma linha por evento; a leitura reduz ao evento mais recente de cada par (fila, alert_type).';

-- O default certo: o perfil do usuário da sessão, não o id de `auth.users`.
alter table public.queue_alert_dismissals
  alter column profile_id set default public.get_profile_id_for_user(auth.uid());

create index if not exists queue_alert_dismissals_perfil_fila_idx
  on public.queue_alert_dismissals (profile_id, queue_id, alert_type, created_at desc);

alter table public.queue_alert_dismissals enable row level security;

-- Cada atendente lê só a própria dispensa (é preferência de tela, não dado de gestão).
drop policy if exists queue_alert_dismissals_own_read on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_read
  on public.queue_alert_dismissals
  for select
  to authenticated
  using (profile_id = public.get_profile_id_for_user((select auth.uid())));

-- Escreve só para si, e só em fila da qual participa (admin/supervisor em qualquer uma).
drop policy if exists queue_alert_dismissals_own_insert on public.queue_alert_dismissals;
create policy queue_alert_dismissals_own_insert
  on public.queue_alert_dismissals
  for insert
  to authenticated
  with check (
    profile_id = public.get_profile_id_for_user((select auth.uid()))
    and (
      public.is_admin_or_supervisor((select auth.uid()))
      or exists (
        select 1
        from public.queue_members as m
        where m.queue_id = queue_alert_dismissals.queue_id
          and m.profile_id = public.get_profile_id_for_user((select auth.uid()))
          and m.is_active
      )
    )
  );

grant select, insert on table public.queue_alert_dismissals to authenticated;
