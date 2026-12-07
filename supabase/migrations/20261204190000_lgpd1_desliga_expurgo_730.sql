-- =============================================================================================
-- LGPD-1 — desliga o expurgo/anonimizacao por prazo de 730 dias (historico guardado para sempre)
-- versao 20261204190000 (reservada por supabase_migrations.reserve_migration_version)
--
-- Classe: CORRETIVA, nao destrutiva. Remove 3 jobs do pg_cron, muda o valor de 2 linhas de
-- talkx_settings e o comentario de 1 funcao. NAO apaga a funcao, coluna, indice nem dado.
-- Reaplicavel: o unschedule so age se o job existir; o UPDATE e idempotente.
-- Rollback (so com nova decisao do dono): reaplicar o trecho `cron.schedule` da 20261128190000
--   e voltar retention_days_contacts / retention_days_messages para 730.
--
-- DECISAO DO DONO (06/12/2026)
--   "Desligar a limpeza de 730 dias do Zapp — aprovado!": o historico de interacoes do contato
--   (mensagens, contato, notas) fica guardado PARA SEMPRE, sem purga nem anonimizacao por prazo.
--
-- O QUE EXISTIA (medido no banco oficial tnnnlkbymytvtqngbbqh, 06/12/2026 21:04 UTC)
--   cron.job, criados pela 20261128190000, todos active = true:
--     47 lgpd-purge-mensagens     17 4 * * *   SELECT public.lgpd_purge_por_prazo(500)
--     48 lgpd-anonimiza-contatos  27 4 * * *   SELECT public.lgpd_purge_por_prazo(500)
--     49 lgpd-purge-logs-90d      37 4 * * *   SELECT public.lgpd_purge_por_prazo(2000)
--   Os tres chamam a MESMA funcao. Apesar do nome, o `lgpd-purge-logs-90d` nao limpa log tecnico:
--   ele roda o expurgo inteiro (texto/midia de mensagem, anonimizacao de contato, DELETE de
--   contact_notes). Por isso os tres saem juntos.
--   Execucoes ate aqui: 1 por job (06/12 04:17/04:27/04:37 UTC), todas `failed` com
--   service_role_required; a 20261204160000 corrigiu a guarda e a PROXIMA execucao (07/12 04:17
--   UTC) seria a primeira a apagar de verdade. Atingidos ate agora: 0 mensagens e 0 contatos
--   (anonymized_at IS NOT NULL = 0 nas duas tabelas). Backlog que seria atingido: 1 mensagem de
--   27/08/2024.
--
-- O QUE ESTA MIGRATION FAZ
--   (a) tira os 3 jobs do pg_cron (por nome exato; os demais jobs `lgpd-*` nao sao tocados);
--   (b) retention_days_contacts e retention_days_messages passam de 730 para 36500 — a mesma
--       convencao de "para sempre" ja usada em retention_days_message/ai/clicks (decisao de
--       03/11). A funcao nao tem "0 = desligado" (0 faria expurgar tudo), entao 36500 deixa uma
--       chamada manual inerte;
--   (c) o comentario da funcao passa a dizer que ela esta desligada e por que.
--   A funcao public.lgpd_purge_por_prazo, as colunas anonymized_at e os indices ficam (codigo
--   preservado; religar e decisao do dono).
-- =============================================================================================

SELECT cron.unschedule(job.jobid)
  FROM cron.job AS job
 WHERE job.jobname IN ('lgpd-purge-mensagens', 'lgpd-anonimiza-contatos', 'lgpd-purge-logs-90d');

UPDATE public.talkx_settings AS settings
   SET value = '36500'::jsonb,
       description = CASE settings.key
         WHEN 'retention_days_contacts' THEN 'LGPD-1 DESLIGADO por decisao do dono 06/12/2026: historico guardado para sempre (36500 = 100 anos; a funcao nao tem 0 = desligado). Era: dias ate um contato sem mensagem valida ser anonimizado.'
         ELSE 'LGPD-1 DESLIGADO por decisao do dono 06/12/2026: historico guardado para sempre (36500 = 100 anos; a funcao nao tem 0 = desligado). Era: dias de retencao do texto e midia das mensagens.'
       END,
       updated_at = now()
 WHERE settings.key IN ('retention_days_contacts', 'retention_days_messages');

COMMENT ON FUNCTION public.lgpd_purge_por_prazo(integer) IS
  'LGPD-1 DESLIGADO por decisao do dono 06/12/2026 (historico de interacoes guardado para sempre): sem job no pg_cron e prazos em 36500 dias (20261204190000). Corpo preservado: anonimiza contatos e esvazia mensagens vencidas por prazo, lotes de p_limit com SKIP LOCKED. Guarda: public.is_privileged_contact_caller(); EXECUTE so para service_role.';
