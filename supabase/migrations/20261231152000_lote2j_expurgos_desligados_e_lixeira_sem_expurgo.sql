-- =====================================================================
-- Lote 2J do resgate do PR 4718: desliga os expurgos que voltaram a rodar
-- (regra do dono: nenhuma interacao some) e tira o expurgo da lixeira de contatos.
-- Desfazer: supabase/voltas/volta-20261231152000_lote2j_expurgos_desligados_e_lixeira_sem_expurgo.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

-- 1) desliga os 3 crons de expurgo (voz, Talk X, fila do CRM) --
-- =============================================================================================
-- Desliga os 3 crons de expurgo que voltaram a rodar (voz, Talk X, fila do CRM)
-- versao 20261213200000
--
-- Classe: CORRETIVA, nao destrutiva. Tira 3 jobs do pg_cron, muda o valor de 1 linha de
-- talkx_settings e o comentario de 3 funcoes. NAO apaga funcao, tabela, coluna nem dado.
-- Reaplicavel: o unschedule so age se o job existir; o upsert e idempotente.
-- Rollback (so com nova decisao do dono): reagendar os 3 jobs com os comandos abaixo e voltar
--   retention_days_test_sends para 90.
--
-- GUARD: expurgo desligado por regra do dono ("nenhuma interacao some, nunca"; "nunca
--   apagar dados", 13/12/2026). Nenhuma migration nova pode reagendar
--   'lgpd-purge-talkx-dados', 'lgpd-purge-voice-logs' nem 'crm-sync-outbox-cleanup', nem
--   criar job que chame purge_talkx_expired_data / purge_voice_command_logs /
--   cleanup_crm_sync_outbox / run_crm_sync_outbox_cleanup. Guarda automatica:
--   scripts/db-audit/pg-cron-jobs-baseline.json (jobs_desligados_pelo_dono) e o teste
--   scripts/db-audit/pg-cron-jobs-baseline.test.mjs, que varre as migrations posteriores.
--
-- REGRA DO DONO
--   "Nenhuma interacao some, nunca", "PROIBIDO apagar interacao", "nunca apagar dados".
--   Mesma linha da 20261204190000 (LGPD-1 desligado, historico guardado para sempre).
--
-- O QUE EXISTIA (medido no banco oficial tnnnlkbymytvtqngbbqh em 13/12/2026, so SELECT)
--   cron.job, todos active = true:
--     55 lgpd-purge-talkx-dados   17 3 * * *  SELECT public.purge_talkx_expired_data_tick(1000);
--     57 lgpd-purge-voice-logs    47 3 * * *  SELECT public.purge_voice_command_logs_tick(30, 1000);
--     23 crm-sync-outbox-cleanup  17 4 * * *  select public.run_crm_sync_outbox_cleanup()
--   Origem: 55 e 57 foram agendados pela 20261205150000 (058) chamando as funcoes direto e
--   falharam todo dia com service_role_required ate 12/12. Entre 12/12 03:47 e 13/12 03:17 UTC
--   os comandos foram trocados para os wrappers *_tick da PR #3799 (migration 20261209053000,
--   NAO mergeada e NAO registrada no ledger: drift). Em 13/12 os dois rodaram com sucesso pela
--   primeira vez. O 23 roda desde a criacao e apaga a fila do CRM: 'succeeded' com mais de 90
--   dias e 'dead_letter' com mais de 180 dias (cleanup_crm_sync_outbox).
--   Linhas apagadas ate 13/12: 0 (voice_command_logs vazia; evento talkx_lgpd_purge de 13/12
--   com todas as contagens 0; dead_letter mais antiga de 14/10/2026, portanto ainda dentro dos
--   180 dias; pg_stat_user_tables.n_tup_del = 0 nas tabelas alvo).
--
-- POR QUE NAO ARQUIVAR
--   Nenhuma das limpezas e necessaria por espaco: crm_sync_outbox tem 481 linhas,
--   voice_command_logs 0. Sem job, nada e apagado; nao ha o que mover para arquivo.
--
-- O QUE ESTA MIGRATION FAZ
--   (a) tira os 3 jobs do pg_cron por nome exato e, por seguranca, qualquer outro job cujo
--       comando chame uma das 4 funcoes de expurgo acima (o talkx-scheduler-1min chama
--       trigger_talkx_engine_tick e NAO e tocado);
--   (b) retention_days_test_sends passa de 90 para 36500. O trigger_talkx_engine_tick tambem
--       chama purge_talkx_expired_data 1x/dia; com os demais prazos ja em 36500 (decisao de
--       03/11 e 06/12), o unico DELETE que sobrava era talkx_test_send_claims com 90 dias.
--       Com 36500 a funcao fica inerte nos dois caminhos (cron e tick);
--   (c) o comentario das 3 funcoes passa a dizer que estao desligadas e por que.
--   As funcoes, os wrappers *_tick (se existirem), grants e tabelas ficam: religar e decisao
--   do dono.
-- =============================================================================================

DO $desliga$
DECLARE
  v_job record;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente: nenhum job de expurgo para desligar neste ambiente.';
    RETURN;
  END IF;

  FOR v_job IN
    SELECT job.jobid, job.jobname
      FROM cron.job AS job
     WHERE job.jobname IN ('lgpd-purge-talkx-dados', 'lgpd-purge-voice-logs', 'crm-sync-outbox-cleanup')
        OR job.command ~* '(purge_talkx_expired_data|purge_voice_command_logs|cleanup_crm_sync_outbox|run_crm_sync_outbox_cleanup)'
  LOOP
    PERFORM cron.unschedule(v_job.jobid);
    RAISE NOTICE 'expurgo desligado: job % (jobid %)', v_job.jobname, v_job.jobid;
  END LOOP;
END
$desliga$;

INSERT INTO public.talkx_settings AS settings (key, value, description, updated_at)
VALUES (
  'retention_days_test_sends',
  '36500'::jsonb,
  'Expurgo DESLIGADO por regra do dono 13/12/2026 (nunca apagar dados): 36500 = 100 anos; a funcao nao tem 0 = desligado. Era: dias ate apagar talkx_test_send_claims (90).',
  now()
)
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      description = EXCLUDED.description,
      updated_at = EXCLUDED.updated_at;

DO $comenta$
BEGIN
  IF to_regprocedure('public.purge_talkx_expired_data(integer)') IS NOT NULL THEN
    COMMENT ON FUNCTION public.purge_talkx_expired_data(integer) IS
      'Expurgo do Talk X DESLIGADO por regra do dono 13/12/2026 (nunca apagar dados): sem job proprio no pg_cron (20261213200000) e todos os prazos em 36500 dias, entao a chamada diaria do trigger_talkx_engine_tick fica inerte. Corpo preservado; religar e decisao do dono.';
  END IF;
  IF to_regprocedure('public.purge_voice_command_logs(integer,integer)') IS NOT NULL THEN
    COMMENT ON FUNCTION public.purge_voice_command_logs(integer, integer) IS
      'Expurgo de voice_command_logs DESLIGADO por regra do dono 13/12/2026 (nunca apagar dados): sem job no pg_cron (20261213200000). Corpo preservado; religar e decisao do dono.';
  END IF;
  IF to_regprocedure('public.cleanup_crm_sync_outbox(integer,integer,integer)') IS NOT NULL THEN
    COMMENT ON FUNCTION public.cleanup_crm_sync_outbox(integer, integer, integer) IS
      'Limpeza da crm_sync_outbox DESLIGADA por regra do dono 13/12/2026 (nunca apagar dados; apagava succeeded > 90 dias e dead_letter > 180 dias): sem job no pg_cron (20261213200000). Corpo preservado; religar e decisao do dono.';
  END IF;
END
$comenta$;

-- 2) lixeira de contatos sem expurgo (AUD-ZAPP-04): o expurgo vira recusa ------
-- AUD-ZAPP-04: o expurgo da lixeira de contatos nao acontece mais.
--
-- A migration 20261219120000 desligou o expurgo (purge_contacts passou a recusar
-- sempre). Aqui a recusa vira definitiva, mas a funcao CONTINUA no banco: a tela
-- publicada ainda a chama enquanto o front novo nao esta no ar, e sem a funcao o
-- PostgREST devolve 404 "could not find the function" em vez de recusar com
-- codigo conhecido. A lixeira e historico: contato excluido fica soft-deletado
-- para sempre e so pode voltar por restore_contacts().
CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $purge_contacts$
BEGIN
  -- Recusa sempre, como em 20261219120000. NAO apaga nada: a lixeira e historico.
  RAISE EXCEPTION
    'purge_disabled: a lixeira de contatos nao tem expurgo (AUD-ZAPP-04). Use restore_contacts() para devolver.'
    USING ERRCODE = '0A000';
END;
$purge_contacts$;

COMMENT ON FUNCTION public.purge_contacts(uuid[]) IS
  'AUD-ZAPP-04: expurgo da lixeira DESLIGADO. Recusa sempre com feature_not_supported (0A000); a funcao fica so para a tela antiga receber codigo conhecido.';

REVOKE ALL ON FUNCTION public.purge_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_contacts(uuid[]) TO authenticated, service_role;

-- `contact_trash_purge_after` NAO e dropada: `contacts_trash` (funcao de
-- producao, que esta entrega nao altera) continua chamando-a, e o DROP faria a
-- lixeira parar de listar. Ela ja devolve NULL desde 20261219120000 -- nao ha
-- prazo de expurgo -- entao nada a mudar no corpo.

-- A coluna purge_after/prazo da listagem continua existindo (contacts_trash ja devolve
-- NULL); nada aqui apaga dado de contato.

COMMENT ON FUNCTION public.contacts_trash(text, integer, integer) IS
  'CT-086: lista da lixeira de contatos (soft-deleted) que o chamador pode editar. purge_after e days_left vem NULL: a lixeira nao tem expurgo (AUD-ZAPP-04).';

COMMIT;
