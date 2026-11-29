-- Fixture mínima do teste de rollback N-102: SÓ andaime pré-N-102 (o que a base
-- versionada pressupõe). Nenhuma instrução N-102 vem daqui: o up da série é o objeto
-- git a83eeb02af e o up/rollback da fatia é o arquivo real do diff.
create schema if not exists auth;
-- Papéis citados pelos GRANTs/REVOKEs da base versionada.
create role anon nologin;
create role authenticated nologin;
create or replace function auth.uid() returns uuid language sql as $function$ select null::uuid $function$;
create or replace function auth.role() returns text language sql as $function$ select 'service_role'::text $function$;

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  is_active boolean not null default true
);
create or replace function public.is_admin_or_supervisor(p_profile_id uuid) returns boolean
  language sql as $function$ select true $function$;
create or replace function public.is_valid_talkx_schedule_timezone(p_tz text) returns boolean
  language sql as $function$ select true $function$;

-- Estado ANTES da série N-102: talkx_campaigns sem send_weekdays/respect_dnd.
create table public.talkx_campaigns (
  id uuid primary key default gen_random_uuid(),
  revision bigint not null default 0,
  updated_at timestamptz not null default now(),
  created_by uuid,
  name text
);
create table public.talkx_campaign_events (
  campaign_id uuid, event_type text, actor_profile_id uuid, message text
);
create table public.whatsapp_connections (id uuid primary key default gen_random_uuid());

create table public.talkx_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);
