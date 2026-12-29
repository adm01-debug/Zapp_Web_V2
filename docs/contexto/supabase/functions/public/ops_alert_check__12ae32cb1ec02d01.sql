CREATE OR REPLACE FUNCTION public.ops_alert_check()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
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
$function$
