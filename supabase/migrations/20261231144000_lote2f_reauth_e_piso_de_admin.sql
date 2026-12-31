-- =====================================================================
-- Lote 2F do resgate do PR 4718: confirmar identidade em acao sensivel e
-- nunca ficar sem administrador (E032).
-- Tabela nova (reauth_confirmations) com RLS, RPCs novas, piso de admin
-- por gatilho e escrita de papel so por RPC.
-- Desfazer: supabase/voltas/volta-20261231144000_lote2f_reauth_e_piso_de_admin.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

-- E032 -- Confirmar identidade em acoes sensiveis e nunca ficar sem admin.
--
-- Rollback:
--   drop function if exists public.require_recent_reauth(text);
--   drop table if exists public.reauth_confirmations;
--   drop function if exists public.admin_remove_role(uuid);
--   drop function if exists public.admin_set_user_active(uuid, boolean);
--   drop function if exists public.user_roles_guard_admin_floor();
--   drop function if exists public.admin_add_role(uuid, public.app_role);
--   drop policy if exists "Admins can write roles" on public.user_roles;
--   grant insert, update, delete on public.user_roles to authenticated;
--   drop policy if exists "Admins read all roles" on public.user_roles;
--   create policy "Only admins can manage roles" on public.user_roles for all to authenticated
--     using (public.has_role(auth.uid(), 'admin'::public.app_role))
--     with check (public.has_role(auth.uid(), 'admin'::public.app_role));
--   -- admin_set_role: recriar o corpo de 20260925100657_admin_set_role_last_admin_floor.sql
--
-- DOIS BURACOS FECHADOS AQUI:
--
-- 1. ACESSO SEM PROVA DE IDENTIDADE RECENTE. Trocar papel, derrubar sessao,
--    excluir conexao e desativar usuario eram um POST unico: um notebook
--    destravado (ou um XSS curto) virava admin permanente. Agora essas acoes
--    exigem `reauth_confirmations.valid_until > now()` para o usuario, coluna
--    que SO este mesmo usuario escreve (policy de INSERT/UPDATE sem UPDATE
--    aberto: nao da para esticar a propria janela depois de gravar).
--
-- 2. PISO DE ADMIN SEM TRAVA E PODER DE ESCREVER PAPEL DIRETO. O `count(*)`
--    de `admin_set_role` lia um numero que outra transacao podia mudar antes
--    do DELETE (duas remocoes simultaneas de admins distintos zeravam a
--    instalacao), e a policy `FOR ALL` em `user_roles` deixava o cliente
--    apagar o papel pelo UPDATE/DELETE direto, contornando o piso. Agora a
--    escrita de papel e SO por RPC (`admin_add_role`, `admin_remove_role`,
--    `admin_set_role`), com `pg_advisory_xact_lock` antes da contagem e
--    gatilho que recusa qualquer DELETE/UPDATE que zere os administradores.
--
-- CLASSE: replace de funcao + criar/alterar policy + tabela nova + gatilhos.
-- Nenhum DML em tabela viva, nenhum dado historico apagado.

-- ---------------------------------------------------------------------------
-- 1) Prova de identidade recente
-- ---------------------------------------------------------------------------
create table if not exists public.reauth_confirmations (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  confirmed_at timestamptz not null default now(),
  valid_until timestamptz not null,
  method      text not null default 'password',
  created_at  timestamptz not null default now(),
  constraint reauth_confirmations_method_chk check (method in ('password', 'password_mfa')),
  -- Janela nunca vazia: confirmacao sem validade nao serve de prova.
  constraint reauth_confirmations_window_chk check (valid_until > confirmed_at)
);

comment on table public.reauth_confirmations is
  'E032: janela de reautenticacao recente. Escrita so pelo proprio usuario; lida por require_recent_reauth() nas acoes sensiveis.';
comment on column public.reauth_confirmations.valid_until is
  'Fim da janela. O front grava confirmed_at + 10 min; o CHECK impede janela invertida.';

alter table public.reauth_confirmations enable row level security;

drop policy if exists "Cada um le a propria prova" on public.reauth_confirmations;
create policy "Cada um le a propria prova"
  on public.reauth_confirmations for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Cada um grava a propria prova" on public.reauth_confirmations;
create policy "Cada um grava a propria prova"
  on public.reauth_confirmations for insert to authenticated
  with check (user_id = auth.uid());

-- Sem policy de UPDATE: a janela nao pode ser esticada depois de gravada.
-- Uma nova confirmacao entra pelo INSERT ... ON CONFLICT DO UPDATE? nao: sem
-- policy de UPDATE o conflito falha. O caminho e DELETE (do dono) + INSERT, o
-- que so rebaixa a janela, nunca sobe.

drop policy if exists "Cada um apaga a propria prova" on public.reauth_confirmations;
create policy "Cada um apaga a propria prova"
  on public.reauth_confirmations for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.reauth_confirmations from anon;
grant select, insert, delete on public.reauth_confirmations to authenticated;
grant all on public.reauth_confirmations to service_role;

-- `auth.uid()` vive no schema `auth`, que authenticated nao alcanca por padrao
-- nesta instalacao. Sem este grant, todo INSERT/SELECT com `auth.uid()` na
-- policy falha com "permission denied for schema auth" e a reautenticacao
-- nunca poderia ser gravada.
grant usage on schema auth to authenticated, anon, service_role;

-- Janela curta: 10 minutos. Suficiente para terminar a acao, curto demais para
-- um notebook destravado virar admin.
create or replace function public.require_recent_reauth(p_action text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
declare
  v_caller uuid := auth.uid();
begin
  if v_caller is null then
    raise exception 'jwt_session_required';
  end if;

  if not exists (
    select 1
      from public.reauth_confirmations rc
     where rc.user_id = v_caller
       and rc.valid_until > now()
  ) then
    raise exception 'recent_authentication_required'
      using detail = p_action,
            hint = 'confirme_senha_antes_de_continuar';
  end if;
end;
$fn$;

comment on function public.require_recent_reauth(text) is
  'E032: exige reautenticacao recente (reauth_confirmations.valid_until > now()). detail = acao pedida.';

revoke all on function public.require_recent_reauth(text) from public, anon;
grant execute on function public.require_recent_reauth(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Escrita de papel so por RPC e piso de admin serializado
-- ---------------------------------------------------------------------------
-- A policy FOR ALL de 20261113172000 permitia INSERT/UPDATE/DELETE direto em
-- user_roles para qualquer admin -- o piso de admin vivia so dentro da RPC.
drop policy if exists "Only admins can manage roles" on public.user_roles;
drop policy if exists "Admins can write roles" on public.user_roles;

-- O que sobra aqui e SO leitura de admin (`using`), para a aba de usuarios nao
-- ficar em branco. Como as policies permissivas se somam, nenhum `using` desta
-- tabela consegue barrar o INSERT/UPDATE/DELETE -- a escrita de papel e barrada
-- por `REVOKE INSERT, UPDATE, DELETE` (que nao e afetado por policy).
create policy "Admins read all roles"
  on public.user_roles for select to authenticated
  using (public.is_admin(auth.uid()));

revoke insert, update, delete, truncate on public.user_roles from authenticated, anon;

comment on table public.user_roles is
  'E032: escrita somente pelas RPCs admin_add_role/admin_remove_role/admin_set_role (SECURITY DEFINER). authenticated tem apenas SELECT.';

create or replace function public.admin_add_role(_user_id uuid, _role public.app_role)
returns table(out_user_id uuid, out_old_role public.app_role, out_new_role public.app_role)
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
begin
  perform public.require_recent_reauth('admin_add_role');
  return query select * from public.admin_set_role(_user_id, _role);
end;
$fn$;

comment on function public.admin_add_role(uuid, public.app_role) is
  'E032: admin_set_role com prova de identidade recente. Atribuir/alterar papel do painel usa esta.';

revoke all on function public.admin_add_role(uuid, public.app_role) from public, anon;
grant execute on function public.admin_add_role(uuid, public.app_role) to authenticated;

create or replace function public.admin_remove_role(_user_id uuid)
returns table(out_user_id uuid, out_old_role public.app_role, out_new_role public.app_role)
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
begin
  perform public.require_recent_reauth('admin_remove_role');
  -- "Sem papel" = piso minimo 'agent'. A RPC recusa se isso zerar o ultimo admin.
  return query select * from public.admin_set_role(_user_id, 'agent'::public.app_role);
end;
$fn$;

comment on function public.admin_remove_role(uuid) is
  'E032: remover papel = rebaixar para agent, com prova de identidade recente e piso de admin.';

revoke all on function public.admin_remove_role(uuid) from public, anon;
grant execute on function public.admin_remove_role(uuid) to authenticated;

create or replace function public.admin_set_role(_user_id uuid, _role public.app_role)
returns table(out_user_id uuid, out_old_role public.app_role, out_new_role public.app_role)
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
declare
  v_caller uuid := auth.uid();
  v_old    public.app_role;
  v_admin_count int;
begin
  if v_caller is null then
    raise exception 'jwt_session_required'
      using hint = 'admin_set_role exige sessao autenticada; service_role sem JWT nao pode usar esta RPC';
  end if;

  if not public.is_admin(v_caller) then
    raise exception 'admin_required';
  end if;

  if _user_id = v_caller and _role <> 'admin'::public.app_role then
    raise exception 'cannot_demote_self';
  end if;

  -- E032: a trava serializa TODOS os admin_set_role simultaneos. Sem ela duas
  -- remocoes concorrentes leem count(*) = 2 e as duas passam -- instalacao fica
  -- sem administrador. A trava e liberada no fim da transacao.
  perform pg_advisory_xact_lock(hashtext('public.user_roles.admin_floor'));

  select ur.role into v_old from public.user_roles ur where ur.user_id = _user_id limit 1;

  if v_old = 'admin'::public.app_role and _role <> 'admin'::public.app_role then
    select count(*) into v_admin_count
      from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
     where ur.role = 'admin'::public.app_role
       and coalesce(p.is_active, true);
    if v_admin_count <= 1 then
      raise exception 'cannot_demote_last_admin'
        using hint = 'a instalacao precisa de pelo menos 1 administrador ativo';
    end if;
  end if;

  if v_old is null then
    insert into public.user_roles (user_id, role) values (_user_id, _role);
  elsif v_old is distinct from _role then
    update public.user_roles ur set role = _role where ur.user_id = _user_id;
  end if;

  return query select _user_id, v_old, _role;
end;
$fn$;

comment on function public.admin_set_role(uuid, public.app_role) is
  'Troca de papel atomica com piso de admin serializado por pg_advisory_xact_lock (E032).';

-- Ultima linha de defesa: mesmo por SQL direto (service_role, script, futuro
-- caminho esquecido), apagar ou rebaixar o ultimo admin ativo e recusado.
create or replace function public.user_roles_guard_admin_floor()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
declare
  v_admin_count int;
begin
  if old.role <> 'admin'::public.app_role then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE' and new.role = 'admin'::public.app_role then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.user_roles.admin_floor'));

  select count(*) into v_admin_count
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
   where ur.role = 'admin'::public.app_role
     and coalesce(p.is_active, true);

  if v_admin_count <= 1 then
    raise exception 'cannot_demote_last_admin'
      using hint = 'a instalacao precisa de pelo menos 1 administrador ativo';
  end if;

  return coalesce(new, old);
end;
$fn$;

comment on function public.user_roles_guard_admin_floor() is
  'E032: recusa UPDATE/DELETE em user_roles que zeraria os administradores ativos, inclusive por SQL direto.';

drop trigger if exists trg_user_roles_admin_floor on public.user_roles;
create trigger trg_user_roles_admin_floor
  before update or delete on public.user_roles
  for each row
  execute function public.user_roles_guard_admin_floor();

-- ---------------------------------------------------------------------------
-- 3) Acoes sensiveis do painel exigem prova de identidade recente
-- ---------------------------------------------------------------------------
-- Desativar usuario e mudar acesso/dono. O trigger existente
-- (trg_revoke_sessions_on_profile_deactivate) continua revogando sessoes.
-- A prova NAO entra como gatilho em `profiles`: a linha alvo e do OUTRO
-- usuario e `reauth_confirmations` tem a chave do ATOR (o administrador). O
-- painel chama `require_recent_reauth('profiles_sensitive_change')` antes do
-- UPDATE; a RPC `admin_set_user_active` abaixo poe essa checagem no topo para
-- que tambem o SQL direto pela API (PostgREST com o JWT do admin) precise da
-- prova.

-- Desativar/reativar usuario pelo painel: RPC com prova de identidade recente.
-- Preserva tudo o que o UPDATE direto fazia (inclusive a revogacao de sessoes do
-- gatilho trg_revoke_sessions_on_profile_deactivate).
create or replace function public.admin_set_user_active(_user_id uuid, _active boolean)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $fn$
declare
  v_caller uuid := auth.uid();
  v_admin_count int;
begin
  if v_caller is null then
    raise exception 'jwt_session_required';
  end if;

  perform public.require_recent_reauth('admin_set_user_active');

  if not public.is_admin(v_caller) then
    raise exception 'admin_required';
  end if;

  if _user_id = v_caller and not _active then
    raise exception 'cannot_deactivate_self';
  end if;

  if not _active then
    perform pg_advisory_xact_lock(hashtext('public.user_roles.admin_floor'));
    select count(*) into v_admin_count
      from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
     where ur.role = 'admin'::public.app_role
       and coalesce(p.is_active, true)
       and ur.user_id <> _user_id;
    if exists (select 1 from public.user_roles ur where ur.user_id = _user_id and ur.role = 'admin'::public.app_role)
       and v_admin_count = 0 then
      raise exception 'cannot_demote_last_admin'
        using hint = 'a instalacao precisa de pelo menos 1 administrador ativo';
    end if;
  end if;

  update public.profiles p set is_active = _active where p.id = _user_id;
end;
$fn$;

comment on function public.admin_set_user_active(uuid, boolean) is
  'E032: ativar/desativar usuario com prova de identidade recente e piso de admin ativo.';

revoke all on function public.admin_set_user_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Pos-condicoes
-- ---------------------------------------------------------------------------
do $pos$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_user_roles_admin_floor') then
    raise exception 'pos: gatilho trg_user_roles_admin_floor ausente';
  end if;
  if not exists (
    select 1 from pg_proc where proname = 'require_recent_reauth'
  ) then
    raise exception 'pos: require_recent_reauth ausente';
  end if;
  if has_table_privilege('anon', 'public.reauth_confirmations', 'SELECT') then
    raise exception 'pos: anon ainda le reauth_confirmations';
  end if;
  if has_table_privilege('authenticated', 'public.user_roles', 'INSERT')
     or has_table_privilege('authenticated', 'public.user_roles', 'UPDATE')
     or has_table_privilege('authenticated', 'public.user_roles', 'DELETE') then
    raise exception 'pos: authenticated ainda escreve direto em user_roles';
  end if;
end;
$pos$;

COMMIT;
