# Métricas (voláteis — mudam sem alteração de schema)

Valores aproximados de propósito, para não gerar commits a cada coleta. Fora de `snapshot.json`; o bruto está em `stats.json`.

## Banco

| métrica | valor |
|---|---|
| tamanho | 623.7 MB |
| schema public | 460.0 MB |
| schema _bkp_261023 | 3.6 MB |
| schema ops | 184.0 KB |


## Tabelas (ordenadas por tamanho)

| tabela | linhas (~) | total | heap | índices | linhas mortas (~) | seq scans (~) | idx scans (~) | último autovacuum |
|---|---|---|---|---|---|---|---|---|
| public.email_attachments | ~71.5k | 138.6 MB | 61.6 MB | 76.9 MB | 0 | 4 | 6 |  |
| public.messages | ~97.3k | 89.1 MB | 24.5 MB | 64.5 MB | ~1.3k | ~130 | ~1.1M | 2026-12-17 |
| public.email_messages | ~3.2k | 58.4 MB | 4.2 MB | 17.9 MB | 0 | ~90 | ~380 |  |
| public.audit_logs | ~89.1k | 38.8 MB | 25.6 MB | 13.2 MB | ~10 | ~20 | ~110 |  |
| public.ai_usage_logs | ~44.5k | 32.4 MB | 25.1 MB | 7.3 MB | 0 | ~20 | ~51.6k | 2026-12-16 |
| public.ai_jobs | ~38.9k | 31.6 MB | 22.4 MB | 9.1 MB | ~3.1k | ~30.1k | ~319.8k | 2026-12-16 |
| public.copilot_insights | ~67.5k | 28.7 MB | 23.4 MB | 5.3 MB | 0 | ~20 | ~6.3k | 2026-12-16 |
| public.ai_budget_reservations | ~17.7k | 6.5 MB | 3.3 MB | 3.1 MB | ~540 | ~920 | ~56.7k | 2026-12-16 |
| public.contacts | ~5.8k | 5.1 MB | 1.9 MB | 3.2 MB | ~90 | ~24.7k | ~117.4M | 2026-12-15 |
| public.talkx_recipients | ~8.2k | 3.5 MB | 1.2 MB | 2.3 MB | 0 | ~10 | ~401.6k |  |
| public.notifications | ~2.7k | 2.5 MB | 1.7 MB | 792.0 KB | ~100 | ~10 | ~61.2k | 2026-12-14 |
| public.email_threads | ~2.5k | 2.2 MB | 1.5 MB | 680.0 KB | 0 | ~210 | ~180.5k |  |
| public.conversation_events | ~3.7k | 1.6 MB | 744.0 KB | 904.0 KB | ~490 | ~20 | ~41.5k |  |
| _bkp_261023.schema_migrations | ~920 | 1.5 MB | 1.0 MB | 0 B | 0 | 8 |  |  |
| public.conversation_sla | ~4.2k | 1.5 MB | 768.0 KB | 712.0 KB | ~40 | ~21.9k | ~679.1k |  |
| public.copilot_sessions | ~1.6k | 1.2 MB | 928.0 KB | 248.0 KB | ~220 | ~230 | ~126.3k | 2026-12-17 |
| _bkp_261023.contacts | ~3.7k | 1.2 MB | 1.1 MB | 0 B | 0 | ~10 |  |  |
| public.sla_violations | ~1.3k | 1.1 MB | 752.0 KB | 336.0 KB | 0 | ~4.5k | ~37.2M | 2026-12-17 |
| public.talkx_contact_attributes | ~4.7k | 1.1 MB | 480.0 KB | 600.0 KB | ~210 | ~60 | ~5k | 2026-11-30 |
| public.crm_sync_outbox | ~680 | 816.0 KB | 472.0 KB | 304.0 KB | ~40 | ~170 | ~36.6k | 2026-12-15 |
| public.stickers | ~1.9k | 752.0 KB | 624.0 KB | 96.0 KB | 3 | ~600 | 0 |  |
| public.connection_health_logs | ~2k | 632.0 KB | 232.0 KB | 360.0 KB | ~40 | ~20 | ~9.7k | 2026-12-17 |
| _bkp_261023.functions_before | ~360 | 600.0 KB | 512.0 KB | 0 B | 0 | 8 |  |  |
| public.sla_alert_events | ~1.2k | 528.0 KB | 152.0 KB | 336.0 KB | ~80 | ~8.2k | ~972.7k | 2026-12-12 |
| public.warroom_alerts | ~1.1k | 464.0 KB | 272.0 KB | 152.0 KB | ~80 | ~20 | ~18.5k | 2026-12-13 |
| public.contact_deletion_audit | ~720 | 384.0 KB | 176.0 KB | 176.0 KB | 0 | ~20 | 0 |  |
| public.talkx_campaigns | ~10 | 336.0 KB | 8.0 KB | 320.0 KB | 0 | ~189.1k | ~6.1k |  |
| public.conversation_tasks | 3 | 280.0 KB | 8.0 KB | 232.0 KB | 0 | ~30.6k | ~620 |  |
| _bkp_261023.policies_before | ~460 | 264.0 KB | 256.0 KB | 0 B | 0 | 8 |  |  |
| public.security_alerts | ~120 | 240.0 KB | 144.0 KB | 64.0 KB | 0 | ~20 | ~26.8k |  |
| public.audio_memes | ~540 | 232.0 KB | 144.0 KB | 56.0 KB | 0 | ~10 | 0 |  |
| public.message_reactions | ~110 | 216.0 KB | 16.0 KB | 160.0 KB | 0 | ~650 | ~70 |  |
| public.whatsapp_groups | ~190 | 216.0 KB | 120.0 KB | 64.0 KB | 0 | ~180 | ~20 |  |
| public.conversation_closures | ~220 | 208.0 KB | 32.0 KB | 136.0 KB | ~40 | ~840 | ~7.6k |  |
| public.whatsapp_connections | 2 | 200.0 KB | 32.0 KB | 96.0 KB | ~20 | ~6.3k | ~222.9k |  |
| ops.hermes_change_log | 0 | 184.0 KB | 16.0 KB | 64.0 KB | 0 | 6 | 0 |  |
| public.user_sessions | ~120 | 184.0 KB | 48.0 KB | 96.0 KB | 3 | ~80 | ~88.7M |  |
| public.calls | ~20 | 168.0 KB | 16.0 KB | 120.0 KB | 2 | ~12.3k | ~20 |  |
| public.catalog_rate_limit_hits | ~200 | 168.0 KB | 72.0 KB | 56.0 KB | ~30 | ~20 | ~60 |  |
| public.message_attempts | ~160 | 152.0 KB | 48.0 KB | 72.0 KB | 0 | ~30 | ~20 |  |
| public.talkx_campaign_events | 0 | 136.0 KB | 40.0 KB | 64.0 KB | 0 | ~20 | 0 |  |
| public.crm_contact_links | ~50 | 128.0 KB | 24.0 KB | 72.0 KB | 0 | ~70 | ~1.3k |  |
| public.conversation_analyses | 0 | 120.0 KB | 8.0 KB | 104.0 KB | 0 | ~20 | ~60 |  |
| public.agent_achievements | ~110 | 112.0 KB | 24.0 KB | 56.0 KB | 0 | ~10 | ~100 |  |
| public.ai_usage_incidents | ~30 | 112.0 KB | 16.0 KB | 64.0 KB | 3 | ~120 | ~280 |  |
| public.reminders | 1 | 112.0 KB | 8.0 KB | 96.0 KB | 0 | ~20 | 0 |  |
| public.team_conversations | 2 | 112.0 KB | 8.0 KB | 96.0 KB | 0 | ~370 | 0 |  |
| public.user_devices | ~140 | 112.0 KB | 32.0 KB | 48.0 KB | 2 | ~20 | 6 |  |
| public.agent_stats | ~10 | 104.0 KB | 24.0 KB | 48.0 KB | ~20 | ~20 | ~30.8k | 2026-12-17 |
| public.multiplix_dispatches | 0 | 104.0 KB | 8.0 KB | 88.0 KB | 4 | ~130 | ~207k |  |
| public.profiles | 4 | 104.0 KB | 8.0 KB | 56.0 KB | 2 | ~123.8M | ~78.2M |  |
| public.talkx_blacklist | 0 | 104.0 KB | 0 B | 96.0 KB | 0 | ~20 | ~80.6k |  |
| public.campaign_contacts | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 1 | ~20 | 5 |  |
| public.catalog_send_events | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | ~20 | ~70 |  |
| public.gmail_accounts | 1 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~6.5k | 0 |  |
| public.goals_configurations | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 1 | ~20 | ~790 |  |
| public.login_attempts | 3 | 96.0 KB | 8.0 KB | 48.0 KB | 2 | ~40 | 0 |  |
| public.team_messages | 4 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | ~2k | 0 |  |
| public.copilot_retention_aggregates | ~50 | 88.0 KB | 8.0 KB | 48.0 KB | 2 | ~40 | ~180 | 2026-11-26 |
| public.ai_model_prices | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~20 | ~146.2k |  |
| public.campaigns | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 2 | ~20 | 3 |  |
| public.cliente_respondeu_outbox | 0 | 80.0 KB | 8.0 KB | 64.0 KB | ~40 | ~20 | ~1.6k |  |
| public.edge_rate_limits | ~10 | 80.0 KB | 24.0 KB | 16.0 KB | ~40 | ~2.1k | ~302.3k | 2026-12-17 |
| public.external_message_log | 0 | 80.0 KB | 8.0 KB | 64.0 KB | ~20 | ~150 | ~70 |  |
| public.goals_configuration_history | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 7 | 4 |  |
| public.multiplix_recipients | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 8 | ~42.5k | ~98.7k |  |
| public.talkx_ai_requests | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~20 | 1 |  |
| public.talkx_segments | 1 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~140 | 0 |  |
| public.talkx_template_versions | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | 0 |  |
| public.talkx_templates | 5 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~20 | 0 |  |
| public._zapp_fn_before | ~350 | 72.0 KB | 64.0 KB | 0 B | 0 | ~10 |  |  |
| public.favorite_contacts | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | ~540 |  |
| public.multiplix_delivery_items | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | ~2.7k | ~15.2k |  |
| public.pinned_conversations | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | ~280 |  |
| public.queue_members | 4 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~47M | 0 |  |
| public.tarefas | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | ~10 | 0 |  |
| public.team_conversation_members | 4 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | ~1.5k | ~460 |  |
| public.webhook_failures | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 1 | ~20 | 3 |  |
| public.agent_presence | 6 | 64.0 KB | 8.0 KB | 16.0 KB | ~30 | ~23.6k | ~8.4k | 2026-12-07 |
| public.ai_conversation_tags | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.catalog_rate_limits | 4 | 64.0 KB | 8.0 KB | 16.0 KB | 0 | ~20 | 0 |  |
| public.csat_surveys | 0 | 64.0 KB | 0 B | 56.0 KB | 0 | ~30 | ~31.3k |  |
| public.email_labels | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~30 | 0 |  |
| public.link_preview_cache | 0 | 64.0 KB | 8.0 KB | 32.0 KB | ~10 | ~200 | ~160 | 2026-12-16 |
| public.performance_snapshots | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.reconnection_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 3 | ~10 | ~90 |  |
| public.scheduled_report_configs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | ~10 | ~2.6k | ~25.4k |  |
| public.security_acl_alerts | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | ~3k |  |
| public.sla_rules | 0 | 64.0 KB | 0 B | 56.0 KB | 0 | ~10 | ~19.1M |  |
| public.talkx_data_jobs | 3 | 64.0 KB | 8.0 KB | 16.0 KB | ~50 | ~1.3k | ~620 | 2026-12-14 |
| public.talkx_suppression_reasons | 6 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~20 | 0 |  |
| public.tarefa_motivos_cancelamento | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 3 | 1 |  |
| public.webauthn_challenges | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 1 | ~10 | 1 |  |
| public.whatsapp_flows | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.chatbot_executions | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | ~30 | 0 |  |
| public.contact_notes | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | ~20 | ~100 |  |
| public.instance_pauses | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | ~10 | 3 |  |
| public.link_preview_cache_metrics | ~50 | 56.0 KB | 16.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.role_permissions | ~60 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~450 | 0 |  |
| public.talkx_segment_count_history | 0 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 3 | ~10 |  |
| public.tarefa_robo_execucoes | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 9 | ~1.6k |  |
| public.tarefa_robos | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 9 | ~1.6k |  |
| public.team_message_receipts | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | ~10 | 8 |  |
| public.user_roles | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~25.8M | ~930 |  |
| public.ai_providers | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~24.5k | 0 |  |
| public.ai_usage_outbox | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~3.1k |  |
| public.auto_close_config | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 2 | ~1k | 0 |  |
| public.chatbot_flows | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~30 | 0 |  |
| public.cliente_respondeu_endpoints | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 3 | ~3.4k | ~10 |  |
| public.department_invitations | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~10 | 0 |  |
| public.department_invites | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~20 | 0 |  |
| public.departments | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | ~80 |  |
| public.external_collaborators | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 7 | ~2.8k | ~2.9k |  |
| public.external_groups | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 1 | ~20 | ~40 |  |
| public.external_project_keys | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~120 | 7 |  |
| public.feature_flags | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~200 | ~95.4k |  |
| public.geo_blocking_settings | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~360 | 0 |  |
| public.global_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~40.7k |  |
| public.knowledge_base_articles | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~30 | 0 |  |
| public.permissions | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~180 | ~8.1k |  |
| public.products | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~20 | 0 |  |
| public.queues | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~14.4M | 1 |  |
| public.regras_tarefa | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 6 | 0 |  |
| public.scheduled_messages | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~30.5k | ~30.5k |  |
| public.scheduled_report_attempts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 2 | ~10 | 1 |  |
| public.sla_configurations | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~19.1M | 0 |  |
| public.talkx_conversions | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~70 | 2 |  |
| public.talkx_links | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~10 | 0 |  |
| public.talkx_optout_keywords | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 7 | ~8k | 3 |  |
| public.user_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~370 |  |
| public.acesso_usuario | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 7 | 0 |  |
| public.agent_visibility_grants | 0 | 40.0 KB | 0 B | 40.0 KB | 0 | ~10 | 0 |  |
| public.automation_executions | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 9 | 0 |  |
| public.blocked_ips | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~20 | ~350 |  |
| public.contact_protection_policy | 1 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | 0 |  |
| public.conversation_snoozes | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | ~280 |  |
| public.message_reports | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.multiplix_events | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.multiplix_voice_assets | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~30 | 0 |  |
| public.nps_surveys | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~20 | 0 |  |
| public.password_reset_requests | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.query_telemetry | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.rate_limit_logs | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~20 | 5 |  |
| public.sales_deals | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~30 | ~190 |  |
| public.search_events | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | ~20 |  |
| public.sicoob_contact_mapping | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~20 | 0 |  |
| public.talkx_delivery_log | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~40 | 0 |  |
| public.talkx_link_clicks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~30 | 0 |  |
| public.talkx_test_sends | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~20 | 0 |  |
| public.tarefa_feriados | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 9 | 0 |  |
| public.team_message_reactions | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 2 |  |
| public.whisper_messages | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public._rb_message_reactions_one_per_agent_20261107121000 | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~20 | 0 |  |
| public._zapp_mig133_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.acesso_papeis | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.agent_skills | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.ai_alert_thresholds | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 5 | ~3.7k |  |
| public.ai_capability_blocks | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 2 | ~40 |  |
| public.allowed_countries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.app_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~20 | ~10.6k |  |
| public.audio_meme_favorites | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 9 | 0 |  |
| public.blocked_countries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.catalog_favorites | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~10 |  |
| public.channel_connections | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.channel_routing_rules | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.client_wallet_rules | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~3.7k |  |
| public.contact_block_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.contact_custom_fields | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 1 |  |
| public.conversation_memory | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | ~250 |  |
| public.crisis_room_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.csat_auto_config | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.deal_activities | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.department_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.email_signatures | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.entity_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.evento_destinos | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 3 |  |
| public.evento_publicacao_falha | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| public.external_projects | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~20 | ~20 |  |
| public.followup_executions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~850 | 0 |  |
| public.followup_sequences | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~220 | 0 |  |
| public.gmail_oauth_states | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.ip_whitelist | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~350 |  |
| public.message_pins | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.multiplix_blocks | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.ops_alert_thresholds | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 6 | ~5.2k |  |
| public.outbox | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~60 | 0 |  |
| public.outbox_events | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 3 |  |
| public.passkey_credentials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 1 |  |
| public.pode_fechar_sinais | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 2 |  |
| public.qr_attempts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~20 |  |
| public.queue_skill_requirements | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.rate_limit_configs | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~360 | 0 |  |
| public.sales_pipeline_stages | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~180 | 0 |  |
| public.saved_filters | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~60 |  |
| public.searchbox_budget_alert_cron | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.talkx_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~36.6k |  |
| public.talkx_campaign_segments | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.talkx_segment_fields | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~20 | 2 |  |
| public.talkx_segment_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.talkx_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 7 | ~40 | ~115.8k |  |
| public.talkx_storage_purge_queue | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~30.5k |  |
| public.talkx_template_variants | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.tarefa_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 3 | 3 |  |
| public.tarefa_quadros | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.voice_command_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 2 |  |
| public.voip_profile_credentials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~30 | ~10 |  |
| public.whatsapp_connection_queues | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public._rb_message_reactions_contato_20261007001008 | 0 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.automations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~37.5k | 0 |  |
| public.away_message_log | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | ~10 | 1 |  |
| public.away_messages | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | ~630 |  |
| public.business_hours | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | ~10 | 1 |  |
| public.campaign_ab_variants | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.city_whitelist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.contact_consent_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 5 | 0 |  |
| public.contact_identity_map | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.copilot_feedback | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.copilot_objection_catalog | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.evento_inbox | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.external_channel_routing | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | ~2.9k |  |
| public.followup_steps | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.knowledge_base_chunks | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 5 | 0 |  |
| public.knowledge_base_files | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.message_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 0 |  |
| public.meta_capi_events | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.mfa_backup_codes | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.mfa_sessions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.multiplix_audience_members | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.multiplix_audiences | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | ~10 |  |
| public.multiplix_voice_grants | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 3 |  |
| public.number_reputation | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.outbox_entregas | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | ~3.1k |  |
| public.playbooks | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.queue_alert_dismissals | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.queue_positions | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | ~540 | 0 |  |
| public.talkx_crm_link_issues | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 5 | 0 |  |
| public.talkx_help_views | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.talkx_segment_library_history | 0 | 24.0 KB | 8.0 KB | 16.0 KB | ~10 | ~20 | ~30 |  |
| public.talkx_test_send_claims | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | ~20 |  |
| public.tarefa_anexos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| public.tarefa_checklist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.tarefa_colunas | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.tarefa_comentarios | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| public.tarefa_eventos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.tarefa_papeis_vagos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| public.tarefa_robo_passos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| public.team_message_mentions | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 7 | 0 |  |
| public.training_sessions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.user_service_accounts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.webhook_rate_limits | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.whatsapp_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| _bkp_261023.global_settings | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 9 |  |  |
| _bkp_261023.team_messages | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 8 |  |  |
| _bkp_261023.user_settings | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 8 |  |  |
| public.agent_mini_game_xp_daily | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~20 | 0 |  |
| public.assistant_profiles | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.connection_alert_preferences | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | ~3.2k | ~80 |  |
| public.conversation_ownership | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~20 | 2 |  |
| public.copilot_help_requests | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.copilot_learning_moments | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.copilot_outcomes | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.copilot_usage | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~20 | 0 |  |
| public.custom_emojis | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.message_favorites | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.queue_goals | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | ~90 | 0 |  |
| public.scheduled_reports | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.searchbox_budget_alert_emails | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.tarefa_carteira | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.tarefa_inbox | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| public.tarefa_modelos_aviso | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.tarefa_robo_versoes | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| public.tarefa_rodizio_posicao | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.tarefa_times_dp | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.team_chat_media_acl_r2_db_020_rb | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~20 | 0 |  |
| _bkp_261023.agent_stats | 0 | 8.0 KB | 8.0 KB | 0 B | 0 | 8 |  |  |
| _bkp_261023.csat_surveys | 0 | 8.0 KB | 0 B | 0 B | 0 | 8 |  |  |
| public.copilot_conversation_scores | 0 | 8.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.copilot_seller_settings | 0 | 8.0 KB | 0 B | 8.0 KB | 0 | ~10 | ~5.5k |  |
| public.sla_alert_preferences | 0 | 8.0 KB | 0 B | 8.0 KB | 0 | ~10 | ~80 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| idx_ai_usage_logs_profile_id | public.ai_usage_logs | 472.0 KB |
| idx_ai_usage_logs_user_id | public.ai_usage_logs | 472.0 KB |
| idx_audit_logs_details_path_ops | public.audit_logs | 200.0 KB |
| idx_contact_deletion_audit_contact | public.contact_deletion_audit | 80.0 KB |
| idx_contacts_channel_connection_id | public.contacts | 72.0 KB |
| idx_contacts_phone_search_digits_trgm | public.contacts | 448.0 KB |
| email_attachments_filename_trgm_idx | public.email_attachments | 11.4 MB |
| email_messages_body_text_trgm_idx | public.email_messages | 17.0 MB |
| idx_email_threads_account_date | public.email_threads | 192.0 KB |
| idx_messages_transcription_trgm | public.messages | 272.0 KB |
| talkx_contact_attributes_owner_idx | public.talkx_contact_attributes | 80.0 KB |
| idx_talkx_recipients_campaign_id | public.talkx_recipients | 88.0 KB |
| idx_talkx_recipients_campaign_segment_status | public.talkx_recipients | 88.0 KB |
| idx_talkx_recipients_campaign_status | public.talkx_recipients | 88.0 KB |
| idx_talkx_recipients_claimable | public.talkx_recipients | 616.0 KB |
| idx_talkx_recipients_reply_message_id | public.talkx_recipients | 72.0 KB |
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
| snapshot_reader | ~230 | ~166.6k | 715.03 | `SELECT jobid, runid, status, start_time, end_time, EXTRACT($2 FROM (end_time - start_time))::numeric(10,2) AS seconds, left(return_message, $3) AS return_message FROM (SELECT *, row_number() OVER (PARTITION BY jobid ORDE` |
| snapshot_reader | ~230 | ~102.7k | 440.61 | `SELECT table_schema AS schema, table_name AS "table", column_name AS "column", grantee, string_agg(privilege_type, $1 ORDER BY privilege_type) AS privileges FROM information_schema.column_privileges cp WHERE grantee NOT ` |
| snapshot_reader | ~230 | ~38.7k | 166.21 | `SELECT e.extname AS name, e.extversion AS version, n.nspname AS schema, (SELECT default_version FROM pg_available_extensions a WHERE a.name = e.extname) AS available_version FROM pg_extension e JOIN pg_namespace n ON n.o` |
| snapshot_reader | ~230 | ~29.1k | 125.10 | `SELECT n.nspname AS schema, p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args, pg_get_function_result(p.oid) AS returns, l.lanname AS language, CASE p.prokind WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 TH` |
| snapshot_reader | ~230 | ~27.7k | 118.76 | `SELECT n.nspname AS schema, c.relname AS name, GREATEST(c.reltuples::bigint, $1) AS est_rows, pg_total_relation_size(c.oid) AS total_bytes, pg_relation_size(c.oid) AS heap_bytes, pg_indexes_size(c.oid) AS index_bytes, s.` |
| snapshot_reader | ~230 | ~24.7k | 106.22 | `SELECT n.nspname AS schema, c.relname AS "table", a.attnum AS position, a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type, NOT a.attnotnull AS nullable, pg_get_expr(d.adbin, d.adrelid) AS "default", NULLIF(` |
| snapshot_reader | ~230 | ~24.3k | 104.19 | `SELECT version, name, statements FROM supabase_migrations.schema_migrations ORDER BY version` |
| snapshot_reader | ~230 | ~17.1k | 73.47 | `SELECT n.nspname AS schema, t.relname AS "table", ic.relname AS name, pg_get_indexdef(ix.indexrelid) AS definition, ix.indisunique AS is_unique, ix.indisprimary AS is_primary, ix.indisvalid AS is_valid, am.amname AS meth` |
| snapshot_reader | ~230 | ~16.1k | 69.17 | `SELECT n.nspname AS schema, c.relname AS name, CASE c.relkind WHEN $1 THEN $2 ELSE $3 END AS kind, pg_get_viewdef(c.oid, $4) AS definition, c.reloptions AS options, pg_get_userbyid(c.relowner) AS owner, obj_description(c` |
| snapshot_reader | ~230 | ~13.7k | 58.75 | `SELECT n.nspname AS schema, c.relname AS name, CASE c.relkind WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 END AS kind, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced, pg_get_userbyid(c.relowner)` |
| snapshot_reader | ~230 | ~13.3k | 56.99 | `SELECT n.nspname AS schema, c.relname AS "table", con.conname AS name, CASE con.contype WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 WHEN $7 THEN $8 WHEN $9 THEN $10 ELSE con.contype::text END AS type, pg_get_constrai` |
| snapshot_reader | ~230 | ~12.9k | 55.46 | `SELECT n.nspname AS schema, c.relname AS sequence, r.rolname AS grantee, concat_ws($1, CASE WHEN has_sequence_privilege(r.oid, c.oid, $2) THEN $3 END, CASE WHEN has_sequence_privilege(r.oid, c.oid, $4) THEN $5 END, CASE ` |
| snapshot_reader | ~230 | ~12.9k | 55.18 | `SELECT table_schema AS schema, table_name AS "table", grantee, string_agg(privilege_type, $1 ORDER BY privilege_type) AS privileges FROM information_schema.role_table_grants WHERE grantee NOT IN ($2, $3, $4, $5, $6, $7, ` |
| snapshot_reader | ~230 | ~10.5k | 44.89 | `SELECT schemaname AS schema, tablename AS "table", policyname AS name, permissive, roles, cmd, qual AS "using", with_check FROM pg_policies WHERE schemaname NOT IN ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,` |
| snapshot_reader | ~230 | ~8.7k | 37.55 | `SELECT n.nspname AS schema, p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.prosecdef AND n.nspname NOT IN ($1, $2, $3, $4, $5, $6` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator |  | 7 |
| pgbouncer |  | 2 |
| postgres |  | 1 |
| snapshot_reader | active | 1 |
| supabase_admin |  | 3 |
| supabase_storage_admin |  | 1 |
