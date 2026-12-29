# Matriz edge function x tabela

> Gerado por `node scripts/ci/gerar-matriz-edge-tabela.mjs` — não editar à mão.
> Fonte: chamadas `.from('tabela')` em `supabase/functions/<funcao>/**/*.ts` (sem testes e sem `_shared`).
>
> Não cobre: tabelas acessadas por `.rpc()` (chamada de função, não de tabela), por nome em variável
> (`from(nome)`) nem por SQL cru. Chamadas `storage.from('bucket')` são bucket de storage, não tabela, e ficam de fora.

## Por função

| Função | Tabelas |
|---|---|
| `ai-auto-tag` | `contacts`, `messages`, `notifications`, `profiles`, `queue_members`, `queues`, `user_roles`, `whatsapp_connection_queues` |
| `ai-briefing-comercial` | — |
| `ai-churn-analysis` | `contacts`, `messages`, `profiles` |
| `ai-classify-tickets` | `ai_conversation_tags`, `profiles` |
| `ai-conversation-analysis` | — |
| `ai-conversation-summary` | — |
| `ai-deadline-calculator` | — |
| `ai-enhance-message` | — |
| `ai-jobs-worker` | `ai_jobs` |
| `ai-kb-ingest` | `knowledge_base_articles`, `knowledge_base_chunks`, `knowledge_base_files` |
| `ai-lead-temperature` | — |
| `ai-loss-risk` | — |
| `ai-multimodal-analysis` | — |
| `ai-objection-handler` | — |
| `ai-price-anchor` | — |
| `ai-product-recommendation` | — |
| `ai-proxy` | `ai_providers` |
| `ai-suggest-reply` | `contact_custom_fields`, `contact_notes`, `contacts` |
| `ai-transcribe-audio` | `feature_flags`, `messages`, `warroom_alerts` |
| `ai-usage-outbox-drain` | — |
| `approve-password-reset` | `audit_logs`, `password_reset_requests`, `profiles` |
| `assistant-gateway` | `assistant_profiles`, `contacts`, `conversation_tasks`, `messages`, `sales_deals` |
| `auth-login` | `profiles` |
| `auto-close-conversations` | `auto_close_config`, `contacts`, `messages` |
| `automation-suggest-reply` | `messages` |
| `aviso-sistema` | — |
| `batch-fetch-avatars` | `contacts`, `whatsapp_connections` |
| `bitrix-api` | `contacts` |
| `chatbot-engine` | `contacts` |
| `chatbot-l1` | `chatbot_flows`, `contacts`, `knowledge_base_articles`, `messages` |
| `classify-audio-meme` | — |
| `classify-emoji` | — |
| `classify-sticker` | — |
| `cleanup-rate-limit-logs` | `blocked_ips`, `rate_limit_logs`, `security_alerts` |
| `cliente-respondeu-despachar` | — |
| `connection-health-check` | `audit_logs`, `connection_alert_preferences`, `connection_health_logs`, `global_settings`, `messages`, `notifications`, `profiles`, `reconnection_logs`, `talkx_campaigns`, `user_roles`, `warroom_alerts`, `whatsapp_connections` |
| `copilot-live` | `assistant_profiles`, `contacts`, `conversation_tasks`, `copilot_insights`, `copilot_sessions`, `profiles` |
| `create-user` | `audit_logs`, `gmail_accounts`, `profiles`, `user_roles`, `user_service_accounts` |
| `crm-integration` | `carriers`, `companies`, `company_addresses`, `company_social_media`, `contact_phones`, `contacts`, `conversation_closures`, `crm_contact_links`, `crm_sync_outbox`, `customers`, `email_messages`, `email_threads`, `feature_flags`, `gmail_accounts`, `profiles`, `suppliers` |
| `csat-dispatch` | `csat_auto_config`, `csat_surveys`, `messages`, `whatsapp_connections` |
| `csp-report` | — |
| `detect-new-device` | `security_alerts`, `user_devices`, `user_sessions` |
| `elevenlabs-agent-token` | — |
| `elevenlabs-dialogue` | — |
| `elevenlabs-scribe-token` | — |
| `elevenlabs-sfx` | — |
| `elevenlabs-sts` | — |
| `elevenlabs-tts` | — |
| `elevenlabs-tts-stream` | — |
| `elevenlabs-voice-design` | `audit_logs` |
| `elevenlabs-webhook` | `audit_logs` |
| `eventos-despachante` | — |
| `eventos-inbox` | — |
| `evolution-api` | `audit_logs`, `contacts`, `global_settings`, `messages`, `profiles`, `whatsapp_connections` |
| `evolution-sync` | — |
| `evolution-webhook` | `whatsapp_connections` |
| `external-db-bridge` | `query_telemetry` |
| `external-db-proxy` | — |
| `external-send-message` | `contacts`, `external_channel_routing`, `external_collaborators`, `external_groups`, `external_message_log`, `external_project_keys`, `external_projects`, `messages`, `whatsapp_connections`, `whatsapp_groups` |
| `fetch-link-preview` | `link_preview_cache` |
| `file-security-scanner` | `audit_logs` |
| `followup-dispatch` | — |
| `get-call-recording` | `calls` |
| `get-mapbox-token` | — |
| `get-sip-password` | `audit_logs`, `profiles` |
| `gmail-cron-sync` | `gmail_accounts` |
| `gmail-oauth` | `audit_logs`, `gmail_accounts`, `gmail_oauth_states` |
| `gmail-send` | `email_messages`, `email_threads`, `gmail_accounts` |
| `gmail-sync` | `email_attachments`, `email_labels`, `email_messages`, `email_threads`, `gmail_accounts` |
| `gmail-webhook` | `contacts`, `email_attachments`, `email_messages`, `email_threads`, `gmail_accounts` |
| `health` | `whatsapp_connections` |
| `import-archived-media` | `messages` |
| `import-recovered-messages` | `contacts`, `message_recovery_runs`, `messages`, `notifications`, `user_roles` |
| `integration-messages` | `whatsapp_connections` |
| `invite-user` | `audit_logs`, `user_roles` |
| `message-delivery` | `contacts`, `messages`, `profiles`, `whatsapp_connections` |
| `metrics` | `query_telemetry`, `rate_limit_logs`, `webhook_rate_limits` |
| `migrate-media-storage` | `audit_logs`, `messages`, `whatsapp_connections` |
| `multiplix-audience` | `profiles` |
| `multiplix-dispatch` | `multiplix_audience_members`, `multiplix_audiences`, `multiplix_blocks`, `multiplix_dispatches`, `multiplix_recipients`, `profiles` |
| `multiplix-send` | `multiplix_delivery_items`, `multiplix_dispatches`, `multiplix_events`, `multiplix_voice_assets`, `profiles`, `whatsapp_connections` |
| `multiplix-voices` | `multiplix_voice_assets`, `multiplix_voice_grants`, `profiles`, `user_roles` |
| `node_modules` | `ABC`, `ABCD`, `BCD`, `abcdef`, `abcdefgh`, `avatars`, `bucket`, `buffer`, `bytes`, `foo`, `profiles`, `users`, `yolo` |
| `post-login-gate` | `profiles` |
| `promogifts-catalog` | `categories`, `product_variants`, `products`, `suppliers` |
| `public-api` | — |
| `recover-corrupted-audios` | `messages`, `whatsapp_connections` |
| `recover-message-media` | `messages`, `whatsapp_connections` |
| `revoke-auth-sessions` | `audit_logs` |
| `searchbox-budget-alert` | `searchbox_usage_daily` |
| `send-email` | — |
| `send-rate-limit-alert` | `blocked_ips`, `notifications`, `security_alerts`, `user_roles` |
| `send-scheduled-report` | `conversation_analyses`, `conversation_sla`, `profiles`, `scheduled_report_configs`, `user_roles` |
| `sentiment-alert` | `contacts`, `conversation_analyses`, `profiles`, `user_settings` |
| `status` | — |
| `sync-call-records` | `calls` |
| `talkx-ai` | — |
| `talkx-data-jobs` | `contacts`, `crm_contact_links`, `talkx_data_jobs` |
| `talkx-link` | `talkx_links`, `talkx_recipients` |
| `talkx-report` | `profiles`, `talkx_campaigns`, `talkx_recipients` |
| `talkx-scheduler` | `talkx_campaigns`, `talkx_settings`, `whatsapp_connections` |
| `talkx-send` | `contact_custom_fields`, `profiles`, `talkx_campaign_events`, `talkx_campaigns`, `talkx_delivery_log`, `talkx_links`, `talkx_recipients`, `talkx_settings`, `talkx_template_variants`, `talkx_templates`, `talkx_test_send_claims`, `talkx_test_sends`, `whatsapp_connections` |
| `talkx-storage-purge` | — |
| `tarefas-api` | — |
| `tarefas-inbox` | — |
| `vigia-sistemas` | `vigia_estado` |
| `voice-agent` | — |
| `voice-changer` | — |
| `voice-copilot-action` | `contact_notes`, `contacts`, `conversation_analyses`, `conversation_tasks`, `messages`, `profiles`, `queues`, `user_roles` |
| `webauthn` | `audit_logs`, `passkey_credentials`, `webauthn_challenges` |
| `webhook-diagnostic` | `messages`, `whatsapp_connections` |
| `webhook-dispatch` | — |
| `webhook-replay` | `webhook_failures` |
| `whatsapp-webhook` | `channel_connections`, `messages`, `pode_fechar_sinais` |
| `zapp-notify` | — |

## Por tabela

| Tabela | Funções |
|---|---|
| `ABC` | `node_modules` |
| `ABCD` | `node_modules` |
| `BCD` | `node_modules` |
| `abcdef` | `node_modules` |
| `abcdefgh` | `node_modules` |
| `ai_conversation_tags` | `ai-classify-tickets` |
| `ai_jobs` | `ai-jobs-worker` |
| `ai_providers` | `ai-proxy` |
| `assistant_profiles` | `assistant-gateway`, `copilot-live` |
| `audit_logs` | `approve-password-reset`, `connection-health-check`, `create-user`, `elevenlabs-voice-design`, `elevenlabs-webhook`, `evolution-api`, `file-security-scanner`, `get-sip-password`, `gmail-oauth`, `invite-user`, `migrate-media-storage`, `revoke-auth-sessions`, `webauthn` |
| `auto_close_config` | `auto-close-conversations` |
| `avatars` | `node_modules` |
| `blocked_ips` | `cleanup-rate-limit-logs`, `send-rate-limit-alert` |
| `bucket` | `node_modules` |
| `buffer` | `node_modules` |
| `bytes` | `node_modules` |
| `calls` | `get-call-recording`, `sync-call-records` |
| `carriers` | `crm-integration` |
| `categories` | `promogifts-catalog` |
| `channel_connections` | `whatsapp-webhook` |
| `chatbot_flows` | `chatbot-l1` |
| `companies` | `crm-integration` |
| `company_addresses` | `crm-integration` |
| `company_social_media` | `crm-integration` |
| `connection_alert_preferences` | `connection-health-check` |
| `connection_health_logs` | `connection-health-check` |
| `contact_custom_fields` | `ai-suggest-reply`, `talkx-send` |
| `contact_notes` | `ai-suggest-reply`, `voice-copilot-action` |
| `contact_phones` | `crm-integration` |
| `contacts` | `ai-auto-tag`, `ai-churn-analysis`, `ai-suggest-reply`, `assistant-gateway`, `auto-close-conversations`, `batch-fetch-avatars`, `bitrix-api`, `chatbot-engine`, `chatbot-l1`, `copilot-live`, `crm-integration`, `evolution-api`, `external-send-message`, `gmail-webhook`, `import-recovered-messages`, `message-delivery`, `sentiment-alert`, `talkx-data-jobs`, `voice-copilot-action` |
| `conversation_analyses` | `send-scheduled-report`, `sentiment-alert`, `voice-copilot-action` |
| `conversation_closures` | `crm-integration` |
| `conversation_sla` | `send-scheduled-report` |
| `conversation_tasks` | `assistant-gateway`, `copilot-live`, `voice-copilot-action` |
| `copilot_insights` | `copilot-live` |
| `copilot_sessions` | `copilot-live` |
| `crm_contact_links` | `crm-integration`, `talkx-data-jobs` |
| `crm_sync_outbox` | `crm-integration` |
| `csat_auto_config` | `csat-dispatch` |
| `csat_surveys` | `csat-dispatch` |
| `customers` | `crm-integration` |
| `email_attachments` | `gmail-sync`, `gmail-webhook` |
| `email_labels` | `gmail-sync` |
| `email_messages` | `crm-integration`, `gmail-send`, `gmail-sync`, `gmail-webhook` |
| `email_threads` | `crm-integration`, `gmail-send`, `gmail-sync`, `gmail-webhook` |
| `external_channel_routing` | `external-send-message` |
| `external_collaborators` | `external-send-message` |
| `external_groups` | `external-send-message` |
| `external_message_log` | `external-send-message` |
| `external_project_keys` | `external-send-message` |
| `external_projects` | `external-send-message` |
| `feature_flags` | `ai-transcribe-audio`, `crm-integration` |
| `foo` | `node_modules` |
| `global_settings` | `connection-health-check`, `evolution-api` |
| `gmail_accounts` | `create-user`, `crm-integration`, `gmail-cron-sync`, `gmail-oauth`, `gmail-send`, `gmail-sync`, `gmail-webhook` |
| `gmail_oauth_states` | `gmail-oauth` |
| `knowledge_base_articles` | `ai-kb-ingest`, `chatbot-l1` |
| `knowledge_base_chunks` | `ai-kb-ingest` |
| `knowledge_base_files` | `ai-kb-ingest` |
| `link_preview_cache` | `fetch-link-preview` |
| `message_recovery_runs` | `import-recovered-messages` |
| `messages` | `ai-auto-tag`, `ai-churn-analysis`, `ai-transcribe-audio`, `assistant-gateway`, `auto-close-conversations`, `automation-suggest-reply`, `chatbot-l1`, `connection-health-check`, `csat-dispatch`, `evolution-api`, `external-send-message`, `import-archived-media`, `import-recovered-messages`, `message-delivery`, `migrate-media-storage`, `recover-corrupted-audios`, `recover-message-media`, `voice-copilot-action`, `webhook-diagnostic`, `whatsapp-webhook` |
| `multiplix_audience_members` | `multiplix-dispatch` |
| `multiplix_audiences` | `multiplix-dispatch` |
| `multiplix_blocks` | `multiplix-dispatch` |
| `multiplix_delivery_items` | `multiplix-send` |
| `multiplix_dispatches` | `multiplix-dispatch`, `multiplix-send` |
| `multiplix_events` | `multiplix-send` |
| `multiplix_recipients` | `multiplix-dispatch` |
| `multiplix_voice_assets` | `multiplix-send`, `multiplix-voices` |
| `multiplix_voice_grants` | `multiplix-voices` |
| `notifications` | `ai-auto-tag`, `connection-health-check`, `import-recovered-messages`, `send-rate-limit-alert` |
| `passkey_credentials` | `webauthn` |
| `password_reset_requests` | `approve-password-reset` |
| `pode_fechar_sinais` | `whatsapp-webhook` |
| `product_variants` | `promogifts-catalog` |
| `products` | `promogifts-catalog` |
| `profiles` | `ai-auto-tag`, `ai-churn-analysis`, `ai-classify-tickets`, `approve-password-reset`, `auth-login`, `connection-health-check`, `copilot-live`, `create-user`, `crm-integration`, `evolution-api`, `get-sip-password`, `message-delivery`, `multiplix-audience`, `multiplix-dispatch`, `multiplix-send`, `multiplix-voices`, `node_modules`, `post-login-gate`, `send-scheduled-report`, `sentiment-alert`, `talkx-report`, `talkx-send`, `voice-copilot-action` |
| `query_telemetry` | `external-db-bridge`, `metrics` |
| `queue_members` | `ai-auto-tag` |
| `queues` | `ai-auto-tag`, `voice-copilot-action` |
| `rate_limit_logs` | `cleanup-rate-limit-logs`, `metrics` |
| `reconnection_logs` | `connection-health-check` |
| `sales_deals` | `assistant-gateway` |
| `scheduled_report_configs` | `send-scheduled-report` |
| `searchbox_usage_daily` | `searchbox-budget-alert` |
| `security_alerts` | `cleanup-rate-limit-logs`, `detect-new-device`, `send-rate-limit-alert` |
| `suppliers` | `crm-integration`, `promogifts-catalog` |
| `talkx_campaign_events` | `talkx-send` |
| `talkx_campaigns` | `connection-health-check`, `talkx-report`, `talkx-scheduler`, `talkx-send` |
| `talkx_data_jobs` | `talkx-data-jobs` |
| `talkx_delivery_log` | `talkx-send` |
| `talkx_links` | `talkx-link`, `talkx-send` |
| `talkx_recipients` | `talkx-link`, `talkx-report`, `talkx-send` |
| `talkx_settings` | `talkx-scheduler`, `talkx-send` |
| `talkx_template_variants` | `talkx-send` |
| `talkx_templates` | `talkx-send` |
| `talkx_test_send_claims` | `talkx-send` |
| `talkx_test_sends` | `talkx-send` |
| `user_devices` | `detect-new-device` |
| `user_roles` | `ai-auto-tag`, `connection-health-check`, `create-user`, `import-recovered-messages`, `invite-user`, `multiplix-voices`, `send-rate-limit-alert`, `send-scheduled-report`, `voice-copilot-action` |
| `user_service_accounts` | `create-user` |
| `user_sessions` | `detect-new-device` |
| `user_settings` | `sentiment-alert` |
| `users` | `node_modules` |
| `vigia_estado` | `vigia-sistemas` |
| `warroom_alerts` | `ai-transcribe-audio`, `connection-health-check` |
| `webauthn_challenges` | `webauthn` |
| `webhook_failures` | `webhook-replay` |
| `webhook_rate_limits` | `metrics` |
| `whatsapp_connection_queues` | `ai-auto-tag` |
| `whatsapp_connections` | `batch-fetch-avatars`, `connection-health-check`, `csat-dispatch`, `evolution-api`, `evolution-webhook`, `external-send-message`, `health`, `integration-messages`, `message-delivery`, `migrate-media-storage`, `multiplix-send`, `recover-corrupted-audios`, `recover-message-media`, `talkx-scheduler`, `talkx-send`, `webhook-diagnostic` |
| `whatsapp_groups` | `external-send-message` |
| `yolo` | `node_modules` |
