# ESTADO.md — o que está ligado e quem chama

Mapa das Edge Functions do Zapp Web V2: **quem chama cada edge** e o que está ligado
de verdade no código da ponta do dia. Complementa `docs/architecture/edge-functions.md`
(que descreve *o que* cada edge faz); aqui a pergunta é *quem a dispara*.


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
| A | 75 |
| B | 2 |

## Tabela

| Edge | Grupo | Âncora do chamador (arquivo:linha) |
|---|---|---|
| `ai-auto-tag` | B | `supabase/functions/assistant-gateway/index.ts:48` |
| `ai-briefing-comercial` | A | `src/hooks/copilot/useBriefingComercial.ts:41` |
| `ai-jobs-worker` | C | `supabase/migrations/20261002371230_ia045_ia046_ai_jobs_durabilidade_e_estados.sql:533` ? `supabase/migrations/20261204270000_ai_jobs_tick_timeout.sql:40` |
| `ai-kb-ingest` | A | `src/hooks/integrations/useKnowledgeBase.ts:148` ? `src/hooks/integrations/useKnowledgeBase.ts:217` |
| `ai-lead-temperature` | A | `src/hooks/copilot/useLeadThermometer.ts:65` |
| `ai-loss-risk` | A | `src/hooks/copilot/useLossRiskDetector.ts:98` |
| `ai-multimodal-analysis` | A | `src/hooks/copilot/useImageAnalysis.ts:47` |
| `ai-objection-handler` | A | `src/hooks/copilot/useObjectionHandler.ts:126` |
| `ai-price-anchor` | A | `src/hooks/copilot/usePriceAnchoring.ts:60` |
| `ai-product-recommendation` | A | `src/hooks/copilot/useProductRecommendation.ts:57` |
| `ai-proxy` | A | `src/hooks/ui/useUniversityHelp.ts:130` ? `src/hooks/inbox/useObjectionDetector.ts:103` ? `src/hooks/inbox/useObjectionDetector.ts:178` ? `src/components/settings/ai-providers/useAIProviders.ts:121` ? `src/components/admin/SupervisorCopilot.tsx:211` |
| `ai-suggest-reply` | A | `src/hooks/copilot/useGhostText.ts:148` ? `src/hooks/copilot/useVoiceDictation.ts:159` ? `src/components/inbox/AISuggestions.tsx:124` |
| `ai-transcribe-audio` | A | `src/hooks/copilot/useVoiceDictation.ts:137` ? `src/components/inbox/AudioMessagePlayer.tsx:71` |
| `ai-usage-outbox-drain` | C | `supabase/migrations/20261103223000_ai_usage_outbox_drain_cron.sql:68` |
| `approve-password-reset` | A | `src/hooks/security/usePasswordResetRequests.ts:51` ? `src/hooks/security/usePasswordResetRequests.ts:72` ? `src/components/security/PasswordResetRequestsPanel.tsx:32` ? `src/components/security/PasswordResetRequestsPanel.tsx:51` |
| `assistant-gateway` | A | `src/lib/assistant/askGateway.ts:34` |
| `ai-churn-analysis` | A | `src/components/ai/ChurnPredictionDashboard.tsx:131` |
| `ai-classify-tickets` | A | `src/components/ai/AutoTicketClassifier.tsx:146` |
| `ai-conversation-analysis` | A | `src/components/inbox/AIConversationAssistant.tsx:124` |
| `ai-conversation-summary` | A | `src/components/inbox/ConversationSummary.tsx:92` |
| `ai-deadline-calculator` | A | `src/hooks/copilot/useDeadlineCalculator.ts:86` |
| `ai-enhance-message` | A | `src/components/inbox/chat/AIEnhanceButton.tsx:63` ? `src/components/inbox/chat/AIRewriteButton.tsx:56` |
| `auth-login` | A | `src/lib/serverLogin.ts:129` |
| `auto-close-conversations` | C | `supabase/migrations/20261130150000_auto_close_conversations_cron.sql:74` ? `supabase/migrations/20261204220000_auto_close_cron_gateway_headers.sql:62` ? `supabase/migrations/20261205130000_l09_cron_auto_close_inativas.sql:99` |
| `automation-suggest-reply` | A | `src/hooks/chat/useAutomationSuggestions.ts:192` |
| `batch-fetch-avatars` | A | `src/hooks/inbox/useInboxBulkActions.ts:323` ? `src/hooks/chat/useNewConversation.ts:157` ? `src/hooks/chat/useNewConversation.ts:165` |
| `chatbot-engine` | C | `supabase/migrations/20261209130000_l04_motor_de_fluxos_chatbot.sql:136` |
| `chatbot-l1` | A | `src/components/settings/ChatbotL1Config.tsx:235` |
| `classify-audio-meme` | A | `src/hooks/communication/useAudioMemes.ts:250` ? `src/components/settings/media-library/AIGenerateDialog.tsx:59` |
| `classify-emoji` | A | `src/hooks/integrations/useCustomEmojis.ts:146` |
| `classify-sticker` | A | `src/hooks/sticker-picker/useStickerPicker.ts:148` ? `src/components/inbox/chat/MessageBubble.tsx:341` |
| `cleanup-rate-limit-logs` | A | `src/hooks/security/useLimpezaSeguranca.ts:67` |
| `cliente-respondeu-despachar` | C | `supabase/migrations/20261219130000_cliente_respondeu_outbox_v1.sql:248` |
| `connection-health-check` | A | `src/components/monitoring/hooks/useMonitoringActions.ts:18` ? `src/components/diagnostics/ConnectionHealthPanel.tsx:95` ? `src/components/connections/ConnectionsView.tsx:136` |
| `copilot-live` | E | — sem chamador no repositório — |
| `create-user` | A | `src/components/admin/useAdminData.ts:496` ? `src/components/admin/useAdminData.ts:503` |
| `crm-integration` | A | `src/lib/crmIntegration.ts:20` |
| `csat-dispatch` | C | `supabase/migrations/20261209031000_csat_enfileirar_e_despachar.sql:264` |
| `csp-report` | D | `supabase/config.toml:58` |
| `detect-new-device` | A | `src/lib/avisoDispositivo.ts:117` |
| `elevenlabs-agent-token` | E | — sem chamador no repositório — |
| `elevenlabs-dialogue` | A | `src/components/voice/ElevenLabsDialogue.tsx:63` |
| `elevenlabs-scribe-token` | A | `src/hooks/communication/useVoiceAgent.ts:355` ? `src/components/inbox/RealtimeTranscription.tsx:88` |
| `elevenlabs-sfx` | A | `src/components/settings/media-library/AIGenerateDialog.tsx:31` |
| `elevenlabs-sts` | A | `src/components/inbox/VoiceChanger.tsx:81` |
| `elevenlabs-tts` | A | `src/components/inbox/TextToAudioButton.tsx:85` ? `src/components/inbox/VoiceSelector.tsx:113` |
| `elevenlabs-tts-stream` | A | `src/hooks/voice/playTtsAudio.ts:165` |
| `elevenlabs-voice-design` | A | `src/components/voice/ElevenLabsVoiceDesign.tsx:32` |
| `elevenlabs-webhook` | D | `supabase/config.toml:29` |
| `eventos-despachante` | D | `supabase/config.toml:106` |
| `eventos-inbox` | D | `supabase/config.toml:113` |
| `evolution-api` | A | `src/hooks/groups/actions.ts:107` ? `src/components/monitoring/MonitoringConnectionsList.tsx:38` ? `src/components/monitoring/MonitoringConnectionsList.tsx:54` |
| `evolution-sync` | A | `src/components/connections/ConnectionsView.tsx:111` |
| `evolution-webhook` | A | `src/components/monitoring/hooks/useMonitoringActions.ts:31` ? `src/components/monitoring/hooks/useMonitoringActions.ts:76` |
| `external-db-bridge` | E | — sem chamador no repositório — |
| `external-db-proxy` | A | `src/lib/externalProxy.ts:33` |
| `external-send-message` | D | `supabase/config.toml:141` |
| `fetch-link-preview` | B | `supabase/functions/_shared/evolution-webhook-messages.ts:298` |
| `get-call-recording` | A | `src/hooks/calls/useCallRecording.ts:35` |
| `get-mapbox-token` | A | `src/lib/mapboxToken.ts:87` |
| `get-sip-password` | A | `src/lib/calls/sipProvisioning.ts:133` |
| `gmail-cron-sync` | C | `supabase/migrations/20260829110000_gmail_incremental_sync_cron.sql:18` |
| `gmail-oauth` | A | `src/hooks/integrations/useGmail.ts:150` ? `src/hooks/integrations/useGmail.ts:203` ? `src/hooks/integrations/useGmail.ts:211` ? `src/hooks/integrations/useGmail.ts:217` ? `src/hooks/integrations/useGmailOAuth.ts:79` |
| `gmail-send` | A | `src/hooks/integrations/useGmail.ts:495` ? `src/hooks/integrations/useGmail.ts:504` ? `src/hooks/integrations/useGmail.ts:513` ? `src/hooks/integrations/useGmail.ts:539` ? `src/hooks/integrations/useGmail.ts:548` ? `src/hooks/integrations/useGmail.ts:557` ? `src/hooks/integrations/useGmail.ts:566` ? `src/hooks/integrations/useGmail.ts:578` ? `src/hooks/integrations/useGmail.ts:586` |
| `gmail-sync` | A | `src/hooks/integrations/useGmail.ts:426` ? `src/hooks/integrations/useGmail.ts:484` ? `src/hooks/integrations/useGmail.ts:593` ? `src/hooks/integrations/useGmailLabels.ts:127` ? `src/hooks/integrations/useGmailLabels.ts:175` ? `src/hooks/integrations/useGmailLabels.ts:216` |
| `gmail-webhook` | A | `src/components/admin/GmailWebhookMonitor.tsx:230` |
| `health` | A | `src/hooks/admin/useSaudeSistema.ts:7` ? `src/hooks/admin/useSaudeSistema.ts:122` |
| `integration-messages` | D | `supabase/config.toml:136` |
| `invite-user` | A | `src/components/agents/InviteAgentDialog.tsx:48` |
| `message-delivery` | A | `src/services/outbound-message.service.ts:502` ? `src/lib/invokeEdge.ts:24` |
| `metrics` | A | `src/hooks/admin/useSaudeSistema.ts:7` ? `src/hooks/admin/useSaudeSistema.ts:158` |
| `migrate-media-storage` | A | `src/components/admin/MediaMigrationTool.tsx:97` |
| `multiplix-audience` | A | `src/hooks/integrations/useMultiplixAudience.ts:9` |
| `multiplix-dispatch` | A | `src/hooks/integrations/useMultiplixDispatches.ts:134` |
| `multiplix-send` | A | `src/hooks/integrations/useMultiplixDispatches.ts:424` |
| `multiplix-voices` | E | — sem chamador no repositório — |
| `promogifts-catalog` | A | `src/hooks/integrations/useCatalogQuickSearch.ts:12` ? `src/hooks/integrations/useExternalCatalog.ts:182` |
| `public-api` | D | `supabase/config.toml:35` |
| `recover-corrupted-audios` | A | `src/hooks/admin/useReparoAudios.ts:150` |
| `recover-message-media` | A | `src/hooks/inbox/useRecuperarMidia.ts:81` |
| `revoke-auth-sessions` | A | `src/pages/ResetPassword.tsx:168` ? `src/hooks/ui/useDeviceDetection.ts:134` ? `src/hooks/ui/useDeviceDetection.ts:165` ? `src/hooks/ui/useDeviceDetection.ts:176` ? `src/components/admin/ForceLogoutButton.tsx:40` |
| `searchbox-budget-alert` | C | `supabase/migrations/20261002601230_searchbox_budget_alert_cron.sql:70` ? `supabase/migrations/20261006235031_searchbox_budget_alert_email_ledger.sql:82` ? `supabase/migrations/20261011173000_admin_cron_jobs.sql:39` ? `supabase/migrations/20261207010000_par078_cron_rebalance_observabilidade.sql:84` ? `supabase/migrations/20261219150000_promo_tarefas_agendado.sql:3735` |
| `send-email` | E | — sem chamador no repositório — |
| `send-rate-limit-alert` | E | — sem chamador no repositório — |
| `send-scheduled-report` | A | `src/hooks/dashboard/useScheduledReportConfigs.ts:95` ? `src/hooks/chat/useScheduledReports.ts:150` |
| `sentiment-alert` | A | `src/hooks/inbox/useSentimentAlerts.ts:39` |
| `status` | A | `src/hooks/admin/useSaudeSistema.ts:7` ? `src/hooks/admin/useSaudeSistema.ts:96` |
| `talkx-ai` | A | `src/hooks/talkx/useTalkxAi.ts:90` |
| `talkx-data-jobs` | C | `supabase/migrations/20261201120000_x038_agendador_job_atributos_crm.sql:70` |
| `talkx-link` | A | `src/hooks/integrations/useTalkXLinks.ts:56` |
| `talkx-report` | A | `src/hooks/integrations/useTalkXReportEmail.ts:66` |
| `talkx-scheduler` | C | `supabase/migrations/20261005111026_talkx_storage_purge_drain.sql:189` ? `supabase/migrations/20261009160000_talkx_storage_purge_drain.sql:189` ? `supabase/migrations/20261117110000_talkx_cron_tick_lock_e_janela.sql:259` ? `supabase/migrations/20261201120000_x038_agendador_job_atributos_crm.sql:70` |
| `talkx-send` | A | `src/hooks/integrations/useTalkX.ts:571` ? `src/hooks/integrations/useTalkX.ts:587` ? `src/hooks/integrations/useTalkX.ts:596` ? `src/hooks/integrations/useTalkX.ts:605` ? `src/hooks/integrations/useTalkXTemplates.ts:353` |
| `talkx-storage-purge` | C | `supabase/migrations/20261005111026_talkx_storage_purge_drain.sql:189` ? `supabase/migrations/20261009160000_talkx_storage_purge_drain.sql:189` ? `supabase/migrations/20261117110000_talkx_cron_tick_lock_e_janela.sql:259` |
| `tarefas-api` | E | — sem chamador no repositório — |
| `tarefas-inbox` | D | `supabase/config.toml:160` |
| `voice-agent` | A | `src/hooks/voice/processTranscript.ts:12` |
| `voice-changer` | A | `src/components/inbox/VoiceChangerPicker.tsx:246` |
| `voice-copilot-action` | A | `src/hooks/voice/acaoDeEscritaDeVoz.ts:115` ? `src/hooks/voice/consultaDeConversa.ts:114` |
| `webauthn` | A | `src/hooks/auth/useWebAuthn.ts:51` ? `src/hooks/auth/useWebAuthn.ts:83` ? `src/hooks/auth/useWebAuthn.ts:106` ? `src/hooks/auth/useWebAuthn.ts:136` |
| `webhook-diagnostic` | A | `src/components/monitoring/hooks/useMonitoringActions.ts:95` |
| `webhook-dispatch` | C | `supabase/migrations/20261216210000_api_webhooks_saida.sql:555` |
| `webhook-replay` | A | `src/services/deadLetter.service.ts:58` |
| `whatsapp-webhook` | D | `supabase/config.toml:11` |
| `zapp-notify` | D | `supabase/config.toml:145` |
| `zapp-send` | E | — sem chamador no repositório — |

## Órfãs (8) — GATE B

Edge que existe em `supabase/functions/`, mas nenhum ponto do repositório a dispara: não há
`invoke`/`/functions/v1` em `src/`, nem chamada de outra edge, nem agendador ext de
`supabase/migrations/`, nem entrada em `supabase/config.toml`. Isso não quer dizer "morta" — o chamador pode ser externo
(N8N, cron do provedor, operação manual) — quer dizer **não comprovada no repositório**.
As auditorias de migração de 2026-08 já apontavam parte destes nomes; a guarda agora
mantém a lista honesta.

- `copilot-live`
- `elevenlabs-agent-token`
- `external-db-bridge`
- `multiplix-voices`
- `send-email`
- `send-rate-limit-alert`
- `tarefas-api`
- `zapp-send`
