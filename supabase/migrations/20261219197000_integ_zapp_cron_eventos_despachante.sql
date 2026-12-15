-- 20261219197000_integ_zapp_cron_eventos_despachante
-- Agenda o `eventos-despachante` no pg_cron: sem este job nada esvazia a outbox do
-- barramento (kit promo-tarefas; tabelas e RPCs vem de 20261215021000_promo_eventos).
--
-- Segredo: o despachante autentica por `x-cron-secret` comparado ao env
-- `PROMO_EVENTOS_CRON_SECRET` da propria Edge
-- (supabase/functions/_shared/promo-tarefas/eventos.ts). O valor NUNCA entra no
-- arquivo nem em `cron.job.command`: e gerado aqui e guardado no Vault
-- (`eventos_despachante_cron_secret`), como ja faz
-- 20261204220000_auto_close_cron_gateway_headers.sql.
--
-- Gateway: `eventos-despachante` esta no config.toml com verify_jwt = false, mas o
-- gateway do Supabase so libera chamada sem Authorization quando a funcao e
-- `--no-verify-jwt` no deploy; para nao depender disso o POST leva os mesmos headers
-- de gateway que o cron do auto-close usa ('apikey' + 'Authorization: Bearer' da
-- anon key lida do Vault em 'zapp_anon_key'). A autorizacao real continua sendo o
-- x-cron-secret, verificado dentro da edge.
--
-- Sem pg_cron/pg_net (banco descartavel de teste) ou sem a anon key no Vault: so
-- avisa e nao agenda. Nao falha: falhar aqui derruba o replay de migrations inteiro.
--
-- DEPOIS DE APLICAR, do lado do dono:
--   1. publicar a edge `eventos-despachante`;
--   2. gravar em `PROMO_EVENTOS_CRON_SECRET` (secret da Edge) o MESMO valor de
--      vault.secrets 'eventos_despachante_cron_secret'
--      (select decrypted_secret from vault.decrypted_secrets where name = 'eventos_despachante_cron_secret').
-- Sem o passo 2 o job roda e toma 401 a cada minuto.
--
-- Idempotente: o segredo e criado com ON CONFLICT DO NOTHING no Vault (INSERT que ja
-- existe nao e sobrescrito) e o agendamento passa por `cron.unschedule` antes de recriar.
--
-- rollback: select cron.unschedule('eventos-despachante-1min');

do $cron$
declare
  v_jobid   bigint;
  v_segredo text;
  v_anon    text;
begin
  if to_regnamespace('cron') is null or to_regnamespace('net') is null then
    raise notice 'pg_cron/pg_net ausentes: cron do eventos-despachante nao agendado';
    return;
  end if;

  if to_regclass('public.outbox_entregas') is null then
    raise notice 'malha de eventos do kit ausente: cron do eventos-despachante nao agendado';
    return;
  end if;

  select decrypted_secret into v_anon
  from vault.decrypted_secrets where name = 'zapp_anon_key' limit 1;

  -- Sem a anon key o POST levaria 401 do gateway. Nao da para exigir aqui: o
  -- banco descartavel do `db-guard` nao tem `zapp_anon_key` e a migration
  -- reprovaria o replay de TODAS as migrations. Avisa e nao agenda; o dono
  -- grava o segredo e reaplica.
  if v_anon is null then
    raise notice 'vault.secrets.zapp_anon_key ausente: cron do eventos-despachante nao agendado (grave o segredo e reaplique)';
    return;
  end if;

  select decrypted_secret into v_segredo
  from vault.decrypted_secrets where name = 'eventos_despachante_cron_secret' limit 1;

  if v_segredo is null then
    begin
      perform vault.create_secret(
        encode(gen_random_bytes(32), 'hex'),
        'eventos_despachante_cron_secret',
        'Cron do barramento de eventos: x-cron-secret do eventos-despachante (igual a PROMO_EVENTOS_CRON_SECRET da Edge)'
      );
    exception when others then
      raise notice 'vault.create_secret falhou (%): cron do eventos-despachante nao agendado', sqlerrm;
      return;
    end;

    select decrypted_secret into v_segredo
    from vault.decrypted_secrets where name = 'eventos_despachante_cron_secret' limit 1;
  end if;

  if v_segredo is null then
    raise notice 'eventos_despachante_cron_secret indisponivel: cron do eventos-despachante nao agendado';
    return;
  end if;

  select jobid into v_jobid from cron.job where jobname = 'eventos-despachante-1min';
  if v_jobid is not null then
    perform cron.unschedule(v_jobid);
  end if;

  perform cron.schedule(
    'eventos-despachante-1min', '* * * * *',
    format(
      $job$select net.http_post(
        url := %L,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', %L,
          'Authorization', %L,
          'x-cron-secret', %L
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      );$job$,
      'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/eventos-despachante',
      v_anon,
      'Bearer ' || v_anon,
      v_segredo
    )
  );
end
$cron$;
