# Vault (somente nomes — valores nunca são exportados)

| nome | descrição | criado em |
|---|---|---|
| ai_jobs_cron_secret |  | 2026-10-02 09:55:46.471289+00:00 |
| ai_usage_outbox_drain_cron_secret |  | 2026-11-07 11:22:53.500487+00:00 |
| auto_close_conversations_cron_secret | Credencial de maquina do cron de auto-close-conversations (pg_cron -> edge, PK-22). Gerada in-db 2026-11-30. NUNCA logar. | 2026-12-06 00:49:03.474091+00:00 |
| avatars_refresh_cron_secret | Credencial de maquina do cron avatars-refresh (pg_cron -> edge). Gerada in-db 2026-09-30. NUNCA logar. | 2026-09-30 19:08:33.596592+00:00 |
| chatbot_engine_cron_secret | L-04 — credencial do cron chatbot-engine-resume (retomada de fluxos pausados em Aguardar) | 2026-12-12 11:30:54.988595+00:00 |
| cliente_respondeu_outbox_drain_cron_secret |  | 2026-12-15 13:03:44.434220+00:00 |
| connection_health_check_cron_secret | Credencial de maquina do cron connection-health-check (pg_cron -> edge). Gerada in-db 2026-09-30. NUNCA logar. | 2026-09-30 19:08:33.596592+00:00 |
| crm_sync_outbox_cron_secret | CRON_SECRET compartilhado das edges; validado por crm-integration (index.ts:451-452). Registrado 2026-12-07. | 2026-12-07 12:39:25.435085+00:00 |
| crm_sync_outbox_url | Endpoint da edge crm-integration chamado por trigger_crm_sync_outbox com action=processOutbox. Registrado 2026-12-07. | 2026-12-07 12:39:30.928205+00:00 |
| csat_dispatch_cron_secret | Credencial de maquina do cron de csat-dispatch (pg_cron -> edge, CSAT L-12). Gerada in-db 2026-12-09. NUNCA logar. | 2026-12-12 04:24:34.490393+00:00 |
| gmail_cron_secret | x-cron-secret para autenticar chamadas do pg_cron a edge gmail-cron-sync | 2026-08-29 14:37:04.613267+00:00 |
| gmail_encryption_key | Chave simetrica pgp_sym_encrypt dos tokens Gmail (gmail_accounts.*_encrypted). Gerada in-db 2026-08-27. NUNCA logar. | 2026-08-27 20:35:44.045073+00:00 |
| multiplix_cron_secret |  | 2026-09-27 13:15:36.266338+00:00 |
| multiplix_send_url |  | 2026-09-29 14:51:37.775897+00:00 |
| promo_eventos_cron_secret | Senha do cron do despachante; igual a PROMO_EVENTOS_CRON_SECRET da funcao (coordenador, 16/12/2026) | 2026-12-16 14:32:04.052516+00:00 |
| promo_eventos_despachante_url | URL da funcao eventos-despachante (coordenador, 16/12/2026) | 2026-12-16 14:32:04.052516+00:00 |
| scheduled_report_cron_secret | Credencial de maquina do cron de relatorios agendados (pg_cron -> send-scheduled-report). Gerada in-db 2026-11-20. NUNCA logar. | 2026-11-21 12:11:43.422551+00:00 |
| sicoob_service_role_key | Service role key do projeto oficial tnnnlkbymytvtqngbbqh — usada por notify_sicoob_on_reply para chamar a edge function sicoob-bridge-reply | 2026-08-27 19:34:11.065065+00:00 |
| talkx_anon_key | Zapp Web V2 anon key para pg_cron → talkx-scheduler | 2026-09-08 21:18:16.883903+00:00 |
| talkx_cron_secret |  | 2026-10-02 02:14:00.867726+00:00 |
| talkx_scheduler_url | URL da edge function talkx-scheduler para o pg_cron | 2026-09-08 21:16:47.087430+00:00 |
| talkx_send_url |  | 2026-10-02 04:02:22.139962+00:00 |
| zapp_anon_key | JWT anon do projeto Zapp Web V2 (tnnnlkbymytvtqngbbqh) — era hard-coded em cron.job jobid=4 | 2026-09-01 17:58:46.824129+00:00 |
