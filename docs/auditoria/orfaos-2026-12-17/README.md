# Arquivos de `src/` sem consumidor — inventário de 17/12/2026

Base: `origin/main` `f881ea3d`. Gerado por varredura de alcançabilidade a partir de `src/main.tsx` (aliases `@/`, `import()`/lazy, `new URL`, `import.meta.glob`; barrel só conta quando o nome re-exportado é pedido). Cada órfão foi conferido por grep do caminho de import em `src/` fora de testes. Só relatório: nada foi apagado, renomeado ou refatorado.

## Números

| Medida | Valor |
|---|---|
| Arquivos .ts/.tsx em src/ | 4458 |
| Não-teste | 2131 |
| Alcançáveis | 1961 |
| Órfãos (com export) | 170 |
| A — feature perdida | 12 |
| B — duplicata/substituído | 69 |
| C — morto | 44 |
| D — intencional | 45 |

Por pasta: `src/hooks/copilot` 32 · `src/vendor/promo-tarefas` 18 · `src/components/inbox` 17 · `src/hooks/system` 10 · `src/components/dashboard` 8 · `src/components/ui` 7 · `src/hooks/ui` 7 · `src/components/copilot` 5 · `src/components/performance` 5 · `src/hooks/chat` 5 · `src/hooks/analytics` 4 · `src/hooks/performance` 4 · `src/components/cognitive` 2 · `src/components/effects` 2 · `src/hooks/auth` 2 · `src/hooks/crm` 2 · `src/hooks/team-chat` 2 · `src/lib/calls` 2 · `src/services/crm` 2 · `src/components/CommandPalette.tsx` 1 · `src/components/ErrorBoundary.tsx` 1 · `src/components/SearchInput.tsx` 1 · `src/components/a11y` 1 · `src/components/ai` 1 · `src/components/calls` 1 · `src/components/settings` 1 · `src/components/talkx` 1 · `src/hooks/business` 1 · `src/hooks/communication` 1 · `src/hooks/dashboard` 1 · `src/hooks/evolution` 1 · `src/hooks/gamification` 1 · `src/hooks/gmail` 1 · `src/hooks/groups` 1 · `src/hooks/inbox` 1 · `src/hooks/integrations` 1 · `src/hooks/reactions` 1 · `src/hooks/realtime` 1 · `src/hooks/shortcuts` 1 · `src/hooks/sip` 1 · `src/hooks/sla` 1 · `src/hooks/sticker-picker` 1 · `src/hooks/voice` 1 · `src/i18n/team-chat.ts` 1 · `src/lib/a11y.ts` 1 · `src/lib/aiJobs` 1 · `src/lib/chartColors.ts` 1 · `src/lib/mentionText.ts` 1 · `src/lib/runGuard.ts` 1 · `src/lib/zappSchemas.ts` 1 · `src/segments/segmentRules.ts` 1 · `src/services/evolution.service.ts` 1 · `src/services/index.ts` 1

Rotas sem menu: `public-api` (D, tela de suspensão por segurança, `PublicApiDashboard.tsx:22-31`) e `talkx-kit` (D, `forcedState.ts:15` "Não entra no menu do app"). As 21 URLs de `AppRoutes.tsx` têm entrada (navigate/link, redirect de e-mail ou popup).

## Itens A (feature perdida) e destino

| Arquivo | Destino |
|---|---|
| `src/components/inbox/chat/motion/AnimatedNumber.tsx` | EM ANDAMENTO: branch claude/feat-contador-animado-inbox-261217-0034 (InboxEmptyChat.tsx) |
| `src/components/inbox/chat/motion/FlashRing.tsx` | BLOQUEADO: destino ChatMessagesArea.tsx em PR aberta #3892/#3985 (AGENTS.md Fluxo Git: PR aberta nos mesmos arquivos) |
| `src/components/inbox/chat/motion/MorphButton.tsx` | BLOQUEADO: destino ChatInputArea.tsx:464 em PR aberta #3964 (AGENTS.md Fluxo Git) |
| `src/components/inbox/chat/motion/PopBurst.tsx` | BLOQUEADO: sem destino definido no doc (CHAT_MICROINTERACOES.md:71 só descreve a peça); celebração em encerrar/transferir toca ChatPanelHeader.tsx em PR #3930/#3975 |
| `src/components/inbox/chat/motion/StaggerList.tsx` | BLOQUEADO: lista-alvo (ChatSearchResultsList.tsx:19-20) já tem cascata própria de 30ms por decisão de cartão; trocar = decisão de UX |
| `src/components/inbox/tabs/journey/motion/HighlightPulse.tsx` | BLOQUEADO: único destino que abre é a mensagem no chat (JourneyTab.tsx:122-131) → ChatMessagesArea.tsx em PR #3892/#3985 |
| `src/hooks/auth/useSecureProfile.ts` | EM PR ABERTA #4038 |
| `src/hooks/chat/useChatKeyboardNavigation.ts` | EM PR ABERTA #3985 / #3892 / #4041 |
| `src/hooks/copilot/useConversationScore.ts` | BLOQUEADO: critérios divergem do aceite CV-124 (PLANO_COPILOTO...:743-745) e a fórmula de taxa de aceitação é regra de negócio (AGENTS.md: trade-off de negócio → dono) |
| `src/hooks/copilot/useCopilotSupervisor.ts` | EM PR ABERTA #3965 |
| `src/hooks/copilot/useFreightEstimate.ts` | BLOQUEADO: valores de frete inventados e fixos (:13-21); sem tabela de frete — AGENTS.md proíbe hardcode/mock |
| `src/hooks/copilot/useVendorAuthorization.ts` | BLOQUEADO: exige coluna de nível do vendedor (DDL) e a matriz :27-35 é hipótese sem regra validada |

## Todos os órfãos

| Arquivo | Cat. | Evidência | PR aberta |
|---|---|---|---|
| `src/components/inbox/chat/motion/AnimatedNumber.tsx` | A | kit microinterações docs/design/CHAT_MICROINTERACOES.md:67,85 | — |
| `src/components/inbox/chat/motion/FlashRing.tsx` | A | docs/design/CHAT_MICROINTERACOES.md:70,105 | — |
| `src/components/inbox/chat/motion/MorphButton.tsx` | A | docs/design/CHAT_MICROINTERACOES.md:73,88 | — |
| `src/components/inbox/chat/motion/PopBurst.tsx` | A | docs/design/CHAT_MICROINTERACOES.md:71 | — |
| `src/components/inbox/chat/motion/StaggerList.tsx` | A | docs/design/CHAT_MICROINTERACOES.md:74,100 | — |
| `src/components/inbox/tabs/journey/motion/HighlightPulse.tsx` | A | motion/index.ts:9-10 realce de chegada; sem consumidor | — |
| `src/hooks/auth/useSecureProfile.ts` | A | rpc update_own_profile :23; sem tela de edição do próprio perfil | #4038 |
| `src/hooks/chat/useChatKeyboardNavigation.ts` | A | navegação ↑↓/j/k/R/E :12; docs/pendencias/ca-digo-morto-de-ui-c16.md:55 | #3985 #3892 #4041 |
| `src/hooks/copilot/useConversationScore.ts` | A | A1 score ao vivo; :29 score composto; sem consumidor | — |
| `src/hooks/copilot/useCopilotSupervisor.ts` | A | A2 priorizador de insights :23 | #3965 |
| `src/hooks/copilot/useFreightEstimate.ts` | A | A3 frete por UF; valores fixos inventados :13-21 | — |
| `src/hooks/copilot/useVendorAuthorization.ts` | A | A4 nível do vendedor :27; sem coluna/tabela de nível | — |
| `src/components/ai/ticketClassification.ts` | B | AutoTicketClassifier.tsx:25,34 redefine (vivo lazyViews.ts:44) | — |
| `src/components/calls/DialPad.tsx` | B | c8b8354b6 (#1851) trocado por NewCallPanel (TelefoniaView.tsx:17,291) | #3940 |
| `src/components/cognitive/FeatureSpotlight.tsx` | B | vivo onboarding/OnboardingTour.tsx + TourOverlay.tsx:7 | — |
| `src/components/CommandPalette.tsx` | B | vivo ui/command-palette.tsx via keyboard/CommandPaletteHost.tsx:2 (GlobalKeyboardProvider.tsx:156) | — |
| `src/components/copilot/ObjectionCard.tsx` | B | ObjectionCard.tsx:9 useObjectionHandler; vivo ObjectionHandlerCard via RadarPhase8to15Panel.tsx:29 | — |
| `src/components/copilot/RadarPhase10Panel.tsx` | B | 45d21bd6c (#3623) substituído por RadarPhase8to15Panel.tsx:104-112 | — |
| `src/components/copilot/RadarPhase8Panel.tsx` | B | 45d21bd6c (#3623) substituído por RadarPhase8to15Panel (ChatInputArea.tsx:287) | — |
| `src/components/copilot/SpeedToLeadAlert.tsx` | B | vivo RadarPhase8to15Panel.tsx:155-169 (useSpeedToLead) | — |
| `src/components/dashboard/DraggableWidgetContainer.tsx` | B | reordenação viva em DashboardView.tsx:216-222 (WidgetConfigSheet) | #4099 |
| `src/components/dashboard/metrics/AnimatedMetricCard.tsx` | B | vivo overview/DashboardKpiCard.tsx:224 | — |
| `src/components/dashboard/metrics/TrendIndicator.tsx` | B | vivo SentimentHelpers.tsx:22 | — |
| `src/components/inbox/AIToolsPopover.tsx` | B | vivo tabs/AiTab.tsx:18-19,184,194 + chat/ChatToolPanels.tsx:9 | — |
| `src/components/inbox/chat/AIEnhanceButton.tsx` | B | vivo chat/AIRewriteButton.tsx:56 mesma edge ai-enhance-message (ChatInputArea.tsx:19) | — |
| `src/components/inbox/chat/ChatAssignedBar.tsx` | B | vivo ChatPanelHeader.tsx:225-232 | — |
| `src/components/inbox/chat/ChatMessageInput.tsx` | B | vivo ChatInputArea (ChatPanel.tsx:24,561); trava registrarBloqueioRecarga :91-94 só aqui | — |
| `src/components/inbox/chat/dialogKeys.ts` | B | tipos redefinidos em ChatPanel.tsx:193,198,227 e ChatDialogs.tsx:16,21 | #3930 |
| `src/components/inbox/chat/InputExtraTools.tsx` | B | vivo chat/ChatInputToolbars.tsx:149-175 | — |
| `src/components/inbox/copilot/InsightCard.tsx` | B | vivo LiveSuggestions.tsx:62/116 (CV-040); só BrindeMeter.test.tsx:10 importa | — |
| `src/components/inbox/MessagePreview.tsx` | B | vivo chat/MarkdownPreview.tsx (ChatInputArea.tsx:23,357) | — |
| `src/components/inbox/tabs/ContactStatsStrip.tsx` | B | JourneyStatsHero.tsx:4-5 "substitui ContactStatsStrip" (JourneyTab.tsx:18,159) | #4102 |
| `src/components/inbox/tabs/journey/motion/useCountUp.ts` | B | JourneyStatsHero.tsx:164 contagem própria | — |
| `src/components/performance/LazyRoutes.tsx` | B | vivo src/pages/lazyViews.ts lazyWithRetry | — |
| `src/components/performance/metricThresholds.ts` | B | PerformanceMonitor.tsx:16,59-60 inline | — |
| `src/components/settings/ConnectionAlertPreferences.tsx` | B | vivo NotificationTypeCards.tsx:256 ConnectionAlertPreferencesCard | #4102 |
| `src/components/talkx/TalkXHelp.tsx` | B | vivo help/TalkXHelpCenter.tsx (TalkXView.tsx:653); a050fb12d | #4102 |
| `src/components/ui/empty-states.tsx` | B | vivo ui/empty-state.tsx:47 e ui/EmptyState.tsx | — |
| `src/hooks/analytics/usePerformanceOptimizations.ts` | B | useNetworkStatus vivo em hooks/system/useNetworkStatus.ts (supabase-connectivity-banner.tsx:6) | — |
| `src/hooks/analytics/useSentimentTrend.ts` | B | vivo hooks/dashboard/useSentimentTrend.ts:152 (SentimentTrendChart.tsx:7) | — |
| `src/hooks/chat/useConversationHistoryTimeline.ts` | B | vivo hooks/chat/journey/useJourneyTimeline.ts:675 (30bb8712e #3435) | #4169 |
| `src/hooks/chat/useMessageStatus.ts` | B | vivo MessageBubble.tsx:396 MessageStatusIcon | — |
| `src/hooks/chat/useSavedFilters.ts` | B | vivo hooks/inbox/useInboxFilterPresets.ts:181 (mesma tabela saved_filters) | — |
| `src/hooks/copilot/useAiJudge.ts` | B | useGuardrails.ts:14 vivo via RadarPhase8to15Panel.tsx:109 | — |
| `src/hooks/copilot/useAudioTone.ts` | B | sentimento vivo AIConversationAssistant.tsx:191 + edge sentiment-alert | #3965 |
| `src/hooks/copilot/useAudioTranscription.ts` | B | stub :23; vivo AudioMessagePlayer.tsx:71 -> edge ai-transcribe-audio | — |
| `src/hooks/copilot/useBiasChecker.ts` | B | useGuardrails.ts:13-16 | #3965 |
| `src/hooks/copilot/useBrandColors.ts` | B | useImageAnalysis.ts:13 dominantColors (ImageAnalysisPanel.tsx:15) | — |
| `src/hooks/copilot/useCopilotLearning.ts` | B | stub :16; vivo useCopilotFeedback.ts:75 copilot_feedback | — |
| `src/hooks/copilot/useCostDashboard.ts` | B | tarifa fixa :14; vivo AIUsageDashboard (lazyViews.ts:58) useAIUsageDashboard.ts:255 | — |
| `src/hooks/copilot/useEmergencyStop.ts` | B | vivo useAiKillSwitch.ts + AiKillSwitchTab.tsx:110 | — |
| `src/hooks/copilot/useHonestUrgency.ts` | B | vivo useDeadlineCalculator.ts:28 urgencyLevel | #3964 |
| `src/hooks/copilot/useLearningMoment.ts` | B | vivo useLearningMoments em SupervisorReviewCard.tsx:18 | — |
| `src/hooks/copilot/useLgpdFilter.ts` | B | vivo useDataMasking.ts:37,55 | — |
| `src/hooks/copilot/useLiveScoring.ts` | B | duplicata de useConversationScore (CV-111 x CV-124) — mesmo conceito :45 | — |
| `src/hooks/copilot/useLogoAnalysis.ts` | B | simulação :24; vivo useImageAnalysis.ts:4 -> ai-multimodal-analysis | — |
| `src/hooks/copilot/useMinQuantityAlert.ts` | B | vivo useObjectionHandler.ts:41 quantidade_minima | — |
| `src/hooks/copilot/useMinQuantityAlternative.ts` | B | fundido em 7275a0703 (#2379); vivo useObjectionHandler.ts:41 | — |
| `src/hooks/copilot/useNegotiationGuard.ts` | B | vivo useDiscountGuardrail.ts:14,24 | #3964 |
| `src/hooks/copilot/useNonAnnoyingFollowUp.ts` | B | vivo useFollowUpTiming.ts:19-20 | — |
| `src/hooks/copilot/usePIIDetector.ts` | B | vivo useDataMasking.ts:36-55 | — |
| `src/hooks/copilot/usePostRejection.ts` | B | vivo useLossRiskDetector.ts:27,77 | — |
| `src/hooks/copilot/useSilenceDetector.ts` | B | vivo useStallDetector.ts:58,62 | — |
| `src/hooks/copilot/useSupervisorDashboard.ts` | B | stub :7; vivo CopilotHelpQueue useCopilotHelpRequests.ts:112 | — |
| `src/hooks/copilot/useSupervisorInsights.ts` | B | vivo CopilotRetentionPanel (lazyViews.ts:60) | — |
| `src/hooks/copilot/useTradeOffer.ts` | B | vivo useObjectionHandler.ts:39 + useDiscountGuardrail.ts:24 | — |
| `src/hooks/copilot/useUrgencyEscalation.ts` | B | vivo useLossRiskDetector.ts:27-33 | — |
| `src/hooks/copilot/useVouPensarDetector.ts` | B | vivo useStallDetector.ts:18 + useObjectionHandler.ts:46 | — |
| `src/hooks/copilot/useWhisperChannel.ts` | B | stub :7; vivo WhisperMode.tsx:416 whisper_messages | — |
| `src/hooks/system/usePrefetch.ts` | B | vivo components/performance/HotRoutePrefetcher.tsx (Index.tsx:31) | — |
| `src/hooks/system/useResourcePrefetch.ts` | B | vivo HotRoutePrefetcher + hotRoutePrefetch.ts:21 | — |
| `src/hooks/system/useSkillBasedAssign.ts` | B | vivo SkillBasedRoutingSettings.tsx:133 rpc skill_based_assign | — |
| `src/hooks/team-chat/useTeamPresence.ts` | B | vivo hooks/crm/useAgentPresence.ts:191 | — |
| `src/hooks/ui/useDeepLinks.ts` | B | vivo hooks/system/useNavigationHistory.ts:139-166 | — |
| `src/hooks/ui/useKeyboardShortcuts.ts` | B | vivo useGlobalKeyboardShortcuts.ts:120 + useCustomShortcuts.ts:262 | — |
| `src/hooks/ui/usePrefetchOnHover.ts` | B | desligado de propósito (SidebarNavItem.prefetch.test.tsx); vivo hotRoutePrefetch.ts | — |
| `src/hooks/ui/useSwipeGesture.ts` | B | vivo mobile/SwipeableMessage.tsx:16 + useSwipeNavigation.ts:21 | — |
| `src/lib/mentionText.ts` | B | vivo InternalNotesPanel.tsx:69-77 mesma regra inline | — |
| `src/segments/segmentRules.ts` | B | v2 X104; vivo v1 useTalkXSegments.ts:176; migrar = decisão do dono (docs/pendencias/modelo-v2-no-front-x104.md) | — |
| `src/services/crm/singu-adapter.ts` | B | vivo hooks/crm/useExternalContact360Batch.ts:44 | — |
| `src/services/evolution.service.ts` | B | vivo outbound-message.service.ts:436 + useEvolutionApi.ts:23 | — |
| `src/components/cognitive/ProgressiveDisclosure.tsx` | C | kit genérico sem uso; ui/collapsible.tsx cobre | — |
| `src/components/copilot/index.ts` | C | barrel sem importador; consumidores usam caminho direto (ChatInputArea.tsx:7-12) | — |
| `src/components/dashboard/metrics/GoalProgressRing.tsx` | C | sem consumidor desde bd568676a | — |
| `src/components/dashboard/metrics/index.ts` | C | barrel; MiniSparkline importado direto (GamificationEffects.tsx) | — |
| `src/components/dashboard/metrics/MetricComparison.tsx` | C | sem consumidor | — |
| `src/components/dashboard/metrics/types.ts` | C | tipos só dos órfãos acima | — |
| `src/components/effects/ParallaxContainer.tsx` | C | a2b733ecf "Restored dead files" | — |
| `src/components/effects/ScrollEffects.tsx` | C | a2b733ecf "Restored dead files" | — |
| `src/components/inbox/chat/index.ts` | C | barrel; ChatPanel.tsx:18-24 importa direto | — |
| `src/components/performance/index.ts` | C | barrel sem consumidor | — |
| `src/components/performance/OptimizedImage.tsx` | C | a2b733ecf "Restored dead files" | — |
| `src/components/performance/VirtualizedList.tsx` | C | listas vivas usam @tanstack/react-virtual direto | — |
| `src/components/SearchInput.tsx` | C | dbb2d87d1 2025-12-31 nunca alterado; telas usam Input + useDebounce | — |
| `src/components/ui/micro-interactions/feedback.tsx` | C | re-export em micro-interactions.tsx:6 sem nome pedido | — |
| `src/components/ui/micro-interactions/skeletons.tsx` | C | re-export em micro-interactions.tsx:7 sem nome pedido | — |
| `src/components/ui/motion/effects.tsx` | C | re-export em ui/motion.tsx:16-19 sem nome pedido | — |
| `src/components/ui/SkeletonList.tsx` | C | telas usam SkeletonRegion de ui/skeleton.tsx | — |
| `src/hooks/analytics/index.ts` | C | barrel reexporta órfãos usePerformance/usePerformanceOptimizations | — |
| `src/hooks/analytics/usePerformance.ts` | C | barrel sobre performance/*; só useDebounce vivo via useTimingHooks direto (TalkXSuppression.tsx:7) | — |
| `src/hooks/auth/index.ts` | C | barrel reexporta só o órfão useSecureProfile | — |
| `src/hooks/chat/index.ts` | C | barrel reexporta useChatKeyboardNavigation/useSavedFilters | — |
| `src/hooks/copilot/usePdfExtraction.ts` | C | stub vazio :28; action extract_pdf inexistente em copilot-live/index.ts:95 | — |
| `src/hooks/copilot/usePromptVersioning.ts` | C | registro fixo :15; sem tabela de prompts | — |
| `src/hooks/crm/index.ts` | C | barrel reexporta só useVisibleAgents | — |
| `src/hooks/crm/useVisibleAgents.ts` | C | visibilidade já aplicada por RLS (get_visible_agent_ids nas policies) | — |
| `src/hooks/performance/index.ts` | C | barrel reexporta 3 órfãos | — |
| `src/hooks/performance/useDataOptimization.ts` | C | useOptimizedList/usePreloadResources sem uso | — |
| `src/hooks/performance/useMonitoring.ts` | C | useFPS/useMemoryUsage instrumentação dev sem uso | — |
| `src/hooks/performance/useObservers.ts` | C | useIntersection/useLazyLoad sem uso | — |
| `src/hooks/system/index.ts` | C | barrel reexporta 9 órfãos (useVersionsAusente.test.ts:14 importa) | — |
| `src/hooks/system/useCRUD.ts` | C | CRUD genérico por tableName nunca adotado | #4154 |
| `src/hooks/system/useDuplicate.ts` | C | duplicação genérica nunca adotada | — |
| `src/hooks/system/useIdleCallback.ts` | C | duplica useTimingHooks.ts:93; ChatPanel usa requestIdleCallback direto | — |
| `src/hooks/system/useInfiniteScroll.ts` | C | listas vivas usam useInfiniteQuery | — |
| `src/hooks/system/useSearch.ts` | C | busca genérica nunca adotada | — |
| `src/hooks/system/useSupabaseMutation.ts` | C | wrapper genérico nunca adotado | — |
| `src/hooks/ui/index.ts` | C | barrel reexporta 5 órfãos | — |
| `src/hooks/ui/useLoadingState.ts` | C | telas usam estados do React Query | — |
| `src/hooks/ui/useParallax.ts` | C | efeito decorativo; c16:59 manda manter | — |
| `src/i18n/team-chat.ts` | C | catálogo E96 nunca adotado; app usa i18next + literais | — |
| `src/lib/chartColors.ts` | C | paleta nunca adotada; gráficos usam hsl(var(--…)) | — |
| `src/lib/runGuard.ts` | C | painéis migraram para chaves do React Query | — |
| `src/lib/zappSchemas.ts` | C | colunas não batem com contacts/talkx_campaigns (types.ts:2819,9765) | — |
| `src/services/index.ts` | C | barrel de services sem consumidor | — |
| `src/components/a11y/KeyboardNavigation.tsx` | D | barrel de compatibilidade :1; a11yComponents.tsx vivo | — |
| `src/components/dashboard/MetricComponents.tsx` | D | shim re-export :1-4 de ./metrics | — |
| `src/components/ErrorBoundary.tsx` | D | shim @deprecated :1-9 de errors/ErrorBoundary.tsx (vivo ConversationListSidebar.tsx:6) | — |
| `src/components/ui/form.tsx` | D | primitivo shadcn do template (bebc3a202) | — |
| `src/components/ui/use-toast.ts` | D | shim shadcn de @/hooks/ui/use-toast | — |
| `src/hooks/business/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/communication/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/dashboard/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/evolution/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/gamification/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/gmail/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/groups/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/inbox/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/integrations/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/reactions/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/realtime/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/shortcuts/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/sip/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/sla/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/sticker-picker/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/team-chat/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/hooks/voice/index.ts` | D | barrel de conveniência só de hooks vivos | — |
| `src/lib/a11y.ts` | D | anunciador #a11y-status (A11yBoilerplate.tsx:14,21); c16 manda manter | — |
| `src/lib/aiJobs/status.ts` | D | espelho pinado do vocabulário de ai_jobs sob contrato tests/contracts/ai-jobs.contract.test.ts (status.ts:15-18); painel vivo useFilaIa.ts:26 conta por status | #4099 |
| `src/lib/calls/MediaTransport.ts` | D | contrato E005 fase 0, só forma (MediaTransport.ts:1-15); implementação futura do plano MEOWCALLER | — |
| `src/lib/calls/WhatsAppCallEngine.ts` | D | contrato E005 fase 0 'a interface nasce sem estar ligada a ninguém' (WhatsAppCallEngine.ts:22-24) | — |
| `src/services/crm/singu-adapter.mock.ts` | D | fixtures DEV/teste (CT-004) | — |
| `src/vendor/promo-tarefas/adapters/supabaseTarefas.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/adapters/supabaseTarefasPainel.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/components/tasks/exemplo/dadosDeExemplo.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/components/tasks/exemplo/TarefasExemplo.tsx` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/components/tasks/list/prazoCompleto.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/components/tasks/list/taskRowCells.tsx` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/components/tasks/shared/DateLabel.tsx` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/components/tasks/shared/TaskCheckbox.tsx` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/hooks/tasks/checklistObrigatorio.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/hooks/tasks/prazoUtil.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/hooks/tasks/quadroAvancado.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/hooks/tasks/useMyTasks.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/hooks/tasks/useWorkItemDraft.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/hooks/tasks/workItemBoardGroups.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/index.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/test/cssDoHospedeiro.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/test/mocks/supabase.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |
| `src/vendor/promo-tarefas/test/mocks/tarefas.ts` | D | cópia vendorizada fiel (hash = .promo-tarefas.lock; scripts/check-promo-tarefas.mjs barra edição) | — |

## Achado fora do escopo

A trava de recarga de deploy (`registrarBloqueioRecarga`) só existe no compositor morto `src/components/inbox/chat/ChatMessageInput.tsx:91-94`; o vivo `ChatInputArea.tsx` não registra. NÃO VERIFICADO em execução (leitura de código).

