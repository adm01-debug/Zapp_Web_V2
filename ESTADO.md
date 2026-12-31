# ESTADO.md — o que está ligado e quem chama

Mapa das Edge Functions do Zapp Web V2: **quem chama cada edge** e o que está ligado
de verdade no código da ponta do dia. Complementa `docs/architecture/edge-functions.md`
(que descreve *o que* cada edge faz); aqui a pergunta é *quem a dispara*.

Base: `dia/2026-12-21`. 114 edges com `index.ts` em `supabase/functions/`.

## Como manter

A guarda `scripts/ci/docs-estado-registry-convention.unit.mjs` recalcula esta tabela a
partir do código e falha quando:

* aparece uma edge nova que não está aqui (ou uma linha aponta para edge que não existe);
* uma âncora citada (`arquivo:linha`) deixa de conter o nome da edge — chamador removido;
* o grupo publicado deixa de ser o primeiro chamador na ordem A → B → C → D;
* uma edge marcada como **órfãs** passa a ter chamador, inclusive entrada externa em
  `supabase/config.toml` (ou vice-versa).

## Totais

| Grupo | Edges |
|---|---|
| A | 74 |
| B | 2 |
| C | 11 |
| D | 20 |
| E | 7 |
| **total** | **114** |

## Tabela

| Edge | Grupo | Âncora do chamador (arquivo:linha) |
|---|---|---|
| `ai-auto-tag` | B | `supabase/functions/assistant-gateway/index.ts:50` |
| `ai-briefing-comercial` | D | `supabase/config.toml:198` |
| `ai-churn-analysis` | A | `src/components/ai/ChurnPredictionDashboard.tsx:131` |
| `ai-classify-tickets` | A | `src/components/ai/AutoTicketClassifier.tsx:146` |
| `ai-conversation-analysis` | A | `src/components/inbox/AIConversationAssistant.tsx:120` · `supabase/functions/assistant-gateway/index.ts:51` |
| `ai-conversation-summary` | A | `src/components/inbox/ConversationSummary.tsx:92` · `supabase/functions/assistant-gateway/index.ts:41` |
| `ai-deadline-calculator` | A | `src/hooks/copilot/useDeadlineCalculator.ts:86` |
| `ai-enhance-message` | A | `src/components/inbox/chat/AIEnhanceButton.tsx:63` · `src/components/inbox/chat/AIRewriteButton.tsx:56` · `supabase/functions/assistant-gateway/index.ts:49` |
| `ai-jobs-worker` | C | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql:533` |
| `ai-kb-ingest` | A | `src/hooks/integrations/useKnowledgeBase.ts:150` · `src/hooks/integrations/useKnowledgeBase.ts:232` |
| `ai-lead-temperature` | A | `src/hooks/copilot/useLeadThermometer.ts:65` |
| `ai-loss-risk` | A | `src/hooks/copilot/useLossRiskDetector.ts:98` |
| `ai-multimodal-analysis` | A | `src/hooks/copilot/useImageAnalysis.ts:47` |
| `ai-objection-handler` | A | `src/hooks/copilot/useObjectionHandler.ts:126` |
| `ai-price-anchor` | A | `src/hooks/copilot/usePriceAnchoring.ts:60` |
| `ai-product-recommendation` | A | `src/hooks/copilot/useProductRecommendation.ts:57` |
| `ai-proxy` | A | `src/components/admin/SupervisorCopilot.tsx:211` · `src/components/settings/ai-providers/useAIProviders.ts:121` · `src/hooks/inbox/useObjectionDetector.ts:103` · `src/hooks/inbox/useObjectionDetector.ts:178` · `src/hooks/ui/useUniversityHelp.ts:130` · `supabase/functions/talkx-ai/index.ts:597` |
| `ai-suggest-reply` | A | `src/components/inbox/AISuggestions.tsx:174` · `supabase/functions/assistant-gateway/index.ts:42` |
| `ai-transcribe-audio` | A | `src/components/inbox/AudioMessagePlayer.tsx:71` · `supabase/functions/_shared/evolution-webhook-messages.ts:1772` |
| `ai-usage-outbox-drain` | C | `supabase/migrations/20261103223000_ai_usage_outbox_drain_cron.sql:64` · `supabase/config.toml:108` |
| `approve-password-reset` | A | `src/components/security/PasswordResetRequestsPanel.tsx:32` · `src/components/security/PasswordResetRequestsPanel.tsx:51` · `src/hooks/security/usePasswordResetRequests.ts:51` · `src/hooks/security/usePasswordResetRequests.ts:72` |
| `assistant-gateway` | A | `src/lib/assistant/askGateway.ts:35` |
| `auth-login` | A | `src/lib/serverLogin.ts:129` · `supabase/config.toml:42` |
| `auto-close-conversations` | C | `supabase/migrations/20261130150000_auto_close_conversations_cron.sql:74` |
| `automation-suggest-reply` | A | `src/hooks/chat/useAutomationSuggestions.ts:192` |
| `aviso-sistema` | D | `supabase/config.toml:204` |
| `batch-fetch-avatars` | A | `src/hooks/chat/useNewConversation.ts:159` · `src/hooks/chat/useNewConversation.ts:167` · `src/hooks/inbox/useInboxBulkActions.ts:323` · `supabase/migrations/20260828200100_cron_avatars_refresh_hourly.sql:11` · `supabase/migrations/20260902000200_fix_cron_avatars_refresh_key.sql:10` · `supabase/migrations/20260930250000_reschedule_cron_secrets_l5.sql:74` · `supabase/migrations/20260930390000_endurece_l5_contrato_e_jobs.sql:130` · `supabase/migrations/20260930430000_cron_sem_dml_direto_v2.sql:161` · `supabase/config.toml:26` |
| `bitrix-api` | E | — sem chamador no repositório — |
| `chatbot-engine` | C | `supabase/migrations/20261209130000_l04_motor_de_fluxos_chatbot.sql:136` · `supabase/config.toml:190` |
| `chatbot-l1` | A | `src/components/settings/ChatbotL1Config.tsx:248` · `supabase/functions/_shared/evolution-webhook-messages.ts:653` |
| `classify-audio-meme` | A | `src/components/settings/media-library/AIGenerateDialog.tsx:59` · `src/hooks/communication/useAudioMemes.ts:250` |
| `classify-emoji` | A | `src/hooks/integrations/useCustomEmojis.ts:142` |
| `classify-sticker` | A | `src/components/inbox/chat/MessageBubble.tsx:341` · `src/hooks/sticker-picker/useStickerPicker.ts:148` · `supabase/functions/_shared/evolution-webhook-messages.ts:1709` |
| `cleanup-rate-limit-logs` | A | `src/hooks/security/useLimpezaSeguranca.ts:67` |
| `cliente-respondeu-despachar` | C | `supabase/migrations/20261219130000_cliente_respondeu_outbox_v1.sql:248` · `supabase/config.toml:130` |
| `connection-health-check` | A | `src/components/connections/ConnectionsView.tsx:136` · `src/components/diagnostics/ConnectionHealthPanel.tsx:116` · `src/components/monitoring/hooks/useMonitoringActions.ts:18` · `supabase/migrations/20260924100800_schedule_connection_health_check_cron.sql:16` · `supabase/migrations/20260930250000_reschedule_cron_secrets_l5.sql:56` · `supabase/migrations/20260930390000_endurece_l5_contrato_e_jobs.sql:87` · `supabase/migrations/20260930430000_cron_sem_dml_direto_v2.sql:116` · `supabase/config.toml:23` |
| `copilot-live` | E | — sem chamador no repositório — |
| `create-user` | A | `src/components/admin/useAdminData.ts:496` |
| `crm-integration` | A | `src/lib/crmIntegration.ts:21` · `supabase/migrations/20261016011302_crm_sync_outbox_cron.sql:34` · `supabase/config.toml:65` |
| `csat-dispatch` | C | `supabase/migrations/20261209031000_csat_enfileirar_e_despachar.sql:264` |
| `csp-report` | D | `supabase/config.toml:68` |
| `detect-new-device` | A | `src/lib/avisoDispositivo.ts:117` |
| `elevenlabs-agent-token` | E | — sem chamador no repositório — |
| `elevenlabs-dialogue` | A | `src/components/voice/ElevenLabsDialogue.tsx:63` |
| `elevenlabs-scribe-token` | A | `src/components/inbox/RealtimeTranscription.tsx:88` · `src/hooks/communication/useVoiceAgent.ts:329` |
| `elevenlabs-sfx` | A | `src/components/settings/media-library/AIGenerateDialog.tsx:31` |
| `elevenlabs-sts` | A | `src/components/inbox/VoiceChanger.tsx:82` |
| `elevenlabs-tts` | A | `src/components/inbox/TextToAudioButton.tsx:85` · `src/components/inbox/VoiceSelector.tsx:113` |
| `elevenlabs-tts-stream` | A | `src/hooks/voice/playTtsAudio.ts:165` |
| `elevenlabs-voice-design` | A | `src/components/voice/ElevenLabsVoiceDesign.tsx:32` |
| `elevenlabs-webhook` | D | `supabase/config.toml:32` |
| `eventos-despachante` | D | `supabase/config.toml:115` |
| `eventos-inbox` | D | `supabase/config.toml:122` |
| `evolution-api` | A | `src/components/monitoring/MonitoringConnectionsList.tsx:38` · `src/components/monitoring/MonitoringConnectionsList.tsx:54` · `src/hooks/groups/actions.ts:107` |
| `evolution-sync` | A | `src/components/connections/ConnectionsView.tsx:111` |
| `evolution-webhook` | A | `src/components/monitoring/hooks/useMonitoringActions.ts:31` · `src/components/monitoring/hooks/useMonitoringActions.ts:77` · `supabase/functions/_shared/evolution-go-routes.ts:263` · `supabase/functions/_shared/evolution-sync-actions.ts:227` · `supabase/functions/_shared/evolution-sync-actions.ts:300` · `supabase/functions/evolution-api/index.ts:714` · `supabase/functions/evolution-api/index.ts:920` · `supabase/functions/webhook-diagnostic/index.ts:96` · `supabase/functions/webhook-diagnostic/index.ts:169` · `supabase/functions/webhook-diagnostic/index.ts:304` · `supabase/functions/webhook-diagnostic/index.ts:314` · `supabase/config.toml:8` |
| `external-db-bridge` | E | — sem chamador no repositório — |
| `external-db-proxy` | A | `src/lib/externalProxy.ts:33` |
| `external-send-message` | D | `supabase/config.toml:59` |
| `fetch-link-preview` | B | `supabase/functions/_shared/evolution-webhook-messages.ts:312` |
| `file-security-scanner` | A | `src/services/fileSecurityScanner.service.ts:45` · `supabase/config.toml:144` |
| `followup-dispatch` | D | `supabase/config.toml:186` |
| `get-call-recording` | A | `src/hooks/calls/useCallRecording.ts:35` · `supabase/config.toml:89` |
| `get-mapbox-token` | A | `src/lib/mapboxToken.ts:87` |
| `get-sip-password` | A | `src/lib/calls/sipProvisioning.ts:98` |
| `gmail-cron-sync` | C | `supabase/migrations/20260829110000_gmail_incremental_sync_cron.sql:18` · `supabase/config.toml:17` |
| `gmail-oauth` | A | `src/hooks/integrations/useGmailOAuth.ts:79` |
| `gmail-send` | A | `src/hooks/integrations/useGmail.ts:496` · `src/hooks/integrations/useGmail.ts:505` · `src/hooks/integrations/useGmail.ts:514` |
| `gmail-sync` | A | `src/hooks/integrations/useGmailLabels.ts:135` · `src/hooks/integrations/useGmailLabels.ts:183` · `src/hooks/integrations/useGmailLabels.ts:224` |
| `gmail-webhook` | A | `src/components/admin/GmailWebhookMonitor.tsx:230` · `supabase/config.toml:14` |
| `health` | A | `src/hooks/admin/useSaudeSistema.ts:122` |
| `import-archived-media` | D | `supabase/config.toml:178` |
| `import-recovered-messages` | D | `supabase/config.toml:182` |
| `integration-messages` | D | `supabase/config.toml:29` |
| `invite-user` | A | `src/components/agents/InviteAgentDialog.tsx:48` · `supabase/config.toml:101` |
| `message-delivery` | A | `src/lib/invokeEdge.ts:24` · `src/services/outbound-message.service.ts:479` · `supabase/config.toml:52` |
| `metrics` | A | `src/hooks/admin/useSaudeSistema.ts:158` |
| `migrate-media-storage` | A | `src/components/admin/MediaMigrationTool.tsx:97` |
| `multiplix-audience` | A | `src/hooks/integrations/useMultiplixAudience.ts:9` |
| `multiplix-dispatch` | A | `src/hooks/integrations/useMultiplixDispatches.ts:134` |
| `multiplix-send` | A | `src/hooks/integrations/useMultiplixDispatches.ts:413` · `supabase/migrations/20260927320000_multiplix_cron_scheduler.sql:63` · `supabase/migrations/20260929610000_multiplix_cron_window_and_limits.sql:149` |
| `multiplix-voices` | E | — sem chamador no repositório — |
| `post-login-gate` | D | `supabase/config.toml:174` |
| `promogifts-catalog` | A | `src/hooks/integrations/useCatalogQuickSearch.ts:12` · `src/hooks/integrations/useExternalCatalog.ts:182` · `supabase/config.toml:47` |
| `public-api` | D | `supabase/config.toml:38` |
| `recover-corrupted-audios` | A | `src/hooks/admin/useReparoAudios.ts:150` |
| `recover-message-media` | A | `src/hooks/inbox/useRecuperarMidia.ts:81` |
| `revoke-auth-sessions` | A | `src/components/admin/ForceLogoutButton.tsx:40` · `src/hooks/ui/useDeviceDetection.ts:134` · `src/hooks/ui/useDeviceDetection.ts:165` · `src/hooks/ui/useDeviceDetection.ts:176` · `src/pages/ResetPassword.tsx:168` |
| `searchbox-budget-alert` | C | `supabase/migrations/20261002601230_searchbox_budget_alert_cron.sql:70` · `supabase/migrations/20261006235031_searchbox_budget_alert_email_ledger.sql:82` · `supabase/config.toml:78` |
| `send-email` | E | — sem chamador no repositório — |
| `send-rate-limit-alert` | E | — sem chamador no repositório — |
| `send-scheduled-report` | A | `src/hooks/chat/useScheduledReports.ts:150` |
| `sentiment-alert` | A | `src/hooks/inbox/useSentimentAlerts.ts:39` |
| `status` | A | `src/hooks/admin/useSaudeSistema.ts:96` |
| `sync-call-records` | D | `supabase/config.toml:170` |
| `talkx-ai` | A | `src/hooks/talkx/useTalkxAi.ts:94` |
| `talkx-data-jobs` | C | `supabase/migrations/20261201120000_x038_agendador_job_atributos_crm.sql:70` |
| `talkx-link` | A | `src/hooks/integrations/useTalkXLinks.ts:56` · `supabase/functions/talkx-send/index.ts:130` · `supabase/config.toml:75` |
| `talkx-report` | A | `src/hooks/integrations/useTalkXReportEmail.ts:66` |
| `talkx-scheduler` | C | `supabase/migrations/20261117110000_talkx_cron_tick_lock_e_janela.sql:259` |
| `talkx-send` | A | `src/hooks/integrations/useTalkX.ts:571` · `src/hooks/integrations/useTalkX.ts:587` · `src/hooks/integrations/useTalkX.ts:596` · `src/hooks/integrations/useTalkX.ts:605` · `src/hooks/integrations/useTalkXTemplates.ts:354` · `supabase/functions/talkx-scheduler/index.ts:346` · `supabase/migrations/20261001391230_talkx_engine_tick.sql:60` |
| `talkx-storage-purge` | C | `supabase/migrations/20261005111026_talkx_storage_purge_drain.sql:189` |
| `tarefas-api` | D | `supabase/config.toml:153` |
| `tarefas-inbox` | D | `supabase/config.toml:138` |
| `vigia-sistemas` | D | `supabase/config.toml:194` |
| `voice-agent` | A | `src/hooks/voice/processTranscript.ts:12` |
| `voice-changer` | A | `src/components/inbox/VoiceChangerPicker.tsx:247` |
| `voice-copilot-action` | A | `src/hooks/voice/acaoDeEscritaDeVoz.ts:115` · `src/hooks/voice/consultaDeConversa.ts:114` · `supabase/functions/_shared/voice-consulta.ts:185` |
| `webauthn` | A | `src/hooks/auth/useWebAuthn.ts:51` · `src/hooks/auth/useWebAuthn.ts:83` · `src/hooks/auth/useWebAuthn.ts:106` · `src/hooks/auth/useWebAuthn.ts:136` |
| `webhook-diagnostic` | A | `src/components/monitoring/hooks/useMonitoringActions.ts:96` |
| `webhook-dispatch` | D | `supabase/config.toml:166` |
| `webhook-replay` | A | `src/services/deadLetter.service.ts:58` |
| `whatsapp-webhook` | D | `supabase/config.toml:11` |
| `zapp-notify` | D | `supabase/config.toml:162` |

## Órfãs (13) — GATE B

Edge que existe em `supabase/functions/`, mas nenhum ponto do repositório a dispara: não há
`invoke`/`/functions/v1` em `src/`, nem chamada de outra edge, nem agendador ext de
`supabase/migrations/`, nem entrada em `supabase/config.toml`. Isso não quer dizer "morta" — o chamador pode ser externo
(N8N, cron do provedor, operação manual) — quer dizer **não comprovada no repositório**.
As auditorias de migração de 2026-08 já apontavam parte destes nomes; a guarda agora
mantém a lista honesta.

- `bitrix-api`
- `copilot-live`
- `elevenlabs-agent-token`
- `external-db-bridge`
- `multiplix-voices`
- `send-email`
- `send-rate-limit-alert`
