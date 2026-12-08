CREATE OR REPLACE FUNCTION public.ops_health_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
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
$function$
