-- E021 -- falha de autenticacao do webhook da Evolution vira evento, serie e alerta.
-- Rollback (na ordem):
--   drop function if exists public.webhook_auth_event_register(text, text, text, text);
--   drop function if exists public.webhook_auth_event_series(integer);
--   drop function if exists public.webhook_auth_alert_check();
--   drop function if exists public.webhook_auth_event_prune();
--   delete from public.ops_alert_thresholds where sinal = 'webhook_auth_falhas';
--   drop table if exists public.webhook_auth_events;
--
-- Contexto: o 401 de `evolution-webhook` so fazia `console.warn`. Sem evento nao
-- havia contagem, serie nem alerta -- e uma instancia com credencial errada
-- ficava horas sem receber mensagem sem ninguem saber.
--
-- Classe: aditiva. Tabela nova, funcoes novas e uma linha nova em
-- `ops_alert_thresholds`. Nada e renomeado, removido ou reescrito do que ja existe.
--
-- Privacidade: a tabela guarda instancia, motivo, forma do payload e horario.
-- NUNCA o corpo da requisicao, o token apresentado ou o token esperado.
--
-- Nada e pausado automaticamente: o endpoint e publico e qualquer um pode forjar
-- falhas de credencial. Alarme nao pode virar botao remoto de desligar envio.

-- ---------------------------------------------------------------------------
-- 1) Eventos
-- ---------------------------------------------------------------------------
create table if not exists public.webhook_auth_events (
  id           bigserial primary key,
  instance_name text,
  -- Divergencia de credencial: 'hmac-invalido' | 'token-ausente' |
  -- 'token-divergente' | 'token-instancia-ausente'.
  motivo       text not null,
  -- Forma do payload recebido ('go' | 'v2' | 'desconhecida'), sem o conteudo.
  shape        text,
  created_at   timestamptz not null default now(),
  constraint webhook_auth_events_motivo_check check (motivo in (
    'hmac-invalido', 'token-ausente', 'token-divergente', 'token-instancia-ausente'
  )),
  constraint webhook_auth_events_instance_len check (instance_name is null or length(instance_name) <= 120)
);

comment on table public.webhook_auth_events is
  'E021: cada rejeicao de credencial do evolution-webhook. Sem corpo, sem token. Expurgo de 30 dias.';

create index if not exists ix_webhook_auth_events_created_at
  on public.webhook_auth_events (created_at desc);
create index if not exists ix_webhook_auth_events_instancia_created
  on public.webhook_auth_events (instance_name, created_at desc);

alter table public.webhook_auth_events enable row level security;
-- Sem policy: so as RPC security definer e o service_role leem/escrevem.
revoke all on public.webhook_auth_events from public, anon, authenticated;
grant select, insert, delete on public.webhook_auth_events to service_role;
grant usage, select on sequence public.webhook_auth_events_id_seq to service_role;

-- ---------------------------------------------------------------------------
-- 2) Limiar (ajustavel por UPDATE, sem deploy)
-- ---------------------------------------------------------------------------
insert into public.ops_alert_thresholds (sinal, limiar, unidade, descricao) values
  ('webhook_auth_falhas', 10, 'ocorrencias/minuto',
   'E021: rejeicoes de credencial do evolution-webhook por instancia em 60 s antes de abrir alerta.')
on conflict (sinal) do nothing;

-- ---------------------------------------------------------------------------
-- 3) Registro (service_role) -- best-effort no chamador; o 401 nunca depende disto.
-- ---------------------------------------------------------------------------
create or replace function public.webhook_auth_event_register(
  p_instance_name text,
  p_motivo        text,
  p_shape         text default null
) returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_id        uuid := gen_random_uuid();
  v_instance  text := nullif(btrim(coalesce(p_instance_name, '')), '');
  v_limite    numeric := 60;
begin
  if p_motivo is null or p_motivo not in (
    'hmac-invalido', 'token-ausente', 'token-divergente', 'token-instancia-ausente'
  ) then
    raise exception 'motivo invalido' using errcode = '22023';
  end if;

  -- Antiabuso: o endpoint e publico. Cada instancia aceita no maximo `v_limite`
  -- linhas por minuto; acima disso a gravacao e descartada em silencio (o 401
  -- continua igual). Instancia desconhecida usa a chave '' (sem nome).
  select coalesce(limiar, 60) into v_limite
    from public.ops_alert_thresholds where sinal = 'webhook_auth_falhas';
  v_limite := greatest(60, coalesce(v_limite, 60) * 6);

  if (
    select count(*) from public.webhook_auth_events e
     where e.created_at > now() - interval '1 minute'
       and e.instance_name is not distinct from left(v_instance, 120)
  ) >= v_limite then
    return null;
  end if;

  insert into public.webhook_auth_events (instance_name, motivo, shape)
  values (left(v_instance, 120), p_motivo, left(nullif(btrim(coalesce(p_shape, '')), ''), 20))
  returning id into v_id;

  return v_id;
end
$fn$;

comment on function public.webhook_auth_event_register(text, text, text) is
  'E021: grava uma rejeicao de credencial do webhook (instancia, motivo, forma do payload). Sem corpo e sem token. Descartada acima do teto por instancia/minuto.';

revoke all on function public.webhook_auth_event_register(text, text, text) from public, anon, authenticated;
grant execute on function public.webhook_auth_event_register(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Alertas (limiar por instancia, dedupe por instancia+janela)
-- ---------------------------------------------------------------------------
create or replace function public.webhook_auth_alert_check()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_limiar  numeric;
  v_janela  text;
  v_criados text[] := array[]::text[];
  r         record;
  v_chave   text;
  v_gravou  int;
begin
  select limiar into v_limiar from public.ops_alert_thresholds
   where sinal = 'webhook_auth_falhas' and habilitado is true;

  if v_limiar is null or v_limiar <= 0 then
    return jsonb_build_object('criados', to_jsonb(v_criados), 'motivo', 'limiar-desabilitado');
  end if;

  -- Janela de 10 minutos alinhada (mm truncado): o mesmo incidente na mesma
  -- janela cai no mesmo dedupe_key e nao cria segundo alerta.
  v_janela := to_char(date_trunc('hour', now()) + (floor(extract(minute from now()) / 10) * interval '10 minutes'), 'YYYYMMDDHH24MI');

  for r in
    select coalesce(instance_name, '') as instancia, count(*) as total
      from public.webhook_auth_events
     where created_at > now() - interval '60 seconds'
     group by 1
    having count(*) >= v_limiar
  loop
    v_chave := 'webhook-auth:' || v_janela || ':' || coalesce(nullif(r.instancia, ''), '(sem-instancia)');
    if exists (select 1 from public.warroom_alerts w where w.dedupe_key = v_chave) then
      continue;
    end if;
    insert into public.warroom_alerts (alert_type, title, message, source, dedupe_key)
    values (
      'critical',
      'Falha de credencial no webhook WhatsApp',
      format('%s requisicoes rejeitadas em 60 s na instancia %s. Mensagens podem estar sem chegar; confira o token/HMAC da instancia.',
             r.total, coalesce(nullif(r.instancia, ''), '(sem instancia no payload)')),
      'webhook-auth-monitor',
      v_chave
    )
    on conflict (dedupe_key) where dedupe_key is not null do nothing
    returning 1 into v_gravou;
    if v_gravou is not null then
      v_criados := array_append(v_criados, coalesce(nullif(r.instancia, ''), '(sem-instancia)'));
    end if;
  end loop;

  return jsonb_build_object('criados', to_jsonb(v_criados), 'janela', v_janela, 'limiar', v_limiar);
end
$fn$;

comment on function public.webhook_auth_alert_check() is
  'E021: acima do limiar de rejeicoes por instancia em 60 s grava um warroom_alert por instancia e janela de 10 min. Nunca pausa a instancia.';

revoke all on function public.webhook_auth_alert_check() from public, anon, authenticated;
grant execute on function public.webhook_auth_alert_check() to service_role;

-- ---------------------------------------------------------------------------
-- 5) Expurgo (30 dias) -- chamado pelo job, nunca pelo webhook.
-- ---------------------------------------------------------------------------
create or replace function public.webhook_auth_event_prune()
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_removidos integer;
begin
  with apagados as (
    delete from public.webhook_auth_events
     where created_at < now() - interval '30 days'
    returning 1
  )
  select count(*) into v_removidos from apagados;
  return v_removidos;
end
$fn$;

comment on function public.webhook_auth_event_prune() is
  'E021: remove eventos de falha de credencial com mais de 30 dias.';

revoke all on function public.webhook_auth_event_prune() from public, anon, authenticated;
grant execute on function public.webhook_auth_event_prune() to service_role;

-- ---------------------------------------------------------------------------
-- 6) Series 24 h / 7 d (admin/supervisor)
-- ---------------------------------------------------------------------------
create or replace function public.webhook_auth_event_series(p_horas integer default 24)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_horas integer := greatest(1, least(coalesce(p_horas, 24), 720));
begin
  if not (public.has_role(auth.uid(), 'admin')
          or public.has_role(auth.uid(), 'supervisor')
          or public.is_admin_or_supervisor(auth.uid())) then
    raise exception 'acesso negado' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'horas', v_horas,
    'total', (select count(*) from public.webhook_auth_events
               where created_at > now() - make_interval(hours => v_horas)),
    -- Bucket de hora: serie do grafico (24 h por padrao, 168 h para 7 dias).
    'por_hora', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', b.bucket, 'total', b.total) order by b.bucket)
        from (
          select date_trunc('hour', created_at) as bucket, count(*) as total
            from public.webhook_auth_events
           where created_at > now() - make_interval(hours => v_horas)
           group by 1
        ) b
    ), '[]'::jsonb),
    'por_motivo', coalesce((
      select jsonb_agg(jsonb_build_object('motivo', m.motivo, 'total', m.total) order by m.total desc)
        from (
          select motivo, count(*) as total
            from public.webhook_auth_events
           where created_at > now() - make_interval(hours => v_horas)
           group by 1
        ) m
    ), '[]'::jsonb),
    'por_instancia', coalesce((
      select jsonb_agg(jsonb_build_object('instancia', i.instancia, 'total', i.total) order by i.total desc)
        from (
          select coalesce(instance_name, '') as instancia, count(*) as total
            from public.webhook_auth_events
           where created_at > now() - make_interval(hours => v_horas)
           group by 1
        ) i
    ), '[]'::jsonb),
    'limiar', (select limiar from public.ops_alert_thresholds where sinal = 'webhook_auth_falhas')
  );
end
$fn$;

comment on function public.webhook_auth_event_series(integer) is
  'E021: serie de rejeicoes de credencial do webhook (24 h / 7 d), por hora, motivo e instancia. Somente admin/supervisor.';

revoke all on function public.webhook_auth_event_series(integer) from public, anon;
grant execute on function public.webhook_auth_event_series(integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Agendamento do expurgo e do alerta (so quando pg_cron existe)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('webhook_auth_alert_check', '* * * * *',
      'select public.webhook_auth_alert_check();');
    perform cron.schedule('webhook_auth_event_prune', '30 4 * * *',
      'select public.webhook_auth_event_prune();');
  end if;
exception when others then
  -- Ambiente sem cron ou sem permissao: as funcoes continuam chamaveis manualmente.
  raise notice 'E021: agendamento indisponivel (%)', sqlerrm;
end
$$;
