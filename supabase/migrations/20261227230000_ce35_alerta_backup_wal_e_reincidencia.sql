-- 20261227230000_ce35_alerta_backup_wal_e_reincidencia
--
-- Dois defeitos do monitor operacional C-E35 (20261205200000), medidos no banco oficial
-- em 27/12/2026. So CREATE OR REPLACE: assinatura, SECURITY DEFINER, search_path e grants
-- ficam como estavam.
--
-- 1) `ops_health_snapshot` lia `pg_stat_archiver.archived_time`, coluna que nao existe (o nome
--    e `last_archived_time`). O handler de `undefined_column` engolia o erro, entao
--    `minutos_sem_wal` saia sempre nulo e o alerta de backup parado nunca disparava. O
--    `undefined_column` sai do handler: nome de coluna errado tem de falhar alto.
--
-- 2) `ops_alert_check`, no sinal normalizado, marcava o alerta como lido mas mantinha o
--    `dedupe_key`. O indice unico `ux_warroom_alerts_dedupe_key` nao olha `is_read`, entao a
--    reincidencia caia em `on conflict do nothing`: cada sinal so avisava UMA vez na vida.
--    No banco oficial `ops:conexoes` e `ops:conexao_whatsapp` estavam presos assim. A chave
--    agora e solta (mesma convencao de connection-health-check); as linhas presas sao
--    liberadas pela primeira rodada do cron em que o sinal estiver normal.
--
-- Rollback: reaplicar os dois CREATE OR REPLACE da 20261205200000.

set search_path = public;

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
    select max(last_archived_time) into v_ultimo_wal from pg_stat_archiver;
  exception when insufficient_privilege or undefined_table then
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
      -- Sinal normalizado: fecha o alerta e solta a chave para a proxima reincidencia ser um
      -- incidente novo. Vale tambem para o alerta que alguem ja marcou como lido: com a chave
      -- presa, o `on conflict do nothing` acima calaria o sinal para sempre.
      with fechados as (
        update public.warroom_alerts
           set is_read = true,
               dedupe_key = null
         where dedupe_key = v_ok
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
