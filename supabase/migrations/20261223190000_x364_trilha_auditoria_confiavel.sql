-- E031 - trilha de auditoria confiavel e completa
--
-- Rollback (executavel, nesta ordem):
--   drop function if exists public.log_audit_event(text, text, text, jsonb, text);
--   -- (recriar a versao anterior, sem allowlist, a partir de
--   --  20261003272707_reconcile_local_replay_with_canonical.sql)
--   drop trigger if exists trg_audit_admin_profile_access on public.profiles;
--   drop trigger if exists trg_audit_admin_agent_visibility_grants on public.agent_visibility_grants;
--   drop trigger if exists trg_audit_admin_global_settings on public.global_settings;
--   drop trigger if exists trg_audit_admin_ip_whitelist on public.ip_whitelist;
--   drop trigger if exists trg_audit_admin_blocked_ips on public.blocked_ips;
--   drop trigger if exists trg_audit_admin_blocked_countries on public.blocked_countries;
--   drop trigger if exists trg_audit_admin_geo_blocking_settings on public.geo_blocking_settings;
--   drop trigger if exists trg_audit_admin_rate_limit_configs on public.rate_limit_configs;
--   drop function if exists public.audit_admin_change();
--   drop function if exists public.audit_client_actions();
--   delete from public.audit_rate_limits;
--   drop table if exists public.audit_rate_limits;
-- Nenhum dado e apagado: a trilha ja gravada em audit_logs permanece.
--
-- DOIS BURACOS FECHADOS AQUI:
--
-- 1. `log_audit_event` gravava QUALQUER `p_action` de QUALQUER authenticated. Um atendente
--    (ou um script com o JWT dele) podia gravar `login`, `settings_changed`, `unauthorized_access`
--    com o texto que quisesse, contaminando a prova de auditoria -- inclusive a que o suporte
--    cita em disputa. Agora a acao do CLIENTE passa por uma allowlist (as que `src/` e as
--    edges realmente chamam), `details` tem teto de 4 KB, e ha teto de escrita por minuto
--    (60/min por usuario; `login` 1x por dia por usuario) com retorno NEUTRO: a RPC nao
--    estoura nem devolve erro -- so nao grava -- para nao virar oraculo de estado.
--
-- 2. As ACOES ADMINISTRATIVAS de perfil, visibilidade de agente, configuracao global e rede
--    (lista de IPs liberados, IPs/paises bloqueados, modo geografico, limites de requisicao)
--    nao deixavam rastro. Oito gatilhos gravam agora ator, operacao, alvo e SO OS NOMES dos
--    campos alterados -- nunca valor (nem token, nem telefone, nem e-mail).
--
-- CLASSE: replace de funcao + criacao de objetos novos/gatilhos. Nenhum DML em tabela viva,
-- nenhum GRANT/REVOKE de tabela existente, nada que atinja o historico.

-- ---------------------------------------------------------------------------
-- 1) Teto de escrita do cliente (janela de 1 minuto por usuario e acao)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_rate_limits (
  user_id    uuid        not null,
  action     text        not null,
  window_key text        not null,
  hits       integer     not null default 0,
  primary key (user_id, action, window_key)
);

comment on table public.audit_rate_limits is
  'E031: contador de gravacoes da RPC log_audit_event por usuario+acao+janela (minuto, ou dia para login). Uso interno; sem acesso do cliente.';

alter table public.audit_rate_limits enable row level security;
revoke all on table public.audit_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.audit_rate_limits to service_role;

-- ---------------------------------------------------------------------------
-- 2) Allowlist das acoes do cliente
-- ---------------------------------------------------------------------------
-- Fonte: src/lib/audit.ts (AuditAction), src/components/compliance/LGPDComplianceView.tsx,
-- src/lib/errorReporter.ts e as edges que chamam a RPC. Acao nova entra aqui na MESMA PR
-- que passa a chama-la.
create or replace function public.audit_client_actions()
returns text[]
language sql
immutable
set search_path = pg_catalog, public
as $fn$
  select array[
    'login',
    'logout',
    'message_sent',
    'message_received',
    'contact_created',
    'contact_updated',
    'connection_created',
    'connection_deleted',
    'call_started',
    'call_ended',
    'transfer',
    'settings_changed',
    'client_error',
    'searchbox_session',
    'searchbox_cost_guard',
    'searchbox_budget_warning',
    'searchbox_selected',
    'location_sent',
    'unauthorized_access',
    'gdpr_deletion_request'
  ]::text[];
$fn$;

revoke all on function public.audit_client_actions() from public, anon, authenticated, service_role;
grant execute on function public.audit_client_actions() to service_role;

-- ---------------------------------------------------------------------------
-- 3) log_audit_event com allowlist, teto de tamanho e teto de frequencia
-- ---------------------------------------------------------------------------
create or replace function public.log_audit_event(
  p_action text,
  p_entity_type text default null::text,
  p_entity_id text default null::text,
  p_details jsonb default null::jsonb,
  p_user_agent text default null::text
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id        uuid;
  v_entity_id_uuid uuid;
  v_action         text;
  v_window         text;
  v_limite         integer;
  v_hits           integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    return;  -- retorno neutro: sem JWT nao ha ator para atribuir
  end if;

  v_action := lower(btrim(coalesce(p_action, '')));

  -- Acao fora da allowlist NAO grava e NAO reage: gravar qualquer texto deixaria o
  -- cliente forjar prova de auditoria.
  if not (v_action = any (public.audit_client_actions())) then
    return;
  end if;

  -- Teto de tamanho: 4 KB de detalhes e 512 B de user agent. `left` corta, nao estoura.
  p_details := case
    when p_details is null then null
    when octet_length(p_details::text) > 4096 then
      jsonb_build_object('truncated', true, 'original_bytes', octet_length(p_details::text))
    else p_details
  end;

  if p_entity_id is not null and p_entity_id <> '' then
    begin
      v_entity_id_uuid := p_entity_id::uuid;
    exception when invalid_text_representation then
      v_entity_id_uuid := null;
    end;
  end if;

  -- Teto de frequencia: 60 por minuto por usuario+acao; `login` 1 por dia.
  if v_action = 'login' then
    v_window := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
    v_limite := 1;
  else
    v_window := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI');
    v_limite := 60;
  end if;

  insert into public.audit_rate_limits as arl (user_id, action, window_key, hits)
  values (v_user_id, v_action, v_window, 1)
  on conflict (user_id, action, window_key)
    do update set hits = arl.hits + 1
  returning arl.hits into v_hits;

  if v_hits > v_limite then
    return;  -- retorno neutro: acima do teto, simplesmente nao grava
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details, user_agent)
  values (
    v_user_id,
    v_action,
    left(p_entity_type, 120),
    v_entity_id_uuid,
    p_details,
    left(p_user_agent, 512)
  );
end;
$function$;

revoke all on function public.log_audit_event(text, text, text, jsonb, text) from public, anon;
grant execute on function public.log_audit_event(text, text, text, jsonb, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) Gatilhos das 8 tabelas administrativas
-- ---------------------------------------------------------------------------
-- GENERICA de proposito: nao conhece a semantica de cada coluna e por isso grava SO OS
-- NOMES dos campos alterados, nunca os VALORES. Ator: auth.uid() com JWT; sem JWT (cron,
-- edge com service_role, SQL direto) o user_id fica nulo e details.actor_kind diz a origem.
create or replace function public.audit_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_old       jsonb;
  v_new       jsonb;
  v_changed   text[];
  v_watch     text[];
  v_entity_id uuid;
  v_operation text;
  v_details   jsonb;
begin
  v_operation := lower(tg_op);

  v_old := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  v_new := case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) else null end;

  v_entity_id := coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid);

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(e.key order by e.key), '{}'::text[])
      into v_changed
      from jsonb_each(v_new) as e
     where e.key not in ('updated_at', 'created_at')
       and (v_old -> e.key) is distinct from e.value;
  end if;

  -- Em `profiles` a trilha e restrita aos campos de acesso (nome, avatar, bio nao entram).
  if tg_table_name = 'profiles' then
    v_watch := array['is_active', 'access_level', 'max_chats', 'can_download'];
    v_changed := array(select unnest(v_changed) intersect select unnest(v_watch));
  end if;

  if tg_op = 'UPDATE' and coalesce(array_length(v_changed, 1), 0) = 0 then
    return null;
  end if;

  if v_entity_id is null then
    return null;
  end if;

  v_details := jsonb_build_object(
    'operation',      v_operation,
    'actor_kind',     case when auth.uid() is not null then 'jwt' else 'service_role_or_direct_sql' end,
    'actor_app_name', nullif(current_setting('application_name', true), '')
  );

  if v_changed is not null then
    v_details := v_details || jsonb_build_object('changed_fields', to_jsonb(v_changed));
  end if;

  -- Excecao deliberada: a CHAVE (nome) da configuracao e identificador, nao segredo.
  if tg_table_name = 'global_settings' then
    v_details := v_details || jsonb_build_object('key', coalesce(v_new ->> 'key', v_old ->> 'key'));
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, details)
  values (auth.uid(), tg_table_name || '_' || v_operation, tg_table_name, v_entity_id, v_details);

  return null;
end;
$function$;

revoke all on function public.audit_admin_change() from public, anon, authenticated, service_role;

drop trigger if exists trg_audit_admin_profile_access on public.profiles;
create trigger trg_audit_admin_profile_access
after update of is_active, access_level, max_chats, can_download
on public.profiles
for each row
execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_agent_visibility_grants on public.agent_visibility_grants;
create trigger trg_audit_admin_agent_visibility_grants
after insert or update or delete on public.agent_visibility_grants
for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_global_settings on public.global_settings;
create trigger trg_audit_admin_global_settings
after insert or update or delete on public.global_settings
for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_ip_whitelist on public.ip_whitelist;
create trigger trg_audit_admin_ip_whitelist
after insert or update or delete on public.ip_whitelist
for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_blocked_ips on public.blocked_ips;
create trigger trg_audit_admin_blocked_ips
after insert or update or delete on public.blocked_ips
for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_blocked_countries on public.blocked_countries;
create trigger trg_audit_admin_blocked_countries
after insert or update or delete on public.blocked_countries
for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_geo_blocking_settings on public.geo_blocking_settings;
create trigger trg_audit_admin_geo_blocking_settings
after insert or update or delete on public.geo_blocking_settings
for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_rate_limit_configs on public.rate_limit_configs;
create trigger trg_audit_admin_rate_limit_configs
after insert or update or delete on public.rate_limit_configs
for each row execute function public.audit_admin_change();