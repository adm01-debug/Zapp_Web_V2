-- 20261219160100_promo_eventos_despachante_cron (renumerada de 20261215021100 em 16/12/2026: versao maior que as ja aplicadas)
--
-- Job que acorda o despachante do kit de eventos a cada minuto (o despachante
-- reserva com SKIP LOCKED; sem chamada, a outbox nao anda).
--
-- Guardas: o job so e criado quando existem pg_cron, Vault e os dois segredos.
-- A URL e o segredo do cron NAO ficam no repositorio: vivem no Vault
-- (`promo_eventos_despachante_url`, `promo_eventos_cron_secret`). Sem eles a
-- migration passa com NOTICE — replay local e banco sem Vault nao quebram.
--
-- Reaplicavel: cron.unschedule antes do schedule.
-- Rollback: select cron.unschedule('promo-eventos-despachante-1min');
-- =============================================================================

do $$
begin
  if to_regclass('cron.job') is null or to_regclass('vault.secrets') is null then
    raise notice 'promo-eventos: job nao criado (pg_cron ou Vault ausentes neste banco)';
    return;
  end if;

  if not exists (select 1 from vault.secrets where name = 'promo_eventos_despachante_url')
     or not exists (select 1 from vault.secrets where name = 'promo_eventos_cron_secret') then
    raise notice 'promo-eventos: job nao criado (segredos promo_eventos_* ausentes no Vault)';
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'promo-eventos-despachante-1min') then
    perform cron.unschedule('promo-eventos-despachante-1min');
  end if;

  perform cron.schedule('promo-eventos-despachante-1min', '* * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'promo_eventos_despachante_url'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'promo_eventos_cron_secret')
      ),
      body := '{}'::jsonb
    );
  $job$);
end $$;