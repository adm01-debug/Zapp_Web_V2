# Métricas (voláteis — mudam sem alteração de schema)

Valores aproximados de propósito, para não gerar commits a cada coleta. Fora de `snapshot.json`; o bruto está em `stats.json`.

## Banco

| métrica | valor |
|---|---|
| tamanho | 637.7 MB |
| schema public | 475.7 MB |
| schema _bkp_261023 | 3.6 MB |
| schema ops | 184.0 KB |


## Tabelas (ordenadas por tamanho)

| tabela | linhas (~) | total | heap | índices | linhas mortas (~) | seq scans (~) | idx scans (~) | último autovacuum |
|---|---|---|---|---|---|---|---|---|
| public.email_attachments | ~71.5k | 138.6 MB | 61.6 MB | 76.9 MB | 0 | 1 | 0 |  |
| public.messages | ~103.4k | 92.9 MB | 25.5 MB | 67.4 MB | ~270 | 3 | ~6.7k |  |
| public.email_messages | ~3.2k | 58.4 MB | 4.2 MB | 17.9 MB | 0 | 1 | 0 |  |
| public.audit_logs | ~89.1k | 38.8 MB | 25.6 MB | 13.2 MB | 0 | 2 | 1 |  |
| public.ai_jobs | ~41.6k | 35.0 MB | 24.8 MB | 10.2 MB | ~590 | 1 | ~2.3k |  |
| public.ai_usage_logs | ~48.1k | 34.1 MB | 26.3 MB | 7.8 MB | 0 | 1 | ~290 |  |
| public.copilot_insights | ~74.3k | 33.6 MB | 27.6 MB | 6.0 MB | 0 | 1 | 0 |  |
| public.ai_budget_reservations | ~20.6k | 7.6 MB | 4.0 MB | 3.6 MB | ~120 | ~30 | ~370 |  |
| public.contacts | ~5.8k | 5.1 MB | 1.9 MB | 3.2 MB | ~40 | ~500 | ~955.3k |  |
| public.talkx_recipients | ~8.2k | 3.5 MB | 1.2 MB | 2.3 MB | 0 | 1 | ~3.1k |  |
| public.notifications | ~3.5k | 2.5 MB | 1.7 MB | 808.0 KB | 0 | 1 | ~140 |  |
| public.email_threads | ~2.5k | 2.2 MB | 1.5 MB | 680.0 KB | 0 | 3 | 0 |  |
| public.conversation_events | ~3.7k | 1.6 MB | 744.0 KB | 904.0 KB | 0 | 1 | 4 |  |
| _bkp_261023.schema_migrations | ~920 | 1.5 MB | 1.0 MB | 0 B | 0 | 1 |  |  |
| public.conversation_sla | ~4.2k | 1.5 MB | 800.0 KB | 728.0 KB | 0 | ~350 | ~1.8k |  |
| public.copilot_sessions | ~1.6k | 1.2 MB | 952.0 KB | 248.0 KB | ~360 | 1 | ~850 |  |
| _bkp_261023.contacts | ~3.7k | 1.2 MB | 1.1 MB | 0 B | 0 | 1 |  |  |
| public.sla_violations | ~1.4k | 1.1 MB | 768.0 KB | 352.0 KB | 0 | 1 | ~85.6k | 2026-12-22 |
| public.talkx_contact_attributes | ~4.7k | 1.1 MB | 480.0 KB | 600.0 KB | 0 | 1 | 0 |  |
| public.crm_sync_outbox | ~680 | 936.0 KB | 560.0 KB | 336.0 KB | 0 | 1 | ~570 |  |
| public.stickers | ~1.9k | 784.0 KB | 656.0 KB | 96.0 KB | 0 | 1 | 0 |  |
| public.connection_health_logs | ~2k | 632.0 KB | 232.0 KB | 360.0 KB | ~60 | 1 | ~100 |  |
| _bkp_261023.functions_before | ~360 | 600.0 KB | 512.0 KB | 0 B | 0 | 1 |  |  |
| public.sla_alert_events | ~1.4k | 544.0 KB | 160.0 KB | 344.0 KB | 7 | ~170 | ~12.1k |  |
| public.warroom_alerts | ~1.3k | 504.0 KB | 304.0 KB | 160.0 KB | 6 | 1 | ~210 |  |
| public.contact_deletion_audit | ~720 | 384.0 KB | 176.0 KB | 176.0 KB | 0 | 1 | 0 |  |
| public.talkx_campaigns | ~10 | 336.0 KB | 8.0 KB | 320.0 KB | 0 | ~1.5k | ~50 |  |
| public.conversation_tasks | 3 | 280.0 KB | 8.0 KB | 232.0 KB | 0 | ~240 | 3 |  |
| _bkp_261023.policies_before | ~460 | 264.0 KB | 256.0 KB | 0 B | 0 | 1 |  |  |
| public.security_alerts | ~120 | 240.0 KB | 144.0 KB | 64.0 KB | 0 | 1 | ~850 |  |
| public.audio_memes | ~540 | 232.0 KB | 144.0 KB | 56.0 KB | 0 | 1 | 0 |  |
| public.message_reactions | ~110 | 216.0 KB | 16.0 KB | 160.0 KB | 0 | 1 | 0 |  |
| public.whatsapp_groups | ~190 | 216.0 KB | 120.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.conversation_closures | ~220 | 208.0 KB | 32.0 KB | 136.0 KB | 0 | 1 | ~110 |  |
| public.whatsapp_connections | 2 | 200.0 KB | 32.0 KB | 96.0 KB | ~40 | ~50 | ~1.8k |  |
| ops.hermes_change_log | 0 | 184.0 KB | 16.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.user_sessions | ~120 | 184.0 KB | 48.0 KB | 96.0 KB | 0 | 1 | ~822.7k |  |
| public.calls | ~20 | 168.0 KB | 16.0 KB | 120.0 KB | 0 | ~100 | 0 |  |
| public.catalog_rate_limit_hits | ~200 | 168.0 KB | 72.0 KB | 56.0 KB | 0 | 1 | 0 |  |
| public.crm_contact_links | ~170 | 168.0 KB | 40.0 KB | 96.0 KB | 0 | 1 | 0 |  |
| public.message_attempts | ~160 | 152.0 KB | 48.0 KB | 72.0 KB | 0 | 1 | 0 |  |
| public.talkx_campaign_events | 0 | 136.0 KB | 40.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.conversation_analyses | 0 | 120.0 KB | 8.0 KB | 104.0 KB | 0 | 1 | 0 |  |
| public.agent_achievements | ~110 | 112.0 KB | 24.0 KB | 56.0 KB | 0 | 1 | 2 |  |
| public.ai_usage_incidents | ~40 | 112.0 KB | 16.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.reminders | 1 | 112.0 KB | 8.0 KB | 96.0 KB | 0 | 1 | 0 |  |
| public.team_conversations | 2 | 112.0 KB | 8.0 KB | 96.0 KB | 0 | 9 | 0 |  |
| public.user_devices | ~140 | 112.0 KB | 32.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.agent_stats | ~10 | 104.0 KB | 24.0 KB | 48.0 KB | ~30 | 1 | ~150 | 2026-12-22 |
| public.multiplix_dispatches | 0 | 104.0 KB | 8.0 KB | 88.0 KB | 0 | 1 | ~1.4k |  |
| public.profiles | 4 | 104.0 KB | 8.0 KB | 56.0 KB | 0 | ~1M | ~1M |  |
| public.talkx_blacklist | 0 | 104.0 KB | 0 B | 96.0 KB | 0 | 1 | 0 |  |
| public.campaign_contacts | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 1 | 0 |  |
| public.catalog_send_events | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 1 | 0 |  |
| public.gmail_accounts | 1 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~50 | 0 |  |
| public.goals_configurations | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 1 | 6 |  |
| public.login_attempts | 3 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.team_messages | 4 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | ~40 | 0 |  |
| public.copilot_retention_aggregates | ~50 | 88.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.acesso_usuario | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.ai_model_prices | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | ~2.1k |  |
| public.campaigns | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.cliente_respondeu_outbox | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | ~120 |  |
| public.external_message_log | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | ~30 |  |
| public.goals_configuration_history | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.link_preview_cache | 0 | 80.0 KB | 16.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.multiplix_recipients | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~310 | ~570 |  |
| public.talkx_ai_requests | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.talkx_segments | 1 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.talkx_template_versions | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.talkx_templates | 5 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.tarefa_inbox | 0 | 80.0 KB | 32.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public._zapp_fn_before | ~350 | 72.0 KB | 64.0 KB | 0 B | 0 | 1 |  |  |
| public.edge_rate_limits | ~20 | 72.0 KB | 16.0 KB | 16.0 KB | ~40 | ~20 | ~2.2k | 2026-12-22 |
| public.favorite_contacts | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.multiplix_delivery_items | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | ~20 | ~120 |  |
| public.pinned_conversations | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 1 | 0 |  |
| public.queue_members | 4 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~614k | 2 |  |
| public.tarefas | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | 1 | 0 |  |
| public.team_conversation_members | 4 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | ~40 | ~70 |  |
| public.webhook_failures | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | 1 | 0 |  |
| public.agent_presence | 6 | 64.0 KB | 8.0 KB | 16.0 KB | 5 | ~280 | ~260 | 2026-12-22 |
| public.ai_conversation_tags | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.catalog_rate_limits | 4 | 64.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.csat_surveys | 0 | 64.0 KB | 0 B | 56.0 KB | 0 | 1 | ~600 |  |
| public.email_labels | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.performance_snapshots | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.reconnection_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.scheduled_report_configs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | ~240 |  |
| public.security_acl_alerts | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | ~20 |  |
| public.sla_rules | 0 | 64.0 KB | 0 B | 56.0 KB | 0 | 1 | ~48.8k |  |
| public.talkx_compra_evento | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.talkx_data_jobs | 3 | 64.0 KB | 8.0 KB | 16.0 KB | 2 | ~40 | 0 |  |
| public.talkx_suppression_reasons | 6 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.tarefa_motivos_cancelamento | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.webauthn_challenges | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.whatsapp_flows | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.chatbot_executions | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 1 | 0 |  |
| public.contact_notes | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 3 | 0 |  |
| public.instance_pauses | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 1 | 0 |  |
| public.link_preview_cache_metrics | ~50 | 56.0 KB | 16.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.role_permissions | ~60 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 3 | 0 |  |
| public.talkx_segment_count_history | 0 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.tarefa_robo_execucoes | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 1 | ~240 |  |
| public.tarefa_robos | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 1 | ~240 |  |
| public.team_message_receipts | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 1 | 0 |  |
| public.user_roles | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~248k | ~10 |  |
| public.ai_providers | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~120 | 0 |  |
| public.ai_usage_outbox | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | ~20 |  |
| public.auto_close_config | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | 0 |  |
| public.chatbot_flows | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 1 | 0 |  |
| public.cliente_respondeu_endpoints | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~190 | 0 |  |
| public.department_invitations | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 1 | 0 |  |
| public.department_invites | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 1 | 0 |  |
| public.departments | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 1 |  |
| public.evento_inbox | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.external_collaborators | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.external_groups | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.external_project_keys | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 4 | 0 |  |
| public.feature_flags | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | ~630 |  |
| public.geo_blocking_settings | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.global_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 3 | ~350 |  |
| public.knowledge_base_articles | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 3 | 0 |  |
| public.permissions | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 3 | ~20 |  |
| public.products | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 1 | 0 |  |
| public.queues | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | 0 |  |
| public.regras_tarefa | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 1 | 0 |  |
| public.scheduled_messages | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~240 | ~240 |  |
| public.scheduled_report_attempts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.sla_configurations | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~48.8k | 0 |  |
| public.talkx_conversions | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 1 | 0 |  |
| public.talkx_links | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 1 | 0 |  |
| public.talkx_optout_keywords | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~80 | 0 |  |
| public.user_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 7 |  |
| public.agent_visibility_grants | 0 | 40.0 KB | 0 B | 40.0 KB | 0 | 1 | 9 |  |
| public.automation_executions | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.blocked_ips | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.contact_protection_policy | 1 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.conversation_snoozes | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.message_reports | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.multiplix_events | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.multiplix_voice_assets | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.nps_surveys | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.password_reset_requests | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.query_telemetry | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.rate_limit_logs | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.sales_deals | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.search_events | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.sicoob_contact_mapping | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.talkx_delivery_log | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.talkx_link_clicks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.talkx_test_sends | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.tarefa_feriados | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.team_message_reactions | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.whisper_messages | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public._rb_message_reactions_one_per_agent_20261107121000 | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public._zapp_mig133_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.acesso_papeis | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.agent_skills | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.ai_alert_thresholds | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | ~90 |  |
| public.ai_capability_blocks | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.allowed_countries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.app_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | ~100 |  |
| public.audio_meme_favorites | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.blocked_countries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.catalog_favorites | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.channel_connections | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| public.channel_routing_rules | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.client_wallet_rules | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | ~200 |  |
| public.contact_block_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.contact_custom_fields | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.conversation_memory | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| public.conversation_ownership | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.crisis_room_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.csat_auto_config | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.deal_activities | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.department_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.email_signatures | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.entity_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.evento_destinos | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.evento_publicacao_falha | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.external_projects | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.followup_executions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.followup_sequences | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.gmail_oauth_states | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.ip_whitelist | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.message_pins | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public.multiplix_blocks | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.ops_alert_thresholds | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | ~100 |  |
| public.outbox | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.outbox_events | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.passkey_credentials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.pode_fechar_sinais | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.qr_attempts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.queue_skill_requirements | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.rate_limit_configs | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.sales_pipeline_stages | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.saved_filters | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.searchbox_budget_alert_cron | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.talkx_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | ~290 |  |
| public.talkx_campaign_segments | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.talkx_segment_fields | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.talkx_segment_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.talkx_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | ~860 |  |
| public.talkx_storage_purge_queue | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | ~240 |  |
| public.talkx_template_variants | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.tarefa_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_quadros | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.voice_command_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.voip_profile_credentials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.whatsapp_connection_queues | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 1 | 0 |  |
| public._rb_message_reactions_contato_20261007001008 | 0 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.automations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~590 | 0 |  |
| public.away_message_log | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.away_messages | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | ~50 |  |
| public.business_hours | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.campaign_ab_variants | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.city_whitelist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.contact_consent_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.contact_identity_map | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.copilot_feedback | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.copilot_objection_catalog | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.external_channel_routing | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | ~20 |  |
| public.followup_steps | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.knowledge_base_chunks | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.knowledge_base_files | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.message_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.meta_capi_events | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.mfa_backup_codes | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.mfa_sessions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.multiplix_audience_members | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.multiplix_audiences | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.multiplix_voice_grants | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.number_reputation | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.outbox_entregas | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | ~480 |  |
| public.playbooks | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.queue_alert_dismissals | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.queue_positions | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| public.talkx_crm_link_issues | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.talkx_help_views | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.talkx_segment_library_history | 0 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.talkx_test_send_claims | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_anexos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_checklist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_colunas | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_comentarios | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_eventos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_papeis_vagos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_robo_passos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.team_message_mentions | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 1 | 0 |  |
| public.training_sessions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.user_service_accounts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.webhook_rate_limits | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.whatsapp_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| _bkp_261023.global_settings | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 1 |  |  |
| _bkp_261023.team_messages | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 1 |  |  |
| _bkp_261023.user_settings | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 1 |  |  |
| public.agent_mini_game_xp_daily | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.assistant_profiles | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.connection_alert_preferences | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | 9 | 2 |  |
| public.copilot_help_requests | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.copilot_learning_moments | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.copilot_outcomes | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.copilot_usage | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.custom_emojis | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.message_favorites | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.queue_goals | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.scheduled_reports | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.searchbox_budget_alert_emails | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.tarefa_carteira | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.tarefa_modelos_aviso | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.tarefa_robo_versoes | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.tarefa_rodizio_posicao | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.tarefa_times_dp | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.team_chat_media_acl_r2_db_020_rb | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| _bkp_261023.agent_stats | 0 | 8.0 KB | 8.0 KB | 0 B | 0 | 1 |  |  |
| _bkp_261023.csat_surveys | 0 | 8.0 KB | 0 B | 0 B | 0 | 1 |  |  |
| public.copilot_conversation_scores | 0 | 8.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.copilot_seller_settings | 0 | 8.0 KB | 0 B | 8.0 KB | 0 | 1 | ~140 |  |
| public.sla_alert_preferences | 0 | 8.0 KB | 0 B | 8.0 KB | 0 | 1 | 2 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| idx_ai_usage_logs_function_name | public.ai_usage_logs | 488.0 KB |
| idx_ai_usage_logs_job_id | public.ai_usage_logs | 1.3 MB |
| idx_ai_usage_logs_profile_id | public.ai_usage_logs | 520.0 KB |
| idx_ai_usage_logs_request_id | public.ai_usage_logs | 472.0 KB |
| idx_ai_usage_logs_status | public.ai_usage_logs | 488.0 KB |
| idx_ai_usage_logs_user_id | public.ai_usage_logs | 520.0 KB |
| idx_audit_logs_action_created_at | public.audit_logs | 4.8 MB |
| idx_audit_logs_created_at | public.audit_logs | 3.5 MB |
| idx_audit_logs_details_path_ops | public.audit_logs | 200.0 KB |
| idx_contact_deletion_audit_contact | public.contact_deletion_audit | 80.0 KB |
| idx_contacts_ai_projection_analysis_id | public.contacts | 72.0 KB |
| idx_contacts_anonymization_due | public.contacts | 168.0 KB |
| idx_contacts_assigned_to | public.contacts | 88.0 KB |
| idx_contacts_channel_connection_id | public.contacts | 72.0 KB |
| idx_contacts_contact_type | public.contacts | 80.0 KB |
| idx_contacts_name_asc | public.contacts | 312.0 KB |
| idx_contacts_phone_search_digits_trgm | public.contacts | 448.0 KB |
| idx_contacts_talkx_audience_eligible | public.contacts | 184.0 KB |
| idx_contacts_updated_at | public.contacts | 344.0 KB |
| idx_contacts_whatsapp_connection_id | public.contacts | 88.0 KB |
| idx_conversation_events_contact | public.conversation_events | 192.0 KB |
| idx_conversation_events_contact_id | public.conversation_events | 120.0 KB |
| idx_copilot_insights_created_at | public.copilot_insights | 904.0 KB |
| idx_copilot_insights_profile | public.copilot_insights | 792.0 KB |
| idx_copilot_insights_session_time | public.copilot_insights | 1.5 MB |
| email_attachments_filename_trgm_idx | public.email_attachments | 11.4 MB |
| idx_email_attachments_email_message_id | public.email_attachments | 904.0 KB |
| email_messages_body_text_trgm_idx | public.email_messages | 17.0 MB |
| idx_email_messages_date | public.email_messages | 160.0 KB |
| idx_email_messages_gmail_account_id | public.email_messages | 72.0 KB |
| idx_email_messages_thread_date | public.email_messages | 200.0 KB |
| idx_email_messages_thread_id | public.email_messages | 136.0 KB |
| idx_email_threads_account_date | public.email_threads | 192.0 KB |
| idx_email_threads_last_message | public.email_threads | 120.0 KB |
| idx_messages_anonymization_due | public.messages | 2.4 MB |
| idx_messages_contact_media | public.messages | 800.0 KB |
| idx_messages_content_trgm | public.messages | 12.2 MB |
| idx_messages_media_url_trgm | public.messages | 9.7 MB |
| idx_messages_read_sender | public.messages | 1.2 MB |
| idx_messages_transcription_trgm | public.messages | 896.0 KB |
| idx_messages_whatsapp_connection_id | public.messages | 1.2 MB |
| talkx_contact_attributes_owner_idx | public.talkx_contact_attributes | 80.0 KB |
| idx_talkx_recipients_campaign_id | public.talkx_recipients | 88.0 KB |
| idx_talkx_recipients_campaign_segment_status | public.talkx_recipients | 88.0 KB |
| idx_talkx_recipients_campaign_status | public.talkx_recipients | 88.0 KB |
| idx_talkx_recipients_claimable | public.talkx_recipients | 616.0 KB |
| idx_talkx_recipients_replied_at | public.talkx_recipients | 72.0 KB |
| idx_talkx_recipients_reply_message_id | public.talkx_recipients | 72.0 KB |
| idx_talkx_recipients_sent_at | public.talkx_recipients | 72.0 KB |
| idx_talkx_recipients_variant_id | public.talkx_recipients | 72.0 KB |


## Storage

_nenhum_


## Auth (agregados)

> ⚠️ Coleta de `auth` falhou nesta rodada (ver `errors.md`) — a tabela abaixo pode estar zerada por falha de coleta, não por ausência real de usuários.


| métrica | valor |
|---|---|
| usuários (~) |  |
| confirmados (~) |  |
| criados últimos 30d (~) |  |

_nenhum_


## Consultas mais custosas (pg_stat_statements, desde o último reset)
| role | chamadas (~) | total ms (~) | média ms | query |
|---|---|---|---|---|
| snapshot_reader | 4 | ~1.9k | 473.80 | `SELECT table_schema AS schema, table_name AS "table", column_name AS "column", grantee, string_agg(privilege_type, $1 ORDER BY privilege_type) AS privileges FROM information_schema.column_privileges cp WHERE grantee NOT ` |
| snapshot_reader | 4 | ~1.8k | 439.09 | `SELECT jobid, runid, status, start_time, end_time, EXTRACT($2 FROM (end_time - start_time))::numeric(10,2) AS seconds, left(return_message, $3) AS return_message FROM (SELECT *, row_number() OVER (PARTITION BY jobid ORDE` |
| snapshot_reader | 4 | ~870 | 217.27 | `SELECT e.extname AS name, e.extversion AS version, n.nspname AS schema, (SELECT default_version FROM pg_available_extensions a WHERE a.name = e.extname) AS available_version FROM pg_extension e JOIN pg_namespace n ON n.o` |
| snapshot_reader | 4 | ~580 | 143.71 | `SELECT n.nspname AS schema, p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args, pg_get_function_result(p.oid) AS returns, l.lanname AS language, CASE p.prokind WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 TH` |
| snapshot_reader | 4 | ~560 | 141.27 | `SELECT n.nspname AS schema, c.relname AS name, GREATEST(c.reltuples::bigint, $1) AS est_rows, pg_total_relation_size(c.oid) AS total_bytes, pg_relation_size(c.oid) AS heap_bytes, pg_indexes_size(c.oid) AS index_bytes, s.` |
| snapshot_reader | 4 | ~450 | 113.22 | `SELECT n.nspname AS schema, c.relname AS "table", a.attnum AS position, a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type, NOT a.attnotnull AS nullable, pg_get_expr(d.adbin, d.adrelid) AS "default", NULLIF(` |
| snapshot_reader | 4 | ~440 | 109.04 | `SELECT version, name, statements FROM supabase_migrations.schema_migrations ORDER BY version` |
| snapshot_reader | 4 | ~340 | 85.06 | `SELECT n.nspname AS schema, t.relname AS "table", ic.relname AS name, pg_get_indexdef(ix.indexrelid) AS definition, ix.indisunique AS is_unique, ix.indisprimary AS is_primary, ix.indisvalid AS is_valid, am.amname AS meth` |
| snapshot_reader | 4 | ~260 | 66.04 | `SELECT n.nspname AS schema, c.relname AS "table", con.conname AS name, CASE con.contype WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 WHEN $7 THEN $8 WHEN $9 THEN $10 ELSE con.contype::text END AS type, pg_get_constrai` |
| snapshot_reader | 4 | ~260 | 65.35 | `SELECT table_schema AS schema, table_name AS "table", grantee, string_agg(privilege_type, $1 ORDER BY privilege_type) AS privileges FROM information_schema.role_table_grants WHERE grantee NOT IN ($2, $3, $4, $5, $6, $7, ` |
| snapshot_reader | 4 | ~250 | 61.92 | `SELECT n.nspname AS schema, c.relname AS sequence, r.rolname AS grantee, concat_ws($1, CASE WHEN has_sequence_privilege(r.oid, c.oid, $2) THEN $3 END, CASE WHEN has_sequence_privilege(r.oid, c.oid, $4) THEN $5 END, CASE ` |
| snapshot_reader | 4 | ~220 | 55.49 | `SELECT n.nspname AS schema, c.relname AS name, CASE c.relkind WHEN $1 THEN $2 ELSE $3 END AS kind, pg_get_viewdef(c.oid, $4) AS definition, c.reloptions AS options, pg_get_userbyid(c.relowner) AS owner, obj_description(c` |
| snapshot_reader | 4 | ~200 | 49.28 | `SELECT schemaname AS schema, tablename AS "table", policyname AS name, coalesce(qual, $1) \|\| $2 \|\| coalesce(with_check, $3) AS expr FROM pg_policies WHERE schemaname NOT IN ($4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $1` |
| snapshot_reader | 4 | ~190 | 47.19 | `SELECT n.nspname AS schema, c.relname AS name, CASE c.relkind WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 END AS kind, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced, pg_get_userbyid(c.relowner)` |
| snapshot_reader | 4 | ~180 | 43.79 | `SELECT schemaname AS schema, tablename AS "table", policyname AS name, permissive, roles, cmd, qual AS "using", with_check FROM pg_policies WHERE schemaname NOT IN ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator |  | 9 |
| pgbouncer |  | 1 |
| postgres |  | 1 |
| snapshot_reader | active | 1 |
| supabase_admin |  | 2 |
| supabase_auth_admin |  | 1 |
