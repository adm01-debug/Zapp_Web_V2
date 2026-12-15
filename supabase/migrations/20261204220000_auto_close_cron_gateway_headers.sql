-- 20261204220000_auto_close_cron_gateway_headers
-- O cron 'auto-close-conversations-trigger' (jobid 50, */15) nunca chegou na edge:
-- o POST sai sem 'apikey'/'Authorization' e o gateway do Supabase recusa antes da
-- funcao rodar, porque auto-close-conversations NAO esta no config.toml, logo
-- verify_jwt = true (default do CLI).
--
-- Medido em producao (tnnnlkbymytvtqngbbqh, leitura) em 07/12/2026 02:35 UTC:
--   select status_code, count(*) from net._http_response group by 1;
--     200 -> 1260 | 401 -> 24   (janela de ~6 h que a tabela retem)
--   as 24 respostas 401 trazem {"code":"UNAUTHORIZED_NO_AUTH_HEADER",
--   "message":"Missing authorization header"} e caem em :00, :15, :30, :45 —
--   cadencia exata deste job, o unico */15 do cron que faz http_post.
--   cron.job_run_details diz 'succeeded' nas 96 execucoes das ultimas 24 h,
--   porque net.http_post apenas ENFILEIRA: a recusa do gateway chega depois e o
--   pg_cron nunca a ve. Dai o interruptor da tela parecer saudavel.
--
-- Hoje public.auto_close_config.is_enabled = false, entao nenhuma conversa deixou
-- de ser encerrada ate agora; o defeito e o interruptor estar morto — se o dono
-- ligar, nada acontece e nada avisa.
--
-- Correcao: os mesmos headers que o tick do TalkX ja usa com sucesso
-- (trigger_talkx_engine_tick: 'apikey' + 'Authorization: Bearer ' || anon_key),
-- com a chave lida do Vault em 'zapp_anon_key' — a MESMA chave de talkx_anon_key
-- (conferido por igualdade no banco, sem imprimir valor). Nenhum segredo novo,
-- nenhum segredo no arquivo. verify_jwt da edge NAO muda: abrir o gateway
-- exporia a rotina; a autorizacao real continua sendo o x-cron-secret dedicado,
-- verificado dentro da edge (supabase/functions/auto-close-conversations/index.ts).
--
-- A chave ausente agora FALHA a execucao do cron em vez de enfileirar um POST que
-- morre em 401 silencioso: cron.job_run_details passa a mostrar 'failed' com motivo.
--
-- rollback: reaplicar o corpo de 20261130150000_auto_close_conversations_cron.sql
--   (CREATE OR REPLACE FUNCTION public.trigger_auto_close_conversations()).

CREATE OR REPLACE FUNCTION public.trigger_auto_close_conversations()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cron_secret text;
  v_anon_key text;
BEGIN
  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets WHERE name = 'auto_close_conversations_cron_secret' LIMIT 1;

  IF v_cron_secret IS NULL THEN
    RAISE EXCEPTION 'auto_close_conversations: segredo dedicado ausente no Vault';
  END IF;

  SELECT decrypted_secret INTO v_anon_key
  FROM vault.decrypted_secrets WHERE name = 'zapp_anon_key' LIMIT 1;

  -- Sem a anon key o gateway recusa com 401 antes da edge: falhar aqui deixa o
  -- motivo em cron.job_run_details em vez de um POST perdido a cada 15 min.
  IF v_anon_key IS NULL THEN
    RAISE EXCEPTION 'auto_close_conversations: zapp_anon_key ausente no Vault (gateway recusaria o POST)';
  END IF;

  PERFORM net.http_post(
    url := 'https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/auto-close-conversations',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'Authorization', 'Bearer ' || v_anon_key,
      'x-cron-secret', v_cron_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_auto_close_conversations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trigger_auto_close_conversations() TO service_role;
