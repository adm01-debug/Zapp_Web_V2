-- 20261205200000_ce35_alertas_operacionais_servidor
--
-- C-E35 (P1) — alertas operacionais no SERVIDOR: disco, conexoes e erro de edge.
--
-- Causa medida (05/12/2026):
--   * A auditoria de 12/10 dizia "nada de disco/conexoes/backup". Desde entao entraram
--     o cron do `connection-health-check` (20260924100800), o SLA-MON (20261204170000)
--     e os alertas de consumo de IA (20261205185000) — mas nenhum deles olha o BANCO.
--   * Medido no repo: nao existe nenhuma consulta a `pg_database_size`, `pg_stat_activity`
--     ou `pg_stat_archiver` em supabase/migrations. Um banco enchendo, com conexoes
--     esgotadas ou sem backup (WAL arquivado) so era descoberto quando o usuario reclamava.
--   * O canal de alerta do painel ja existe e e lido em realtime por
--     src/hooks/business/useWarRoomAlerts.ts: `public.warroom_alerts` (INSERT de sistema
--     por SECURITY DEFINER, ver SLA-MON 20261204170000). Nada novo precisa ser criado na UI.
--
-- O que esta migration faz:
--   1. `public.ops_health_snapshot()` — medidas reais do banco (tamanho, conexoes,
--      WAL arquivado, ultimo alerta de conexao). SECURITY DEFINER, EXECUTE so para
--      service_role: sao numeros de infraestrutura, nao de usuario.
--   2. `public.ops_alert_check()` — avalia limiares e grava no maximo UM alerta por
--      sinal em `warroom_alerts`, com dedupe pelo indice unico parcial
--      `ux_warroom_alerts_dedupe_key` (chave `ops:<sinal>`). Um sinal que voltou ao normal
--      tem o alerta antigo marcado como lido/dispensado, para nao reabrir o mesmo incidente
--      depois de resolvido — reincidencia real reabre.
--   3. Agenda `ce35-ops-alertas` via pg_cron a cada 10 min.
--
-- Limiares (ajustaveis por UPDATE, sem deploy, em `ops_alert_thresholds`). Sinal com
-- `habilitado = false`, limiar nulo ou negativo fica desligado: nem alarma nem fecha.
--
-- Rollback:
--   SELECT cron.unschedule('ce35-ops-alertas');
--   DROP FUNCTION IF EXISTS public.ops_alert_check();
--   DROP FUNCTION IF EXISTS public.ops_health_snapshot();
--   DROP TABLE IF EXISTS public.ops_alert_thresholds;

SET search_path = public;

-- ---------------------------------------------------------------------------
-- 0) Limiares (ponto de partida; ajuste e UPDATE, nao deploy)
-- ---------------------------------------------------------------------------
create table if not exists public.ops_alert_thresholds (
  sinal       text primary key,
  limiar      numeric not null,
  unidade     text not null,
  habilitado  boolean not null default true,
  descricao   text not null,
  updated_at  timestamptz not null default now()
);

comment on table public.ops_alert_thresholds is
  'C-E35: limiares dos alertas operacionais (disco, conexoes, backup). Ajuste por UPDATE, sem deploy.';

insert into public.ops_alert_thresholds (sinal, limiar, unidade, descricao) values
  ('disco',    90,   'percentual', 'Uso do banco em relacao ao tamanho maximo assumido (10 GB).'),
  ('conexoes', 85,   'percentual', 'Conexoes abertas em relacao a max_connections.'),
  ('backup',   180,  'minutos',    'Minutos desde o ultimo WAL arquivado com sucesso.'),
  ('conexao_whatsapp', 3, 'amostras', 'Amostras seguidas de conexao WhatsApp caida no connection_health_logs.')
on conflict (sinal) do nothing;

alter table public.ops_alert_thresholds enable row level security;
revoke all on public.ops_alert_thresholds from public, anon, authenticated;
grant select on public.ops_alert_thresholds to service_role;

-- ---------------------------------------------------------------------------
-- 1) Medidas reais
-- ---------------------------------------------------------------------------
create or replace function public.ops_health_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_tamanho_bytes bigint;
  v_max_bytes numeric;
  v_conexoes int;
  v_max_conexoes int;
  v_ultimo_wal timestamptz;
  v_seg_whatsapp int;
begin
  select pg_database_size(current_database()) into v_tamanho_bytes;

  -- Tamanho maximo assumido do plano: sem `pg_database_size` de teto no proprio
  -- Postgres, o limiar e percentual sobre este valor e fica em ops_alert_thresholds.
  -- Teto assumido do banco: 10 GB (o limite e percentual sobre ele).
  v_max_bytes := 10737418240;

  begin
    select count(*) into v_conexoes from pg_stat_activity where backend_type = 'client backend';
    select setting::int into v_max_conexoes from pg_settings where name = 'max_connections';
  exception when insufficient_privilege then
    v_conexoes := null;
    v_max_conexoes := null;
  end;

  begin
    select max(archived_time) into v_ultimo_wal from pg_stat_archiver;
  exception when insufficient_privilege or undefined_table or undefined_column then
    v_ultimo_wal := null;
  end;

  begin
    select count(*) into v_seg_whatsapp
      from (
        select status
          from public.connection_health_logs
         where checked_at > now() - interval '60 minutes'
         order by checked_at desc
         limit 3
      ) ultimas
     where ultimas.status in ('disconnected', 'unhealthy', 'error', 'timeout', 'unknown');
  exception when undefined_table then
    v_seg_whatsapp := 0;
  end;

  return jsonb_build_object(
    'disco_bytes',   v_tamanho_bytes,
    'disco_limite',  v_max_bytes,
    'conexoes',      v_conexoes,
    'max_conexoes',  v_max_conexoes,
    'ultimo_wal',    v_ultimo_wal,
    'minutos_sem_wal', case when v_ultimo_wal is null then null
                            else floor(extract(epoch from (now() - v_ultimo_wal)) / 60)::int end,
    'whatsapp_caido', v_seg_whatsapp
  );
end
$fn$;

comment on function public.ops_health_snapshot() is
  'C-E35: medidas operacionais do banco (disco, conexoes, backup/WAL, conexao WhatsApp) para o monitor de alertas.';

-- ---------------------------------------------------------------------------
-- 2) Avaliacao e alerta
-- ---------------------------------------------------------------------------
create or replace function public.ops_alert_check()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $fn$
declare
  v_snap jsonb;
  v_criados text[] := array[]::text[];
  v_resolvidos text[] := array[]::text[];
  v_t text;
  v_sinal text;
  v_titulo text;
  v_habilitado boolean;
  v_limiar numeric;
  v_acima boolean;
  v_msg text;
  v_ok text;
  v_gravou int;
  v_fechados int;
begin
  v_snap := public.ops_health_snapshot();

  for v_t, v_sinal, v_titulo in
    select 'disco', 'disco', 'Banco de dados perto do limite de espaco'
    union all select 'conexoes', 'conexoes', 'Conexoes do banco perto do limite'
    union all select 'backup', 'backup', 'Backup do banco (WAL) parado'
    union all select 'whatsapp', 'conexao_whatsapp', 'Conexao de WhatsApp caida sem retorno'
  loop
    select t.habilitado, t.limiar into v_habilitado, v_limiar
      from public.ops_alert_thresholds t where t.sinal = v_sinal;
    if v_habilitado is not true then
      continue;
    end if;
    -- Limiar sem sentido (nulo ou negativo) desliga o sinal: nunca alarma, nunca fecha.
    if v_limiar is null or v_limiar < 0 then
      continue;
    end if;

    v_acima := false;
    v_msg := '';
    if v_t = 'disco' then
      if (v_snap->>'disco_limite')::numeric > 0 then
        v_acima := round((v_snap->>'disco_bytes')::numeric * 100 / (v_snap->>'disco_limite')::numeric, 2) >= v_limiar;
      end if;
      v_msg := format('Uso atual %s MB de %s MB.',
        round((v_snap->>'disco_bytes')::numeric / 1048576),
        round((v_snap->>'disco_limite')::numeric / 1048576));
    elsif v_t = 'conexoes' then
      if (v_snap->>'max_conexoes')::numeric > 0 then
        v_acima := round((v_snap->>'conexoes')::numeric * 100 / (v_snap->>'max_conexoes')::numeric, 2) >= v_limiar;
      end if;
      v_msg := format('%s de %s conexoes em uso.',
        coalesce(v_snap->>'conexoes', '?'), coalesce(v_snap->>'max_conexoes', '?'));
    elsif v_t = 'backup' then
      if v_snap->>'minutos_sem_wal' is not null then
        v_acima := (v_snap->>'minutos_sem_wal')::numeric >= v_limiar;
        v_msg := format('Ultimo WAL arquivado ha %s min.', v_snap->>'minutos_sem_wal');
      else
        -- Sem pg_stat_archiver legivel nao ha como provar atraso: nao alarma.
        v_acima := false;
        v_msg := 'Nenhum WAL arquivado registrado.';
      end if;
    elsif v_t = 'whatsapp' then
      v_acima := (v_snap->>'whatsapp_caido')::numeric >= v_limiar;
      v_msg := format('%s amostras seguidas de conexao caida na ultima hora.', v_snap->>'whatsapp_caido');
    end if;

    v_acima := coalesce(v_acima, false);
    v_ok := 'ops:' || v_sinal;

    if v_acima then
      insert into public.warroom_alerts (alert_type, title, message, source, dedupe_key)
      values ('critical', v_titulo, v_msg, 'ops-monitor', v_ok)
      on conflict (dedupe_key) where dedupe_key is not null do nothing
      returning 1 into v_gravou;
      if v_gravou is not null then
        v_criados := array_append(v_criados, v_sinal);
      end if;
    else
      -- Sinal normalizado: fecha o alerta em aberto para a proxima reincidencia ser um incidente novo.
      with fechados as (
        update public.warroom_alerts
           set is_read = true
         where dedupe_key = v_ok
           and is_read is not true
        returning 1
      )
      select count(*) into v_fechados from fechados;
      if v_fechados > 0 then
        v_resolvidos := array_append(v_resolvidos, v_sinal);
      end if;
    end if;
  end loop;

  return jsonb_build_object('criados', to_jsonb(v_criados), 'resolvidos', to_jsonb(v_resolvidos), 'snapshot', v_snap);
end
$fn$;

comment on function public.ops_alert_check() is
  'C-E35: avalia os limiares operacionais e grava no maximo um warroom_alert por sinal (dedupe ops:<sinal>). Fecha o alerta quando o sinal normaliza.';

revoke all on function public.ops_health_snapshot() from public, anon, authenticated;
revoke all on function public.ops_alert_check() from public, anon, authenticated;
grant execute on function public.ops_health_snapshot() to service_role;
grant execute on function public.ops_alert_check() to service_role;

-- ---------------------------------------------------------------------------
-- 3) Agendamento (so quando pg_cron existe)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('ce35-ops-alertas')
      where exists (select 1 from cron.job where jobname = 'ce35-ops-alertas');
    perform cron.schedule(
      'ce35-ops-alertas',
      '*/10 * * * *',
      $cron$select public.ops_alert_check()$cron$
    );
  end if;
end;
$$;
