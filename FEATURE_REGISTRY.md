# FEATURE_REGISTRY.md — registro das views do V2

Registro das views roteadas pelo `ViewRouter` (`src/pages/ViewRouter.tsx`): para cada
`view` do mapa, o componente que a renderiza, o arquivo da evidência e a
**classificação** do estado atual. É o par do `ESTADO.md`: lá, quem chama as edges;
aqui, o que cada view entrega hoje.

Base: `dia/2026-10-20`. 56 views (`VIEW_MAP` + `SPECIAL_VIEWS`).

## Classificação

| Estado | Regra (verificada pela guarda) |
|---|---|
| **Full** | a view resolve para um componente real e a busca de dados alcança o banco/edge — evidência é o arquivo que contém `.from(`, `.rpc(` ou `invoke(` (o próprio componente ou um hook/serviço/lib importado por ele) |
| **Partial** | a view resolve para componente real, mas a busca de dados **não** foi comprovada no arquivo do componente nem em um hook/serviço/lib importado por ele (a coluna de evidência aponta o próprio componente) |
| **Suggested** | a view está no mapa/módulos mas o componente não se resolve em `src/pages/lazyViews.ts` — a rota existe e não entrega tela comprovada |

A guarda `scripts/ci/docs-estado-registry-convention.unit.mjs` recalcula as três colunas
a partir do código: componente, arquivo e classificação. View nova, componente trocado
ou rota vazia derrubam o teste até este arquivo ser atualizado.

## Totais

| Estado | Views |
|---|---|
| Full | 46 |
| Partial | 11 |
| Suggested | 0 |
| **total** | **57** |

## Tabela

| View | Componente | Arquivo | Estado | Evidência |
|---|---|---|---|---|
| `inbox` | `RealtimeInboxView` | `src/components/inbox/RealtimeInboxView.tsx` | Full | `src/hooks/inbox/useInboxBulkActions.ts` |
| `dashboard` | `DashboardView` | `src/components/dashboard/DashboardView.tsx` | Full | `src/hooks/analytics/useRealtimeDashboard.ts` |
| `agents` | `AgentsView` | `src/components/agents/AgentsView.tsx` | Full | `src/hooks/crm/useAgents.ts` |
| `queues` | `QueuesView` | `src/components/queues/QueuesView.tsx` | Full | `src/hooks/business/useQueues.ts` |
| `contacts` | `ContactsView` | `src/components/contacts/ContactsView.tsx` | Full | `src/hooks/crm/useCRMAdminAccess.ts` |
| `groups` | `GroupsView` | `src/components/groups/GroupsView.tsx` | Full | `src/components/groups/GroupsView.tsx` |
| `connections` | `ConnectionsView` | `src/components/connections/ConnectionsView.tsx` | Full | `src/components/connections/ConnectionsView.tsx` |
| `wallet` | `ClientWalletView` | `src/components/wallet/ClientWalletView.tsx` | Full | `src/hooks/business/useClientWallet.ts` |
| `catalog` | `ProductManagement` | `src/components/catalog/ExternalProductManagement.tsx` | Full | `src/hooks/integrations/useExternalCatalog.ts` |
| `transcriptions` | `TranscriptionsHistoryView` | `src/components/transcriptions/TranscriptionsHistoryView.tsx` | Full | `src/components/transcriptions/TranscriptionsHistoryView.tsx` |
| `admin` | `AdminView` | `src/components/admin/AdminView.tsx` | Full | `src/hooks/system/useUserRole.ts` |
| `sentiment` | `SentimentAlertsDashboard` | `src/components/dashboard/SentimentAlertsDashboard.tsx` | Partial | `src/components/dashboard/SentimentAlertsDashboard.tsx` |
| `reports` | `AdvancedReportsView` | `src/components/reports/AdvancedReportsView.tsx` | Partial | `src/components/reports/AdvancedReportsView.tsx` |
| `security` | `SecurityView` | `src/components/security/SecurityView.tsx` | Full | `src/hooks/system/useUserRole.ts` |
| `settings` | `SettingsView` | `src/components/settings/SettingsView.tsx` | Full | `src/components/settings/SettingsView.tsx` |
| `docs` | `SystemFeaturesView` | `src/components/docs/SystemFeaturesView.tsx` | Partial | `src/components/docs/SystemFeaturesView.tsx` |
| `chatbot` | `ChatbotFlowsView` | `src/components/chatbot/ChatbotFlowsView.tsx` | Full | `src/hooks/integrations/useChatbotFlows.ts` |
| `automations` | `AutomationsManager` | `src/components/automations/AutomationsManager.tsx` | Partial | `src/components/automations/AutomationsManager.tsx` |
| `integrations` | `IntegrationsHub` | `src/components/integrations/IntegrationsHub.tsx` | Partial | `src/components/integrations/IntegrationsHub.tsx` |
| `privacy` | `LGPDComplianceView` | `src/components/compliance/LGPDComplianceView.tsx` | Full | `src/components/compliance/LGPDComplianceView.tsx` |
| `tasks` | `TasksModule` | `src/vendor/promo-tarefas/components/tasks/TasksModule.tsx` | Full | `src/vendor/promo-tarefas/components/tasks/TasksModule.tsx` |
| `knowledge` | `KnowledgeBaseView` | `src/components/knowledge/KnowledgeBaseView.tsx` | Full | `src/hooks/integrations/useKnowledgeBase.ts` |
| `wa-flows` | `WhatsAppFlowsBuilder` | `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` | Full | `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `meta-capi` | `MetaCAPIView` | `src/components/meta-capi/MetaCAPIView.tsx` | Full | `src/hooks/integrations/useMetaCAPIData.ts` |
| `diagnostics` | `DiagnosticsView` | `src/components/diagnostics/DiagnosticsView.tsx` | Full | `src/hooks/system/useDiagnosticsData.ts` |
| `voip` | `TelefoniaView` | `src/components/calls/TelefoniaView.tsx` | Full | `src/hooks/communication/useCalls.ts` |
| `google-calendar` | `GoogleCalendarIntegration` | `src/components/integrations/GoogleCalendarIntegration.tsx` | Partial | `src/components/integrations/GoogleCalendarIntegration.tsx` |
| `themes` | `ThemeCustomizer` | `src/components/settings/ThemeCustomizer.tsx` | Partial | `src/components/settings/ThemeCustomizer.tsx` |
| `schedule` | `ScheduleCalendarView` | `src/components/schedule/ScheduleCalendarView.tsx` | Full | `src/components/schedule/ScheduleCalendarView.tsx` |
| `warroom` | `WarRoomDashboard` | `src/components/dashboard/WarRoomDashboard.tsx` | Full | `src/components/dashboard/WarRoomDashboard.tsx` |
| `wa-templates` | `WhatsAppTemplatesManager` | `src/components/catalog/WhatsAppTemplatesManager.tsx` | Full | `src/hooks/integrations/useWhatsAppTemplates.ts` |
| `omnichannel` | `OmnichannelManager` | `src/components/omnichannel/OmnichannelManager.tsx` | Full | `src/components/omnichannel/OmnichannelManager.tsx` |
| `churn` | `ChurnPredictionDashboard` | `src/components/ai/ChurnPredictionDashboard.tsx` | Full | `src/components/ai/ChurnPredictionDashboard.tsx` |
| `ticket-classifier` | `AutoTicketClassifier` | `src/components/ai/AutoTicketClassifier.tsx` | Full | `src/components/ai/AutoTicketClassifier.tsx` |
| `performance` | `PerformanceMonitor` | `src/components/performance/PerformanceMonitor.tsx` | Full | `src/hooks/analytics/usePerformanceSnapshots.ts` |
| `omni-inbox` | `OmnichannelInbox` | `src/components/omnichannel/OmnichannelInbox.tsx` | Full | `src/components/omnichannel/OmnichannelInbox.tsx` |
| `audit-logs` | `AuditLogDashboard` | `src/components/security/AuditLogDashboard.tsx` | Full | `src/components/security/AuditLogDashboard.tsx` |
| `telemetry` | `AdminTelemetriaPage` | `src/pages/AdminTelemetriaPage.tsx` | Full | `src/pages/AdminTelemetriaPage.tsx` |
| `nps` | `NPSDashboard` | `src/components/nps/NPSDashboard.tsx` | Full | `src/hooks/business/useNPSSurveys.ts` |
| `team-chat` | `TeamChatView` | `src/components/team-chat/TeamChatView.tsx` | Full | `src/hooks/chat/useTeamChatNotifications.ts` |
| `email-chat` | `EmailChatView` | `src/components/email/EmailChatInbox.tsx` | Full | `src/hooks/integrations/useGmail.ts` |
| `gmail` | `GmailInboxView` | `src/components/gmail/GmailInboxView.tsx` | Full | `src/hooks/integrations/useGmail.ts` |
| `public-api` | `PublicApiDashboard` | `src/components/admin/PublicApiDashboard.tsx` | Partial | `src/components/admin/PublicApiDashboard.tsx` |
| `gmail-webhook` | `GmailWebhookMonitor` | `src/components/admin/GmailWebhookMonitor.tsx` | Full | `src/components/admin/GmailWebhookMonitor.tsx` |
| `media-migration` | `MediaMigrationTool` | `src/components/admin/MediaMigrationTool.tsx` | Full | `src/lib/invokeEdge.ts` |
| `crm360` | `CRM360ExplorerView` | `src/components/crm360/CRM360ExplorerView.tsx` | Full | `src/hooks/system/useUserRole.ts` |
| `ai-usage` | `AIUsageDashboard` | `src/components/admin/AIUsageDashboard.tsx` | Full | `src/hooks/analytics/useAIUsageDashboard.ts` |
| `copilot-retention` | `CopilotRetentionPage` | `src/pages/admin/CopilotRetentionPage.tsx` | Full | `src/hooks/system/useUserRole.ts` |
| `search-insights` | `SearchInsightsView` | `src/components/admin/SearchInsightsView.tsx` | Full | `src/hooks/admin/useSearchInsights.ts` |
| `supervisao` | `SupervisaoView` | `src/components/admin/SupervisaoView.tsx` | Full | `src/hooks/system/useUserRole.ts` |
| `operacao` | `OperacaoView` | `src/components/operacao/OperacaoView.tsx` | Full | `src/hooks/system/useUserRole.ts` |
| `sla` | `SLADashboardView` | `src/components/queues/SLADashboard.tsx` | Full | `src/hooks/sla/useSLAMetrics.ts` |
| `talkx` | `TalkXView` | `src/components/talkx/TalkXView.tsx` | Full | `src/hooks/integrations/useTalkX.ts` |
| `talkx-kit` | `TalkXKitView` | `src/components/talkx/__dev__/TalkXKit.tsx` | Full | `src/hooks/integrations/useTalkXOverviewStats.ts` |
| `multiplix` | `MultiplixView` | `src/components/multiplix/MultiplixView.tsx` | Full | `src/components/multiplix/MultiplixView.tsx` |
| `evolution-monitor` | `EvolutionMonitoringDashboard` | `src/components/monitoring/EvolutionMonitoringDashboard.tsx` | Partial | `src/components/monitoring/EvolutionMonitoringDashboard.tsx` |
| `achievements` | `AchievementsSystemLazy` | `src/components/gamification/AchievementsSystem.tsx` | Full | `src/hooks/gamification/useAgentGamification.ts` |
## Redesign de Contatos (2026-10-12) — o que mudou na view `contacts`

A view `contacts` continua **Full** (mesmo componente, mesma busca de dados). O que
mudou foi a camada de apresentação, implementada nas Fases 0–L do plano
`PLANO_CONTATOS_DESIGN_130_ETAPAS.md`:

| Área | Antes | Depois |
|---|---|---|
| Galeria | card de 230 px, sem retrato protagonista | card do design (532–609 px), retrato em faixa própria por largura |
| Ficha do contato | painel lateral simples | ficha com abas (visão geral, conversas, negócios, arquivos) |
| Filtros | linha de chips | barra do design + filtros salvos (`FilterPresets`) |
| Estados | vazio genérico | vazio, sem resultado e erro, cada um com ação primária |
| Alternância de vistas | botões soltos | `ContactViewSwitcher` com cards, lista, tabela e mapa |
| Acessibilidade | — | alvos de 44 px no ponteiro grosso, contraste AA nos dois temas, `aria-live` na contagem |

Evidências: `docs/audits/CONTATOS_REDESIGN_BASELINE_2026-10-12.md` (medição antes/depois),
`docs/audits/contatos-redesign-baseline-depois/` (capturas), `src/components/contacts/__tests__/ContactViewsM.contrato.test.tsx`
(contrato de qualidade) e `scripts/qa/contraste-contatos.mjs` (AA).
