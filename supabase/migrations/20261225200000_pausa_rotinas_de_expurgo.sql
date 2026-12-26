-- Pausa rotinas de expurgo: os registros passam a ser guardados (ordem do dono, 25/12/2026).
-- Idempotente; nao apaga nada e nao muda tabela. Onde o job ou a extensao nao existem, nao faz nada.
--
-- Como religar um agendamento:
--   select cron.alter_job(jobid, active := true) from cron.job where jobname = '<nome>';
-- Como religar o trecho removido de uma rotina (ela continua rodando, so deixou de apagar):
--   reaplicar o CREATE OR REPLACE FUNCTION mais recente dela nas migrations anteriores a esta.

do $pausa$
declare
  nome text;
  alvo record;
begin
  if to_regclass('cron.job') is null
     or to_regprocedure('cron.alter_job(bigint,text,text,text,text,boolean)') is null then
    return;
  end if;
  foreach nome in array array[
    'crm-sync-outbox-cleanup',
    'lgpd-purge-talkx-dados',
    'lgpd-purge-voice-logs',
    'login-attempts-retention-90d',
    'purge-qr-attempts',
    'reconnection-logs-retention-30d',
    'search-events-retention',
    'voice-changer-tmp-purge'
  ] loop
    for alvo in execute 'select jobid from cron.job where jobname = $1' using nome loop
      perform cron.alter_job(alvo.jobid, active := false);
    end loop;
  end loop;
end
$pausa$;

-- Rotinas que fazem trabalho do sistema e tambem apagavam: troca somente o comando que apaga,
-- preservando o restante da definicao em vigor (dono, permissoes e search_path inclusos).
do $rotinas$
declare
  r record;
  alvo regprocedure;
  def text;
begin
  for r in
    select * from (values
      ('public.trigger_talkx_engine_tick()',
       'perform\s+?public\.purge_talkx_expired_data\(\d+?\);',
       'PERFORM 1 WHERE false;',
       'perform\s+public\.purge_talkx_expired_data\('),
      ('public.trigger_talkx_engine_tick()',
       'v_purge_url\s*?:=\s*?regexp_replace\(.*?;',
       'v_purge_url := NULL;',
       'v_purge_url\s*:=\s*regexp_replace')
    ) as t(assinatura, comando, troca, conferencia)
  loop
    alvo := to_regprocedure(r.assinatura);
    continue when alvo is null;
    def := pg_get_functiondef(alvo);
    if def ~* r.comando then
      execute regexp_replace(def, r.comando, r.troca, 'gi');
    end if;
    if pg_get_functiondef(alvo) ~* r.conferencia then
      raise exception 'pausa de expurgo nao aplicada em %', r.assinatura;
    end if;
  end loop;
end
$rotinas$;
