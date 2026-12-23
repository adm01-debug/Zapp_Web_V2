-- Declara `queue_alert_dismissals`, que existe no banco e nao tinha migration.
--
-- Causa: a tabela foi criada direto no banco, fora do fluxo de migration. Medido
-- hoje: `SELECT version FROM supabase_migrations.schema_migrations, LATERAL
-- unnest(statements) s WHERE s LIKE '%queue_alert_dismissals%'` devolve zero
-- linhas, e `grep -rn queue_alert_dismissals supabase/migrations/*.sql` tambem.
-- O catalogo regenerado pelo types-sync a traz, e por isso o guard
-- `scripts/ci/db-inventory-doc.unit.mjs` reprovava a PR de sincronizacao: a
-- tabela esta no banco e nao podia entrar no inventario, porque nenhuma
-- migration prova que ela existe.
--
-- Esta migration nao cria nada novo em producao: cada statement e idempotente e
-- reproduz o estado ja medido (9 colunas, PK, 2 FKs, 3 CHECKs, 2 indices, RLS
-- ligado com 2 policies e os grants de `authenticated`, `service_role` e
-- `zapp_agente_leitura`). O apply e no-op; o valor esta em o repositorio passar
-- a declarar o que o banco tem, para o replay local e o contrato do banco
-- pararem de divergir.
--
-- rollback: nenhum. A tabela ja existia antes desta migration e guarda a
-- dispensa de alerta de fila por usuario; um `drop table` apagaria dado de
-- producao. Para desfazer, remova apenas o registro do ledger.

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
);

create index if not exists queue_alert_dismissals_latest_idx
  on public.queue_alert_dismissals using btree (queue_id, alert_type, profile_id, created_at desc);

alter table public.queue_alert_dismissals enable row level security;

do $$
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
$$;

do $$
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
$$;

grant select, insert, update, delete on public.queue_alert_dismissals to authenticated;
grant select, insert, update, delete, truncate, references, trigger on public.queue_alert_dismissals to service_role;
-- `zapp_agente_leitura` tambem nasceu fora das migrations: ele existe no banco
-- oficial, mas nao no replay local (nenhuma migration do repositorio o cria).
-- O grant fica condicional para o replay nao quebrar por falta de um role que
-- so existe em producao.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'zapp_agente_leitura') then
    execute 'grant select on public.queue_alert_dismissals to zapp_agente_leitura';
  end if;
end;
$$;
