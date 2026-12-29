# Inventário de objetos do banco — `public`

**Fonte de verdade:** `supabase/schema-catalog.json` — snapshot versionado de `postgres`.`public`
(campo `generated_at`: 2026-11-14, regenerado por
`scripts/db-audit/catalog.sql` e conferido contra o banco oficial pelo workflow `db-live-guard.yml`
(ver `scripts/db-audit/README.md`).
Este documento não substitui o catálogo: ele dá o que o catálogo não tem — **propósito, status de
acoplamento e consumidores conhecidos de cada tabela**.

**Origem:** etapa 11 da `docs/audits/AUDITORIA_MIGRACAO_DB_2026-08-28.md` (pendência do plano de
27/08), que pede "tabela → propósito → status (ativo/parcial/roadmap) → consumidores conhecidos".

**Regra de manutenção:** PR que **cria ou altera objeto de banco** atualiza este arquivo na MESMA
PR. O que garante isso é a guarda `scripts/ci/db-inventory-doc.unit.mjs`, que lê este documento,
o catálogo e os arquivos do repositório: tabela do banco que não aparece aqui, consumidor
inexistente e status que o repositório não sustenta viram falha de CI.

## Como o status e os consumidores são medidos

Varredura textual do nome exato do objeto (com fronteira de palavra) em `src/`,
`supabase/functions/`, `scripts/`, `tests/`, `e2e/` e `.github/`. Ficam fora o arquivo gerado
`src/integrations/supabase/types.ts` e os **espelhos do schema**: arquivos que citam
30 ou mais objetos (baseline de grants/RLS, snapshot de publicação, varredura de
testes) citam tudo e por isso não dizem quem usa o quê.

| Status | Significado |
|---|---|
| `ativo` | algum arquivo de `src/` ou `supabase/functions/` cita o objeto (código de produto) |
| `parcial` | só `scripts/`, `tests/`, `e2e/` ou `.github/` citam: existe no banco, o produto ainda não usa |
| `roadmap` | nenhum arquivo do repositório cita: o objeto existe no banco sem consumidor conhecido |

Limites da medida, para quem for conferir: a varredura é **textual** — não distingue leitura de
escrita, não distingue código de comentário e não segue chamada indireta (a tabela `login_attempts`,
por exemplo, é usada pela RPC `clear_login_attempts`, não por `.from()`). **Consumidores
conhecidos** é uma amostra: até 3 arquivos que citam o objeto — **código de produto primeiro**,
depois o ferramental — em ordem alfabética dentro de cada grupo; `…` indica que há mais. A guarda
confere que todo caminho listado é consumidor de verdade; ela não obriga a listar todos.

## Objetos por tipo

| Objeto | Quantidade |
|---|---|
| Tabelas (`tables`) | 271 |
| Views (`views`) | 17 |
| Colunas (`columns`) | 3031 |
| Funções (`functions`) | 599 |
| Assinaturas de função (`function_signatures`) | 601 |
| Funções de gatilho (`trigger_functions`) | 129 |
| Restrições de verificação (`check_constraints`) | 376 |

As tabelas estão inventariadas uma a uma na seção seguinte. Views, funções, colunas e restrições
têm o inventário completo no catálogo (`supabase/schema-catalog.json`) e o manifesto com hash de
RLS em `supabase/schema-manifest.json`; este documento não os repete.

## Tabelas
| Tabela | Propósito | Status | Consumidores conhecidos |
|---|---|---|---|
| `_rb_message_reactions_contato_20261007001008` | Tabela legada de reações de mensagens (snapshot de migração 20261007) | parcial | `scripts/db-audit/message-reactions-author-model.test.sh` |
| `_rb_message_reactions_one_per_agent_20261107121000` | Rollback privado das duplicatas removidas ao garantir uma reação por agente e mensagem | roadmap | — |
| `_zapp_fn_before` | Tabela de log de triggers capturados antes de migrações | parcial | `scripts/db-audit/replay-local-harness.test.sh`, `scripts/db-audit/replay-local.sh` |
| `_zapp_mig133_log` | Log de execução da migration 133 no replay local | parcial | `scripts/db-audit/replay-local.sh` |
| `acesso_papeis` | Catálogo de papéis do controle de acesso, espelhado do Departamento Pessoal | roadmap | — |
| `acesso_usuario` | Espelho de quem tem acesso a cada sistema, alimentado pelo Departamento Pessoal | ativo | `src/hooks/admin/useTarefaTimesDp.ts` |
| `agent_achievements` | Conquistas de gamificação do agente (tipo, nome e XP ganho) | ativo | `src/components/gamification/AchievementsSystem.tsx`, `src/components/gamification/__tests__/AchievementToast.test.tsx`, `src/components/gamification/__tests__/AchievementsSystem.test.tsx` … |
| `cliente_respondeu_endpoints` | Consumidores de cliente.respondeu v1: uma linha por sistema; guarda o nome do item do Vault, nunca o segredo | ativo | `supabase/functions/cliente-respondeu-despachar/index.ts` |
| `cliente_respondeu_outbox` | Fila durável de cliente.respondeu v1: uma linha por mensagem de cliente e sistema consumidor, só ids e metadados | ativo | `supabase/functions/cliente-respondeu-despachar/index.ts` |
| `contact_consent_history` | Trilha de consentimento LGPD por contato (CS1): uma linha por mudança aceita de `contacts.consent_status`, com autor, data, de/para e origem. Criada pela migration `20261204140000_cs1_consentimento_historico.sql`; a escrita é do gatilho `enforce_contacts_consent_status_guard` (SECURITY DEFINER), a leitura é da aba Consentimento da ficha | ativo | `src/hooks/crm/useContactConsentHistory.ts`, `src/components/contacts/ContactConsentPanel.tsx` |
| `agent_mini_game_xp_daily` | XP diário do mini-game de gamificação do agente | roadmap | — |
| `agent_presence` | Presença do agente (status e carimbo de atualização) | ativo | `src/hooks/crm/useAgentPresence.ts`, `src/hooks/business/useWarRoomData.ts`, `src/components/agents/__tests__/AgentsView.capacidade.test.tsx` … |
| `agent_skills` | Habilidades cadastradas por agente, base do roteamento por skill | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/settings/SkillBasedRoutingSettings.tsx`, `src/components/settings/__tests__/SkillBasedRoutingSettings.skills-assign.test.tsx` … |
| `agent_stats` | Agregado de gamificação do agente (XP, nível, enviadas, conquistas) | ativo | `src/components/dashboard/AgentPerformancePanel.tsx`, `src/components/gamification/AchievementsSystem.tsx`, `src/components/gamification/AchievementsStats.tsx` … |
| `agent_visibility_grants` | Concessões de visibilidade de um agente sobre outro | ativo | `src/components/admin/VisibilityGrantsManager.tsx`, `src/components/admin/__tests__/VisibilityGrantsManager.a11y.test.tsx`, `scripts/db-audit/crm-sync-outbox-behavior.test.sh` … |
| `ai_budget_reservations` | Reserva de tokens/orçamento por execução de função de IA | ativo | `src/hooks/analytics/useAIBudgetSummary.ts`, `scripts/qa/prova-orcamento-rate-limit.sh` |
| `assistant_profiles` | Perfil do assistente pessoal por usuario (atuacao, tom, autonomia e motor RADAR) | ativo | `src/hooks/assistant/useAssistantProfile.ts` |
| `ai_conversation_tags` | Tags sugeridas pela IA em conversa/contato, com confiança e origem | ativo | `src/components/docs/__tests__/SystemFeaturesView.test.tsx`, `src/hooks/crm/__tests__/useContactEnrichedData.test.tsx`, `src/services/contact.service.ts` … |
| `ai_jobs` | Fila de jobs de IA (payload, idempotência, tentativas e estado) | ativo | `src/lib/aiJobs/status.ts`, `supabase/functions/_shared/__tests__/effect-reconcile.test.ts`, `supabase/functions/_shared/ai-jobs.ts` … |
| `ai_model_prices` | Preço por fornecedor/modelo e unidade de cobrança de IA | ativo | `supabase/functions/_shared/ai-usage.ts`, `supabase/functions/talkx-ai/index.test.ts`, `supabase/functions/talkx-ai/index.ts` … |
| `ai_providers` | Fornecedores de IA cadastrados (endpoint, modelo e referência do segredo) | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/dashboard/__tests__/AIToolsCard.test.tsx`, `src/components/dashboard/overview/AIToolsCard.tsx` … |
| `ai_suggestion_outcomes` | Desfecho de cada sugestão de resposta da IA (gerada, aceita ou descartada), só com ids e contagens | ativo | `src/lib/aiSuggestionOutcome.ts`, `src/hooks/admin/useUtilidadeIa.ts` |
| `ai_usage_logs` | Log de uso de IA por chamada (tokens, modelo e função) | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/admin/__tests__/AIUsageDashboard.estado-a11y.test.tsx`, `src/components/inbox/AIConversationAssistant.tsx` … |
| `ai_usage_outbox` | Fila de saída de uso de IA para drenagem assíncrona | ativo | `supabase/functions/ai-usage-outbox-drain/index.ts`, `supabase/functions/_shared/ai-usage.ts` |
| `allowed_countries` | Países liberados no bloqueio geográfico | ativo | `src/components/security/__tests__/GeoBlockingPanel.confirmacao.test.tsx`, `src/hooks/system/__tests__/useGeoBlocking.test.ts`, `src/hooks/system/useGeoBlocking.ts` … |
| `app_settings` | Configurações globais da aplicação (chave-valor). Hoje a chave `trusted_domains` define quais domínios de e-mail recebem o papel `agent` no cadastro automático (`handle_new_user_role()`) | ativo | `src/pages/admin/trustedDomains.ts`, `src/pages/admin/useTrustedDomains.ts` |
| `audio_meme_favorites` | Áudios e memes favoritados por usuário | ativo | `src/hooks/communication/__tests__/useAudioMemes.realtime.test.tsx`, `src/hooks/communication/useAudioMemes.ts` |
| `audio_memes` | Biblioteca de áudios e memes disponíveis no chat | ativo | `src/components/settings/MediaLibraryAdmin.tsx`, `src/components/settings/__tests__/MediaLibraryAdmin.resolucao.test.tsx`, `src/components/settings/__tests__/MediaLibraryAdmin.test.tsx` … |
| `audit_logs` | Trilha de auditoria de ações do sistema (usuário, ação, entidade) | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/admin/__tests__/MediaMigrationTool.test.tsx`, `src/components/admin/__tests__/useAdminData.erros-auditoria.test.ts` … |
| `auto_close_config` | Configuração do fechamento automático por inatividade da conversa | ativo | `src/components/settings/AutomationSettings.tsx`, `src/hooks/__tests__/useUserSettings.test.tsx`, `src/hooks/inbox/useAutoCloseConversations.ts` … |
| `automations` | Automações client-side (gatilho, configuração e estado) | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/__tests__/CT70_reduzirMovimentoAutomacaoIa.test.tsx`, `src/components/automations/AutomationsManager.tsx` … |
| `away_message_log` | Registro de envio de mensagem de ausência por contato e conexão (evita reenvio na mesma ausência). Criada pela migration `20261113170200_away_message_rpcs.sql`, com RLS ligada e sem policy: o acesso é só pelas RPCs `record_away_message` e `should_send_away_message` (SECURITY DEFINER) da mesma migration. O status é `roadmap` porque a varredura deste inventário não cobre `supabase/migrations/`, não por falta de consumidor | roadmap | — |
| `away_messages` | Mensagens de ausência por conexão de WhatsApp | ativo | `src/components/settings/MessagesSettings.tsx`, `src/components/settings/__tests__/MessagesSettings.test.tsx`, `src/hooks/__tests__/useUserSettings.test.tsx` … |
| `blocked_countries` | Países bloqueados no bloqueio geográfico, com motivo | ativo | `src/hooks/system/__tests__/useGeoBlocking.test.ts`, `src/hooks/system/useGeoBlocking.ts`, `scripts/db-audit/network-policy-rpc.test.sh` … |
| `blocked_ips` | IPs bloqueados, com motivo, autor e validade | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/security/BlockedIPDialogs.tsx`, `src/components/security/BlockedIPsPanel.tsx` … |
| `business_hours` | Horário de funcionamento por conexão (dia, abertura e fechamento) | ativo | `src/components/automations/__tests__/AutomationEditorDialog.test.tsx`, `src/components/automations/automationConstants.ts`, `src/components/connections/BusinessHoursIndicator.tsx` … |
| `calls` | Ligações registradas (contato, agente, conexão, direção e desfecho) | ativo | `src/App.tsx`, `src/__tests__/a11y/icon-buttons-baseline.json`, `src/__tests__/smoke.test.ts` … |
| `campaign_ab_variants` | Legado do módulo antigo de campanhas (FK para `public.campaigns`): variantes A/B com contadores. Sem uso e sem drop; o A/B do Talk X vive em `talkx_template_variants` + `talkx_campaigns.ab_*` | roadmap | — |
| `campaign_contacts` | Destinatários da campanha e estado do envio de cada um | parcial | `scripts/db-audit/anon-privileges-contact-messages.test.sh`, `scripts/db-audit/inbox-contact-authorization.test.sh` |
| `campaigns` | Campanhas de mensagem (conteúdo, mídia e configuração de disparo) | ativo | `src/components/keyboard/__tests__/paleta-unica.test.tsx`, `src/components/mobile/__tests__/MobileHeader.titulos.test.tsx`, `src/components/talkx/TalkXAnalytics.tsx` … |
| `catalog_favorites` | Produtos do catálogo externo favoritados pelo usuário | ativo | `src/components/catalog/ExternalProductCatalog.tsx`, `src/components/catalog/__tests__/ExternalProductCatalog.test.tsx`, `src/components/catalog/__tests__/R2MOD048_favoritoCard.test.tsx` … |
| `catalog_rate_limit_hits` | Contadores de uso do catálogo por usuário e ação, em janela | parcial | `scripts/db-audit/catalog-rate-limit-policy-pinned.test.sh` |
| `catalog_rate_limits` | Limite de uso do catálogo por usuário e ação | ativo | `supabase/functions/promogifts-catalog/index.ts` |
| `catalog_send_events` | Histórico de envios de produto do catálogo por contato | ativo | `src/components/catalog/CatalogRail.tsx`, `src/components/catalog/ContactSelectionStep.tsx`, `src/components/catalog/ExternalProductCatalog.tsx` … |
| `channel_connections` | Conexões de canal (WhatsApp e omnichannel): identidade, estado e credenciais | ativo | `src/components/omnichannel/OmnichannelManager.tsx`, `src/lib/omnichannel/execucaoDeCanais.ts`, `supabase/functions/whatsapp-webhook/index.test.ts` … |
| `channel_routing_rules` | Regras de roteamento por canal para fila, com prioridade e condições | ativo | `src/components/omnichannel/ChannelRoutingRules.tsx`, `src/components/omnichannel/__tests__/ChannelRoutingRules.a11y.test.tsx`, `src/components/omnichannel/__tests__/cadastroSemExecutor.test.tsx` … |
| `chatbot_executions` | Execuções dos fluxos de chatbot, com nó atual e variáveis | ativo | `src/components/chatbot/ChatbotExecutionsDashboard.tsx`, `src/components/chatbot/ChatbotHonestNotice.tsx` |
| `chatbot_flows` | Fluxos de chatbot (gatilho, nós e publicação) | ativo | `src/components/chatbot/ChatbotExecutionsDashboard.tsx`, `src/components/chatbot/ChatbotHonestNotice.tsx`, `src/components/settings/ChatbotL1Config.tsx` … |
| `city_whitelist` | Cidades liberadas para operação, com quem autorizou e quando | ativo | `src/hooks/security/useCityWhitelist.ts`, `supabase/functions/_shared/request-policy.ts`, `scripts/db-audit/city-whitelist-network-policy.test.sh` |
| `client_wallet_rules` | Regras da carteira de clientes por agente e conexão | ativo | `src/hooks/business/__tests__/useClientWallet.test.tsx`, `src/hooks/business/useClientWallet.ts` |
| `connection_alert_preferences` | Preferências de alerta de saúde da conexão por usuário. | ativo | `src/components/alerts/__tests__/EvolutionDisconnectBanner.a11y.test.tsx`, `src/components/alerts/__tests__/EvolutionDisconnectBanner.behavior.test.tsx`, `src/components/alerts/__tests__/EvolutionDisconnectBanner.janela-manutencao.test.tsx` … |
| `connection_health_logs` | Histórico de saúde das conexões (latência, estado e erro) | ativo | `src/components/diagnostics/ConnectionHealthPanel.tsx`, `src/components/diagnostics/__tests__/DiagnosticsView.health.test.tsx`, `src/components/monitoring/MonitoringEventTimeline.tsx` … |
| `contact_block_audit` | Trilha de bloqueios e desbloqueios de contato | ativo | `src/components/security/ContactAuditTrailPanel.tsx`, `src/hooks/__tests__/useContactAuditTrail.test.tsx`, `src/hooks/security/useContactAuditTrail.ts` … |
| `contact_custom_fields` | Campos personalizados por contato (nome, valor e tipo) | ativo | `src/components/talkx/TalkXCampaignWizard.tsx`, `src/components/talkx/TalkXWizardDelivery.tsx`, `src/components/talkx/__tests__/talkxSharedPersonalizePreview.test.ts` … |
| `contact_deletion_audit` | Trilha de exclusões de contato (operação, janela e autor) | ativo | `src/components/security/ContactAuditTrailPanel.tsx`, `src/hooks/__tests__/useContactAuditTrail.test.tsx`, `src/hooks/security/useContactAuditTrail.ts` … |
| `contact_identity_map` | Mapa de identidades do WhatsApp (lid ↔ jid) visto no webhook | ativo | `supabase/functions/_shared/evolution-webhook-messages.ts`, `scripts/db-audit/anon-privileges-contact-messages.test.sh`, `scripts/db-audit/inbox-contact-authorization.test.sh` |
| `contact_notes` | Notas internas do contato, com autor | ativo | `src/components/contacts/ContactActivityTimeline.tsx`, `src/components/contacts/ContactNotes.tsx`, `src/components/contacts/__tests__/ContactActivityTimeline.eventos.test.tsx` … |
| `contact_protection_policy` | Política de proteção de contato por regra de negócio | ativo | `src/hooks/security/useContactProtectionPolicy.ts` |
| `contacts` | Cadastro central de contatos (telefone, e-mail, dono e campos de CRM) | ativo | `src/App.tsx`, `src/__tests__/a11y/icon-buttons-baseline.json`, `src/__tests__/coverage-catalogo.test.ts` … |
| `copilot_conversation_scores` | Nota (1 a 5) que o supervisor dá à conversa do copilot de vendas; uma nota atual por contato | ativo | `src/hooks/copilot/useConversationScoreRecord.ts` |
| `copilot_feedback` | Feedback do vendedor sobre sugestões do copilot (aceitou, editou, descartou; distância de edição) | ativo | `src/hooks/copilot/useCopilotFeedback.ts` |
| `copilot_help_requests` | Pedidos de ajuda ao supervisor ("Chamar gestor") com atendimento e tempo de resposta | ativo | `src/hooks/copilot/useCopilotHelpRequests.ts` |
| `copilot_insights` | Insights gerados pelo copilot por conversa | ativo | `supabase/functions/copilot-live/index.ts` |
| `copilot_learning_moments` | Momentos de aprendizado que o supervisor marca numa mensagem da conversa (registro imutável) | ativo | `src/hooks/copilot/useLearningMoments.ts` |
| `copilot_objection_catalog` | Catálogo de objeções: tratamentos sugeridos pelo vendedor e revisados (aprovar/rejeitar) pelo comercial | ativo | `src/hooks/copilot/useObjectionCatalog.ts` |
| `copilot_outcomes` | Desfecho da venda por conversa (fechou/perdeu, valor, segmento) registrado pelo vendedor | ativo | `src/hooks/copilot/useCopilotOutcome.ts`, `src/components/inbox/copilot/ConversationOutcomeCard.tsx` |
| `copilot_retention_aggregates` | Agregados diários de uso do copiloto RADAR por perfil (sessões abertas, ticks, insights, brinde completo e temperatura média) | ativo | `src/hooks/copilot/useCopilotRetention.ts`, `src/pages/admin/CopilotRetentionPage.tsx`, `src/pages/lazyViews.ts` |
| `copilot_seller_settings` | Opt-in do vendedor ao copiloto RADAR (sem linha = ligado); respeitado pelo gatilho do motor | ativo | `src/hooks/copilot/useCopilotSellerSettings.ts` |
| `copilot_sessions` | Sessões ativas do copilot por agente e conversa | ativo | `src/hooks/copilot/useSupervisorInsights.ts`, `supabase/functions/copilot-live/index.ts` |
| `copilot_usage` | SUPERADO: o custo do copiloto é medido no servidor em `ai_usage_logs` (function_name `copilot-live`, painel `useAIUsageDashboard`); esta tabela, onde o cliente informaria os próprios tokens, não é escrita nem lida | parcial | `scripts/db-audit/check-live-invariants.sql`, `scripts/db-audit/migration-evidence.json` |
| `conversation_analyses` | Análises de IA da conversa (resumo, sentimento, pontos-chave e risco) | ativo | `src/components/dashboard/AIQuickAccess.tsx`, `src/components/dashboard/SentimentTrendChart.tsx`, `src/components/dashboard/__tests__/AIQuickAccess.test.tsx` … |
| `conversation_closures` | Fechamentos de conversa (motivo, desfecho e classificação) | ativo | `src/components/inbox/CRMAutoSync.tsx`, `src/components/inbox/__tests__/CRMAutoSync.fsm.test.tsx`, `src/components/reports/PeriodComparison.tsx` … |
| `conversation_events` | Eventos da conversa (transferência, mudança de estado e autor) | ativo | `src/components/contacts/ContactActivityTimeline.tsx`, `src/components/contacts/__tests__/ContactActivityTimeline.eventos.test.tsx`, `src/components/contacts/__tests__/ContactActivityTimeline.nota.test.tsx` … |
| `conversation_memory` | Memória da conversa para a IA (fatos, objeções e promessas) | ativo | `src/hooks/chat/__tests__/useNextBestAction.test.tsx` … |
| `conversation_ownership` | Posse (lease) da conversa entre chatbot e atendente (IA-108): o cabeçalho da conversa pausa e libera o robô por aqui | ativo | `src/hooks/inbox/useConversationHold.ts`, `src/hooks/inbox/__tests__/useConversationHold.test.tsx`, `src/components/inbox/chat/__tests__/ChatPanelHeader.robo.test.tsx` |
| `conversation_sla` | Marcos de SLA por conversa (primeira mensagem, primeira resposta, resolução) | ativo | `src/adapters/inboxAdapter.ts`, `src/components/inbox/ContactDetails.tsx`, `src/components/inbox/VirtualizedRealtimeList.tsx` … |
| `conversation_snoozes` | Adiamentos de conversa (até quando e por quem) | ativo | `src/components/inbox/chat/useChatPanelHandlers.ts`, `src/hooks/chat/__tests__/useConversationActions.snooze.test.ts`, `src/hooks/chat/__tests__/useConversationActions.test.ts` … |
| `conversation_tasks` | Tarefas ligadas à conversa (título, responsável e prazo) | ativo | `src/components/inbox/tabs/Crm360Tab.tsx`, `src/hooks/chat/__tests__/useConversationHistoryTimeline.janela.test.tsx`, `src/hooks/chat/__tests__/useConversationHistoryTimeline.test.ts` … |
| `crisis_room_alerts` | Alertas de sala de crise (severidade, métrica, valor e limite): painel "Alertas de crise" da aba Sala de Crise da Supervisão, 1 ativo por métrica | ativo | `src/components/admin/CrisisAlertsPanel.tsx`, `src/components/admin/CrisisRoom.tsx`, `src/components/admin/__tests__/CrisisAlertsPanel.test.tsx` … |
| `crm_contact_links` | Vínculo entre o contato do Zapp e contato/empresa do CRM externo | ativo | `src/components/inbox/__tests__/GlobalSearch.r2-inb-020.test.tsx`, `src/components/inbox/contact-details/sidebar/ContactSidebarSections.tsx`, `src/components/inbox/useGlobalSearchData.ts` … |
| `crm_sync_outbox` | Fila de saída da sincronização com o CRM (payload e idempotência) | ativo | `supabase/functions/crm-integration/index.ts`, `.github/workflows/crm-sync-worker.yml`, `.github/workflows/db-migrate.yml` … |
| `csat_auto_config` | Disparo automático de CSAT (liga/desliga, espera, modelo e conexão); lida pelo gatilho que enfileira o convite e pela edge `csat-dispatch` | ativo | `src/components/settings/CSATAutoConfig.tsx`, `src/components/settings/__tests__/CSATAutoConfig.test.tsx`, `supabase/functions/csat-dispatch/index.ts` |
| `csat_surveys` | Fila e respostas da pesquisa CSAT (convite agendado, envio, nota, comentário e agente avaliado) | ativo | `src/hooks/business/useCSAT.ts`, `src/hooks/business/useCSATDispatchStats.ts`, `supabase/functions/csat-dispatch/index.ts` |
| `custom_emojis` | Emojis personalizados disponíveis no chat | ativo | `src/components/settings/MediaLibraryAdmin.tsx`, `src/components/settings/__tests__/MediaLibraryAdmin.resolucao.test.tsx`, `src/components/settings/__tests__/MediaLibraryAdmin.test.tsx` … |
| `deal_activities` | Atividades registradas em uma negociação do CRM | ativo | `src/hooks/chat/__tests__/useConversationHistoryTimeline.paginacao.test.tsx`, `src/hooks/chat/useConversationHistoryTimeline.ts`, `src/hooks/crm/useContactCrm360.ts` … |
| `department_audit_logs` | Auditoria de alterações em departamento do chat interno | ativo | `src/hooks/team-chat/README.md`, `src/hooks/team-chat/useDepartmentManagement.ts`, `scripts/db-audit/department-invite-contract-audit-vocabulary.test.sh` … |
| `department_invitations` | Convites de departamento (código, e-mail, papel e validade) | ativo | `src/hooks/team-chat/useRedeemDepartmentInvite.ts`, `scripts/db-audit/department-invite-contract-audit-vocabulary.test.sh`, `scripts/db-audit/migration-evidence.json` |
| `department_invites` | Legada, substituída por `department_invitations`: o app não lê nem escreve nela (só comentários, contrato de RLS e guardas) | ativo | `src/hooks/team-chat/__tests__/rls-contract.test.ts`, `src/hooks/team-chat/useDepartmentManagement.ts` … |
| `departments` | Departamentos do chat interno e o modo de WhatsApp de cada um | ativo | `src/components/dashboard/SentimentTrendChart.tsx`, `src/components/talkx/TalkXAnalytics.tsx`, `src/components/team-chat/NewConversationDialog.tsx` … |
| `edge_rate_limits` | Contador de requisições por chave nas Edge Functions, em janela | ativo | `supabase/functions/_shared/ai-circuit.test.ts`, `supabase/functions/_shared/ai-circuit.ts`, `supabase/functions/_shared/ai-generate.ts` … |
| `email_attachments` | Anexos de e-mail (arquivo, MIME, tamanho e origem no Gmail) | ativo | `src/components/integrations/GmailIntegrationCard.tsx`, `src/components/integrations/__tests__/GmailIntegrationCard.apagar-dados.test.tsx`, `src/hooks/integrations/__tests__/useGmail.historicoPaginacao.test.tsx` … |
| `email_labels` | Etiquetas das contas de e-mail conectadas | ativo | `src/components/gmail/GmailInboxView.tsx`, `src/components/gmail/GmailLabelSidebar.tsx`, `src/hooks/integrations/useGmail.ts` … |
| `email_messages` | Mensagens de e-mail (remetente, destinatários, corpo e estado) | ativo | `src/components/email/__tests__/EmailVolumeMedicao.test.tsx`, `src/components/gmail/__tests__/EmailThreadView.test.tsx`, `src/components/integrations/GmailIntegrationCard.tsx` … |
| `email_signatures` | Assinaturas de e-mail do próprio usuário (nome, HTML e no máximo uma padrão) | ativo | `src/components/settings/SettingsView.tsx`, `src/hooks/integrations/useEmailSignatures.ts`, `scripts/db-audit/email-signatures-rls.test.sh` |
| `email_threads` | Conversas de e-mail, vinculadas ao contato quando identificado | ativo | `src/components/admin/GmailWebhookMonitor.tsx`, `src/components/admin/__tests__/GmailWebhookMonitor.falha-consulta.test.tsx`, `src/components/email/__tests__/EmailVolumeMedicao.test.tsx` … |
| `entity_versions` | Versionamento genérico de entidades (tipo, id e cópia dos dados): gravado por gatilho em `playbooks`, lido no histórico do PlaybooksManager | ativo | `src/components/admin/__tests__/PlaybookHistoryDialog.test.tsx`, `src/components/admin/__tests__/PlaybooksManager.historico.test.tsx`, `src/hooks/admin/__tests__/useEntityVersions.test.tsx` … |
| `evento_destinos` | Destinos inscritos em cada evento do barramento de eventos | ativo | `supabase/functions/_shared/promo-tarefas/envelope.test.ts`, `supabase/functions/_shared/promo-tarefas/envelope.ts`, `supabase/functions/_shared/promo-tarefas/eventos.ts` … |
| `evento_inbox` | Entrada de eventos recebidos pelo barramento, para processamento idempotente | ativo | `supabase/functions/eventos-inbox/index.ts` |
| `evento_publicacao_falha` | Falhas de publicação de evento, com a causa e a tentativa | ativo | `supabase/functions/_shared/pode-fechar.ts` |
| `external_channel_routing` | Roteamento do canal externo: qual conexão atende cada projeto | ativo | `supabase/functions/external-send-message/index.ts`, `scripts/db-audit/external-projects-cadastro.test.sh`, `scripts/db-audit/external-projetos-ecossistema.test.sh` … |
| `external_collaborators` | Colaboradores dos projetos externos do ecossistema | ativo | `src/hooks/admin/useExternalEcosystem.ts`, `src/pages/admin-telemetria/ExternalEcosystemPanel.tsx`, `supabase/functions/external-send-message/index.ts` … |
| `external_groups` | Grupos de WhatsApp vinculados aos projetos externos | ativo | `src/hooks/admin/useExternalEcosystem.ts`, `src/pages/admin-telemetria/ExternalEcosystemPanel.tsx`, `supabase/functions/external-send-message/index.ts` … |
| `external_message_log` | Log das mensagens trocadas pelo canal externo | ativo | `src/hooks/admin/useExternalEcosystem.ts`, `src/pages/admin-telemetria/ExternalEcosystemPanel.tsx`, `supabase/functions/external-send-message/index.ts` … |
| `external_project_keys` | Chave por sistema do canal externo; só o hash sha256 fica guardado | ativo | `src/hooks/admin/useExternalEcosystem.ts`, `src/pages/admin-telemetria/ExternalEcosystemPanel.tsx`, `supabase/functions/external-send-message/index.ts` … |
| `external_projects` | Projetos externos cadastrados no ecossistema | ativo | `src/hooks/admin/useExternalEcosystem.ts`, `src/pages/admin-telemetria/ExternalEcosystemPanel.tsx`, `supabase/functions/external-send-message/index.test.ts` … |
| `favorite_contacts` | Contatos favoritados por usuário | ativo | `src/components/inbox/chat/useChatPanelHandlers.ts`, `src/hooks/chat/__tests__/useConversationActions.test.ts`, `src/hooks/chat/useConversationActions.ts` … |
| `feature_flags` | Chaves de funcionalidade ligadas/desligadas | ativo | `src/hooks/contacts/__tests__/ContactsView.v2Flags.test.tsx`, `src/hooks/contacts/__tests__/useContactsV2Flags.test.tsx`, `src/hooks/contacts/useContactsV2Flags.ts` … |
| `followup_executions` | Execuções de sequência de follow-up, com passo atual e estado | ativo | `src/components/settings/FollowUpExecutionsHistory.tsx` |
| `followup_sequences` | Sequências de follow-up (evento-gatilho e conexão de envio) | ativo | `src/components/settings/FollowUpExecutionsHistory.tsx`, `src/components/settings/FollowUpSequences.tsx` |
| `followup_steps` | Passos das sequências de follow-up (ordem, espera e modelo de mensagem) | ativo | `src/components/settings/FollowUpSequences.tsx`, `src/components/settings/__tests__/FollowUpSequences.a11y.test.tsx` |
| `geo_blocking_settings` | Modo do bloqueio geográfico (desligado, lista branca ou lista negra) | ativo | `src/components/security/__tests__/LoginBlockedLogPanel.test.tsx`, `src/hooks/system/__tests__/useGeoBlocking.test.ts`, `src/hooks/system/useGeoBlocking.ts` … |
| `global_settings` | Configurações globais chave-valor do sistema | ativo | `src/components/alerts/EvolutionDisconnectBanner.tsx`, `src/components/alerts/__tests__/EvolutionDisconnectBanner.janela-manutencao.test.tsx`, `src/components/connections/ConnectionsView.tsx` … |
| `gmail_accounts` | Contas Gmail conectadas (endereço, tokens cifrados e estado de sincronização) | ativo | `supabase/functions/_shared/__tests__/gmail-cursor-cas-db.test.ts`, `supabase/functions/_shared/__tests__/gmail-helpers-account-scope.test.ts`, `supabase/functions/_shared/__tests__/gmail-helpers.test.ts` … |
| `gmail_oauth_states` | Estado temporário do fluxo OAuth do Gmail. | ativo | `supabase/functions/gmail-oauth/index.test.ts`, `supabase/functions/gmail-oauth/index.ts` |
| `goals_configurations` | Metas por agente ou fila (diária, semanal e tipo) | ativo | `src/components/dashboard/GoalsConfigDialog.tsx`, `src/components/dashboard/__tests__/GoalsConfigDialog.metas.test.tsx`, `src/components/dashboard/__tests__/GoalsConfigDialog.test.tsx` … |
| `goals_configuration_history` | Histórico das metas por agente ou fila (vigência e autor da mudança), escrito pela RPC de metas e lido pela tela de histórico do painel. | ativo | `src/components/dashboard/GoalsHistoryCard.tsx`, `src/hooks/analytics/useGoalsHistory.ts`, `src/hooks/analytics/__tests__/useGoalsHistory.test.tsx` |
| `instance_pauses` | Pausas programadas da instância de WhatsApp | ativo | `src/components/monitoring/EvolutionMonitoringDashboard.tsx`, `src/components/monitoring/__tests__/EvolutionMonitoringDashboard.pauses.test.tsx`, `src/components/monitoring/__tests__/MonitoringInstancePauses.behavior.test.tsx` … |
| `ip_whitelist` | IPs liberados, com descrição e autor | ativo | `src/components/security/IPWhitelistPanel.tsx`, `src/components/security/__tests__/BotoesAcao.nomes.test.tsx`, `scripts/db-audit/network-policy-rpc.test.sh` … |
| `knowledge_base_articles` | Artigos da base de conhecimento usada pela IA e pelo chatbot | ativo | `src/components/knowledge/__tests__/KnowledgeBaseView.erro.test.tsx`, `src/components/settings/ChatbotL1Config.tsx`, `src/components/settings/__tests__/ChatbotL1Config.test.tsx` … |
| `knowledge_base_files` | Arquivos anexados aos artigos da base de conhecimento | ativo | `src/hooks/integrations/__tests__/useKnowledgeBase.erro.test.tsx`, `src/hooks/integrations/__tests__/useKnowledgeBase.fileActions.test.tsx`, `src/hooks/integrations/__tests__/useKnowledgeBase.uploadIngest.test.tsx` … |
| `link_preview_cache` | Cache da prévia de links, com validade por hash de URL | ativo | `supabase/functions/fetch-link-preview/index.test.ts`, `supabase/functions/fetch-link-preview/index.ts` |
| `link_preview_cache_metrics` | Métricas de limpeza do cache de prévia (removidos, restantes e tempo) | ativo | `src/hooks/__tests__/useLinkPreviewCacheMetrics.test.tsx`, `src/hooks/system/useLinkPreviewCacheMetrics.ts` |
| `login_attempts` | Tentativas de login por e-mail e IP, base do bloqueio de conta | ativo | `supabase/functions/auth-login/index.test.ts`, `scripts/db-audit/login_gate_rpc.test.sh`, `scripts/db-audit/scope-public-policies-authenticated.test.sh` |
| `message_attempts` | Tentativas de envio de mensagem (latência e desfecho) | ativo | `src/components/inbox/chat/messageSendTimeline.ts` |
| `message_favorites` | Mensagens marcadas como favoritas pelo usuário | ativo | `src/components/inbox/chat/MessageHoverToolbar.tsx`, `src/hooks/chat/useMessageFavorites.ts` |
| `message_pins` | Mensagens fixadas em conversa | ativo | `src/components/inbox/chat/MessageHoverToolbar.tsx`, `src/hooks/chat/useMessagePins.ts` |
| `message_reactions` | Reações em mensagens do chat | ativo | `src/hooks/__tests__/useMessageReactions.test.tsx`, `src/hooks/chat/__tests__/useMessageReactions.transport-rejection.test.tsx`, `src/hooks/chat/useMessageReactions.ts` … |
| `message_reports` | Denúncias de mensagem (tipo e autor) | ativo | `src/components/inbox/chat/MessageHoverToolbar.tsx`, `src/hooks/chat/useReportMessage.ts` |
| `message_templates` | Modelos de mensagem e atalhos do usuário | ativo | `src/components/onboarding/checklistSteps.ts`, `src/hooks/__tests__/useOnboardingChecklist.test.tsx`, `src/hooks/chat/__tests__/buscas-silenciosas-aviso.test.tsx` … |
| `messages` | Mensagens de conversa (contato, conexão, remetente, conteúdo e tipo) | ativo | `src/__tests__/rls-boundary.test.ts`, `src/__tests__/smoke.test.ts`, `src/adapters/__tests__/evolutionAdapter.unsupported-message-types.test.ts` … |
| `meta_capi_events` | Eventos enviados à Meta Conversions API (nome, hora e origem) | ativo | `src/hooks/integrations/useMetaCAPIData.ts` |
| `mfa_sessions` | Sessões com segundo fator verificado (legado: o 2FA usa o AAL2 nativo do Supabase Auth + `mfa_backup_codes`; não usar como portão de segurança) | roadmap | — |
| `multiplix_audience_members` | Membros de audiência Multiplix (empresa e contato do Singu) | ativo | `supabase/functions/multiplix-dispatch/actions/audience.ts`, `scripts/db-audit/multiplix-delivery-leases.test.sh`, `scripts/db-audit/multiplix-drain-enum-cast.test.sh` … |
| `multiplix_audiences` | Audiências Multiplix (definição, dono e compartilhamento por papel) | ativo | `supabase/functions/multiplix-dispatch/actions/audience.ts`, `scripts/db-audit/higiene-grants-public-policies.test.sh`, `scripts/db-audit/multiplix-delivery-leases.test.sh` … |
| `multiplix_blocks` | Blocos de um disparo Multiplix (ordem, tipo e conteúdo) | ativo | `supabase/functions/_shared/multiplix-content.ts`, `supabase/functions/multiplix-dispatch/actions/__tests__/blocks.test.ts`, `supabase/functions/multiplix-dispatch/actions/__tests__/inspect.test.ts` … |
| `multiplix_delivery_items` | Itens de entrega do disparo Multiplix (destinatário, bloco e estado) | ativo | `src/components/multiplix/MultiplixMonitor.tsx`, `src/components/multiplix/__tests__/MultiplixMonitor.confirm.test.tsx`, `src/hooks/integrations/useMultiplixDispatches.ts` … |
| `multiplix_dispatches` | Disparos Multiplix (modelo, mídia, estado e versão) | ativo | `src/components/multiplix/MultiplixMonitor.tsx`, `src/hooks/integrations/useMultiplixDispatches.ts`, `supabase/functions/multiplix-dispatch/__tests__/draft.test.ts` … |
| `multiplix_events` | Eventos do disparo Multiplix (tipo e payload) | ativo | `src/components/multiplix/__tests__/observabilidade-docs.contract.test.ts`, `supabase/functions/multiplix-send/index.test.ts`, `supabase/functions/multiplix-send/index.ts` … |
| `multiplix_recipients` | Destinatários do disparo Multiplix (empresa, destino e trilha de versão) | ativo | `src/components/multiplix/MultiplixMonitor.tsx`, `src/hooks/integrations/useMultiplixDispatches.ts`, `src/hooks/integrations/useMultiplixReplies.ts` … |
| `multiplix_voice_assets` | Áudios de voz gerados para o Multiplix (hash, caminho e modelo) | ativo | `supabase/functions/multiplix-send/index.test.ts`, `supabase/functions/multiplix-send/index.ts`, `supabase/functions/multiplix-voices/index.test.ts` … |
| `multiplix_voice_grants` | Autorização de uso das vozes por papel e perfil | ativo | `supabase/functions/multiplix-voices/index.test.ts`, `supabase/functions/multiplix-voices/index.ts`, `scripts/db-audit/f64-voz-assets-e-grants.test.sh` |
| `notifications` | Notificações do usuário (título, tipo e leitura) | ativo | `src/App.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/__tests__/Sidebar.test.tsx` … |
| `nps_surveys` | Respostas de pesquisa NPS (nota, comentário e agente avaliado) | ativo | `src/components/nps/__tests__/NPSDashboard.erro.test.tsx`, `src/hooks/business/__tests__/useNPSSurveys.falha.test.tsx`, `src/hooks/business/useNPSSurveys.ts` |
| `number_reputation` | Reputação do número por conexão (saúde, envios, falhas e reclamações) | ativo | `src/components/connections/NumberReputationMonitor.tsx`, `src/components/connections/__tests__/NumberReputationMonitor.test.tsx` |
| `outbox` | Fila de saída do sincronismo com o CRM | ativo | `src/components/inbox/CRMAutoSync.tsx`, `src/hooks/admin/useCrmOutboxCadastroPendente.ts`, `src/hooks/admin/useCrmSyncHealth.ts` … |
| `outbox_entregas` | Tentativas de entrega de cada item da fila de saída | ativo | `src/components/admin/EventosTab.tsx` |
| `outbox_events` | Eventos de saída de uso de IA (drenagem de ai_usage_outbox) | ativo | `supabase/functions/_shared/ai-usage.ts` |
| `passkey_credentials` | Credenciais WebAuthn (passkeys) do usuário | ativo | `src/hooks/auth/useWebAuthn.ts`, `supabase/functions/webauthn/index.test.ts`, `supabase/functions/webauthn/index.ts` |
| `password_reset_requests` | Pedidos de redefinição de senha (motivo, estado e revisor) | ativo | `src/components/security/__tests__/PasswordResetRequestsPanel.acesso-negado.test.tsx`, `src/pages/ForgotPassword.tsx`, `src/pages/__tests__/ForgotPassword.test.tsx` … |
| `performance_snapshots` | Amostras de performance da tela (FCP, TTFB e tempos de carga) | ativo | `src/hooks/analytics/__tests__/usePerformanceSnapshots.limpeza.test.tsx`, `src/hooks/analytics/usePerformanceSnapshots.ts` |
| `permissions` | Permissões do sistema (nome, categoria e descrição) | ativo | `src/__tests__/security-and-performance.test.ts`, `src/components/CommandPalette.tsx`, `src/components/a11y/__tests__/CustomModalFocus.test.tsx` … |
| `pinned_conversations` | Conversas fixadas pelo usuário, com posição | ativo | `src/hooks/chat/__tests__/useConversationActions.test.ts`, `src/hooks/chat/useConversationActions.ts`, `src/hooks/inbox/__tests__/useInboxFilters.snooze-consumo.test.tsx` … |
| `playbooks` | Playbooks de atendimento (categoria, passos e publicação) | ativo | `src/components/admin/PlaybooksManager.tsx`, `src/components/admin/SupervisaoView.tsx`, `src/components/admin/__tests__/SupervisaoView.test.tsx` … |
| `pode_fechar_sinais` | Sinais que decidem se a conversa pode ser fechada | ativo | `supabase/functions/_shared/pode-fechar.ts`, `supabase/functions/whatsapp-webhook/index.test.ts`, `supabase/functions/whatsapp-webhook/index.ts` |
| `products` | Produtos do catálogo interno (preço, imagem e estado) | ativo | `src/components/catalog/CatalogBulkSendDialog.tsx`, `src/components/catalog/CatalogProductCard.tsx`, `src/components/catalog/CatalogRail.tsx` … |
| `profiles` | Perfis dos usuários e agentes (nome, papel e papel no atendimento) | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/__tests__/Y29_gateDownloadOutros.test.tsx`, `src/components/__tests__/y17Selos.contraste.test.tsx` … |
| `qr_attempts` | Tentativas de leitura de QR Code (instância, carimbo e desfecho) | ativo | `src/components/connections/ConnectionAuditDialog.tsx`, `src/hooks/inbox/useQrAttempts.ts`, `supabase/functions/_shared/qr-attempts.ts` … |
| `query_telemetry` | Telemetria das operações de banco feitas pelo app (operação, tabela e duração) | ativo | `src/pages/AdminTelemetriaPage.tsx`, `src/pages/admin-telemetria/__tests__/AdminTelemetriaPage.leitura-falha.test.tsx`, `supabase/functions/_shared/observability.ts` … |
| `queue_goals` | Metas por fila (espera máxima, média de espera e taxa de atribuição) | ativo | `src/components/queues/__tests__/QueueGoalsDialog.salvarMetas.test.tsx`, `src/components/queues/__tests__/QueuesView.editar.test.tsx`, `src/components/queues/__tests__/QueuesView.metricasRpc.test.tsx` … |
| `queue_alert_dismissals` | Dispensa de alerta de fila por usuário (qual alerta, severidade e valor medido no momento) | ativo | `src/hooks/queues/useQueueAlertDismissals.ts` |
| `queue_members` | Agentes vinculados a cada fila | ativo | `src/components/agents/__tests__/AgentsView.capacidade.test.tsx`, `src/components/queues/__tests__/QueuesView.editar.test.tsx`, `src/components/queues/__tests__/QueuesView.metricasRpc.test.tsx` … |
| `queue_positions` | Posição do contato na fila, com espera estimada | ativo | `src/components/inbox/__tests__/queue-position-removido.test.ts` |
| `queue_skill_requirements` | Habilidade mínima exigida por fila | ativo | `src/components/settings/SkillBasedRoutingSettings.tsx`, `src/components/settings/__tests__/SkillBasedRoutingSettings.skills-assign.test.tsx`, `src/components/settings/__tests__/SkillBasedRoutingSettings.test.tsx` … |
| `queues` | Filas de atendimento (cor, tempo máximo de espera e estado) | ativo | `src/components/__tests__/coresCruasInboxCrm.test.tsx`, `src/components/__tests__/reduzirMovimentoInboxCrmConexoes.test.tsx`, `src/components/__tests__/y17Selos.contraste.test.tsx` … |
| `rate_limit_configs` | Configurações de limite de requisições por padrão de endpoint | ativo | `src/components/security/RateLimitConfigPanel.tsx`, `src/components/security/__tests__/RateLimitConfigPanel.test.tsx`, `scripts/db-audit/network-policy-rpc.test.sh` |
| `rate_limit_logs` | Registros de requisições limitadas ou bloqueadas | ativo | `src/hooks/system/__tests__/useRateLimitLogs.test.ts`, `src/hooks/system/useRateLimitLogs.ts`, `src/pages/admin/__tests__/RateLimitDashboard.logs.test.tsx` … |
| `reconnection_logs` | Histórico de reconexões de instância WhatsApp (motivo e estado) | ativo | `src/hooks/connections/useConnectionsHealth.ts` |
| `regras_tarefa` | Regras de automação do módulo Tarefas (gatilho, condição e ação) | ativo | `src/vendor/promo-tarefas/adapters/__tests__/supabaseRegrasTarefa.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseRegrasTarefa.ts`, `src/vendor/promo-tarefas/components/tasks/TasksModule.tsx` … |
| `reminders` | Lembretes legados por contato e usuário, com horário: unificados em `conversation_tasks`; o aviso de vencimento é `notify_due_tasks` (o cron `notify-due-reminders` foi desagendado) | ativo | `src/components/inbox/RealtimeInboxView.tsx`, `src/components/inbox/__tests__/ConversationTabs.test.tsx`, `src/components/inbox/chat/__tests__/ConversationTabs.test.tsx` … |
| `role_permissions` | Permissões associadas a cada papel | ativo | `src/hooks/__tests__/usePermissions.test.tsx`, `src/hooks/__tests__/useUserRole.test.tsx`, `src/hooks/system/__tests__/useAppBootstrap.test.tsx` … |
| `sales_deals` | Negociações do pipeline de vendas (valor, etapa e contato) | ativo | `src/components/inbox/tabs/OpenDealsList.tsx`, `src/hooks/chat/__tests__/useConversationHistoryTimeline.janela.test.tsx`, `src/hooks/chat/__tests__/useConversationHistoryTimeline.paginacao.test.tsx` … |
| `sales_pipeline_stages` | Etapas do pipeline de vendas (ordem, cor e estado) | ativo | `src/hooks/crm/useContactCrm360.ts`, `scripts/db-audit/talkx-contact-attributes.test.sh` |
| `saved_filters` | Filtros salvos pelo usuário por tipo de entidade | ativo | `src/hooks/chat/useSavedFilters.ts` |
| `scheduled_messages` | Mensagens agendadas (conteúdo, mídia e horário) | ativo | `src/hooks/chat/useScheduledMessages.ts`, `src/test/mocks/scheduledMessagesServer.ts`, `.github/workflows/db-migrate.yml` … |
| `scheduled_report_configs` | Configuração de relatórios agendados pela tela (frequência e destinatários) | ativo | `src/components/dashboard/__tests__/ScheduledReportsManager.test.tsx`, `src/hooks/dashboard/useScheduledReportConfigs.ts`, `src/lib/scheduledReportValidation.ts` … |
| `scheduled_report_attempts` | Desfecho de cada ocorrência de um relatório agendado (uma linha por ocorrência): idempotência do envio, entregues/total/falhas e status. Criada pela migration do DASH-084 e escrita pelas RPCs do relatório; nenhuma tela lê a tabela direto. | ativo | `supabase/functions/send-scheduled-report/index.ts` |
| `scheduled_reports` | Relatórios agendados (tipo, frequência, destinatários e formato) | ativo | `src/hooks/chat/__tests__/buscas-silenciosas-aviso.test.tsx`, `src/hooks/chat/useScheduledReports.ts`, `supabase/functions/send-scheduled-report/index.test.ts` … |
| `search_events` | Eventos de uso da busca para análise de pesquisa. | ativo | `src/components/inbox/__tests__/useGlobalSearchData.eventos.test.tsx`, `src/hooks/admin/useSearchInsights.ts` |
| `searchbox_budget_alert_cron` | Cron de alerta de orçamento do Searchbox (agendamento mensal) | parcial | `scripts/db-audit/searchbox-budget-alert-monthly-idempotency.test.sh` |
| `searchbox_budget_alert_emails` | E-mails de alerta de orçamento do Searchbox enviados | parcial | `scripts/db-audit/searchbox-budget-alert-monthly-idempotency.test.sh` |
| `security_acl_alerts` | Alertas de ACL de segurança (violação de política e IP) | ativo | `src/components/security/AclAlertsPanel.tsx` |
| `security_alerts` | Alertas de segurança (tipo, severidade e IP de origem) | ativo | `src/components/security/RateLimitRealtimeAlerts.tsx`, `src/components/security/SecurityOverview.tsx`, `src/hooks/system/__tests__/useSecurityPushNotifications.test.ts` … |
| `sicoob_contact_mapping` | Mapeamento entre contato do Zapp, usuário Sicoob e agente. Inativa por decisão D2 (29/09/2026): integração Sicoob desligada, vazia e mantida sem drop | parcial | `scripts/db-audit/anon-privileges-contact-messages.test.sh`, `scripts/db-audit/inbox-contact-authorization.test.sh`, `scripts/db-audit/profiles-can-download-authorization.test.sh` |
| `sla_alert_events` | Eventos de alerta de SLA disparados por violação | ativo | `src/components/sla/SLAAlertHistoryPanel.tsx`, `src/hooks/sla/__tests__/useSlaAlertEvents.test.tsx`, `src/hooks/sla/slaAlertPreferences.ts` … |
| `sla_alert_preferences` | Preferências de recebimento de alertas de SLA por usuário | ativo | `src/components/sla/SLAAlertPreferencesCard.tsx`, `src/hooks/sla/__tests__/useSlaAlertPreferences.test.tsx`, `src/hooks/sla/slaAlertPreferences.ts` … |
| `sla_configurations` | Configurações de SLA (tempo de primeira resposta e de resolução) | ativo | `src/hooks/__tests__/helpers/alertBehaviorTestKit.ts`, `src/hooks/sla/__tests__/useSLAConfigurations.test.tsx`, `src/hooks/sla/useApplicableSLA.ts` … |
| `sla_rules` | Regras de SLA por prioridade, fila ou contato | ativo | `src/hooks/__tests__/helpers/alertBehaviorTestKit.ts`, `src/hooks/sla/__tests__/useApplicableSLA.test.tsx`, `src/hooks/sla/__tests__/useContactSlaTimeline.test.tsx` … |
| `sla_violations` | Violações de SLA registradas pelo escalonamento automático (SLA-ESC) | ativo | `src/components/sla/SLAEscalationPanel.tsx`, `src/hooks/sla/__tests__/useSlaViolations.test.tsx`, `src/hooks/sla/useSlaViolations.ts` |
| `stickers` | Figurinhas do chat, por categoria e autor | ativo | `src/components/inbox/StickerPicker.tsx`, `src/components/inbox/__tests__/StickerPicker.catalogo.test.tsx`, `src/components/inbox/chat/MessageBubble.tsx` … |
| `talkx_ai_requests` | Trilha de chamadas de IA do TalkX (tipo, entidade, tokens, custo e status) | ativo | `supabase/functions/talkx-ai/index.ts`, `supabase/functions/talkx-ai/index.test.ts`, `scripts/db-audit/talkx-ai-requests-trail.test.mjs` |
| `talkx_alerts` | Alertas do motor TalkX (tipo, campanha e payload) | ativo | `src/components/talkx/TalkXLiveMonitor.tsx`, `src/components/talkx/tracking/TalkXEngineAlertsCard.tsx`, `src/hooks/integrations/useTalkXEngineAlerts.ts` … |
| `talkx_blacklist` | Lista de supressão do TalkX (contato, motivo e origem) | ativo | `src/components/talkx/TalkXSuppression.tsx`, `src/components/talkx/__tests__/TalkXSuppression.actions.test.tsx`, `src/components/talkx/__tests__/TalkXSuppression.atividade.test.tsx` … |
| `talkx_campaign_events` | Eventos de campanha TalkX (tipo, mensagem e ator) | ativo | `src/components/talkx/TalkXSuppression.tsx`, `src/components/talkx/__tests__/TalkXCampaignRunning.checklist.test.tsx`, `src/components/talkx/__tests__/TalkXResumeChecklist.test.tsx` … |
| `talkx_campaign_segments` | Segmentos usados por cada campanha TalkX, em ordem | ativo | `src/components/talkx/__tests__/TalkXCampaignRunning.checklist.test.tsx`, `src/components/talkx/__tests__/TalkXResumeChecklist.test.tsx`, `src/components/talkx/tracking/talkxSegmentProgress.ts` … |
| `talkx_campaigns` | Campanhas TalkX (modelo, variáveis, ritmo de digitação e estado) | ativo | `src/components/talkx/TalkXLiveMonitor.tsx`, `src/components/talkx/__tests__/TalkXA11yNomePapel.test.tsx`, `src/components/talkx/__tests__/TalkXLiveMonitor.kpiRow.test.tsx` … |
| `talkx_compra_evento` | Registro de cada pedido formalizado recebido do Champions: atribuição a campanha, conversão, valor e motivo da recusa | ativo | `supabase/functions/_shared/__tests__/pedido-formalizado-talkx-db.test.ts` |
| `talkx_contact_attributes` | Atributos de contato derivados pelo TalkX (RFM, CRM 360 e engajamento) | ativo | `supabase/functions/crm-integration/index.ts`, `scripts/db-audit/talkx-contact-attributes.test.sh` |
| `talkx_conversions` | Conversões atribuídas aos links das campanhas TalkX | ativo | `src/hooks/integrations/useTalkXCampaignRevenue.ts`, `scripts/db-audit/talkx-conversion-defaults.test.sh`, `scripts/db-audit/talkx-e90-links-contract.test.mjs` … |
| `talkx_data_jobs` | Jobs de dados do TalkX (carga de atributos RFM e enriquecimento) | ativo | `src/components/talkx/tracking/TalkXDataJobsCard.tsx`, `src/components/talkx/tracking/talkxDataJobs.ts`, `src/hooks/integrations/useTalkXDataJobs.ts` |
| `talkx_delivery_log` | Log de entrega das campanhas TalkX (tentativa, etapa e desfecho) | ativo | `supabase/functions/talkx-send/_test-utils.ts`, `supabase/functions/talkx-send/index.ts`, `supabase/functions/talkx-send/r3-delta-011-excecao-nao-perde-log.test.ts` … |
| `talkx_help_views` | Visualizações da central de ajuda do TalkX por usuário | ativo | `src/components/talkx/TalkXHelp.tsx`, `src/components/talkx/help/recordTalkXHelpView.ts` |
| `talkx_link_clicks` | Cliques nos links das campanhas TalkX | ativo | `src/components/talkx/__tests__/TalkXLinksManager.test.tsx`, `src/components/talkx/report/TalkXCampaignReport.tsx`, `src/hooks/integrations/__tests__/useTalkXInsights.defeito-223.test.tsx` … |
| `talkx_links` | Links com slug usados nas campanhas TalkX | ativo | `src/components/talkx/__tests__/TalkXLinksManager.test.tsx`, `src/components/talkx/report/TalkXCampaignReport.tsx`, `src/components/talkx/report/__tests__/TalkXCampaignReport.test.tsx` … |
| `talkx_optout_keywords` | Palavras de descadastro reconhecidas pelo TalkX | ativo | `src/components/talkx/__tests__/TalkXCampaignRunning.checklist.test.tsx`, `src/components/talkx/__tests__/TalkXResumeChecklist.test.tsx`, `src/hooks/integrations/__tests__/useTalkXResumeChecklist.test.tsx` … |
| `talkx_recipients` | Destinatários da campanha TalkX (mensagem personalizada e estado) | ativo | `src/components/talkx/TalkXAnalytics.tsx`, `src/components/talkx/TalkXCampaignPaused.tsx`, `src/components/talkx/TalkXCampaignRunning.tsx` … |
| `talkx_segment_fields` | Campos disponíveis para construção de segmentos do TalkX | parcial | `scripts/db-audit/talkx-segment-fields.test.sh` |
| `talkx_segment_library_history` | Histórico de versões dos segmentos da biblioteca TalkX | parcial | `scripts/db-audit/talkx-segment-library-stats.test.sh` |
| `talkx_segment_versions` | Versões dos segmentos reutilizáveis do TalkX | ativo | `src/components/talkx/segments/SegmentVersionsBlock.tsx`, `src/hooks/integrations/useTalkXSegmentVersions.ts` … |
| `talkx_segments` | Segmentos de audiência reutilizáveis do TalkX | ativo | `src/components/talkx/TalkXCampaignRunning.tsx`, `src/components/talkx/__tests__/TalkXCampaignRunning.segmentoPico.test.tsx`, `src/components/talkx/__tests__/TalkXSegments.builder.test.tsx` … |
| `talkx_settings` | Configurações chave-valor do TalkX | ativo | `src/components/talkx/__tests__/TalkXCampaignRunning.checklist.test.tsx`, `src/components/talkx/__tests__/TalkXResumeChecklist.test.tsx`, `src/hooks/integrations/__tests__/useTalkXResumeChecklist.test.tsx` … |
| `talkx_storage_purge_queue` | Fila de limpeza de objetos de storage do Talk X. | ativo | `supabase/functions/talkx-storage-purge/index.test.ts`, `supabase/functions/talkx-storage-purge/index.ts`, `scripts/db-audit/talkx-tick-expurgo.test.sh` |
| `talkx_suppression_reasons` | Catálogo de motivos de supressão do TalkX (código, rótulo, tom e motivos do sistema) | ativo | `src/components/talkx/__tests__/TalkXSuppressionReasons.test.tsx`, `scripts/db-audit/talkx-suppression-reasons.smoke.sh` |
| `talkx_template_variants` | Variantes de template do TalkX (rótulo, conteúdo e mídia) | ativo | `src/components/talkx/__tests__/TalkXWizardReview.lifecycle.test.tsx`, `src/hooks/integrations/__tests__/useTalkXTemplates.test.ts`, `src/hooks/integrations/useTalkXTemplates.ts` … |
| `talkx_template_versions` | Histórico de versões dos templates do TalkX | ativo | `src/components/talkx/useCampaignEditor.ts`, `src/hooks/integrations/__tests__/useTalkXTemplates.test.ts`, `src/hooks/integrations/useTalkX.ts` … |
| `talkx_templates` | Templates de mensagem do TalkX (categoria, conteúdo e mídia) | ativo | `src/components/talkx/__tests__/TalkXCampaignRunning.checklist.test.tsx`, `src/components/talkx/__tests__/TalkXResumeChecklist.test.tsx`, `src/components/talkx/__tests__/useCampaignEditor.test.tsx` … |
| `talkx_test_send_claims` | Reservas de envio de teste do TalkX, por chave de requisição | ativo | `supabase/functions/talkx-send/index.test.ts`, `supabase/functions/talkx-send/index.ts`, `scripts/db-audit/talkx-expurgo-escopo-ai-jobs.test.sh` … |
| `talkx_test_sends` | Envios de teste de campanha TalkX (disparo manual de validação) | ativo | `supabase/functions/talkx-send/index.ts` |
| `tarefa_anexos` | Anexos de cada tarefa | ativo | `src/vendor/promo-tarefas/adapters/__tests__/supabaseTarefas.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseTarefasPainel.ts`, `src/vendor/promo-tarefas/hooks/tasks/colaboracao.ts` … |
| `tarefa_carteira` | Carteira de clientes por colaborador, usada pelo rodízio | ativo | `supabase/functions/_shared/promo-tarefas/contratos.gerado.ts` |
| `tarefa_checklist` | Itens de checklist de cada tarefa | ativo | `src/vendor/promo-tarefas/adapters/supabaseTarefasPainel.ts`, `src/vendor/promo-tarefas/hooks/tasks/workItemExtra.types.ts`, `scripts/db-audit/known-violations.json` |
| `tarefa_colunas` | Colunas (etapas) de cada quadro de tarefas | ativo | `src/vendor/promo-tarefas/adapter.ts`, `src/vendor/promo-tarefas/adapters/__tests__/supabaseTarefas.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseTarefas.ts` … |
| `tarefa_comentarios` | Comentários das tarefas | ativo | `src/vendor/promo-tarefas/adapters/supabaseTarefasPainel.ts`, `src/vendor/promo-tarefas/hooks/tasks/colaboracao.ts`, `scripts/db-audit/known-violations.json` |
| `tarefa_config` | Chaves de configuração do módulo Tarefas | ativo | `src/components/settings/TarefasConfigSettings.tsx`, `src/hooks/settings/useTarefasConfigAdmin.ts` |
| `tarefa_eventos` | Histórico de eventos de cada tarefa | ativo | `src/vendor/promo-tarefas/adapter.ts`, `src/vendor/promo-tarefas/adapters/supabaseTarefasPainel.ts`, `src/vendor/promo-tarefas/components/tasks/shared/sheet/PainelColaboracao.tsx` … |
| `tarefa_feriados` | Feriados que o prazo das tarefas pula | ativo | `supabase/functions/_shared/promo-tarefas/contratos.gerado.ts` |
| `tarefa_inbox` | Entrada de pedidos de tarefa antes de virarem tarefa | ativo | `src/vendor/promo-tarefas/hooks/tasks/useRegrasTarefa.ts`, `supabase/functions/_shared/promo-tarefas/inbox.ts` |
| `tarefa_modelos_aviso` | Modelos de aviso que os robôs enviam | ativo | `src/vendor/promo-tarefas/adapters/__tests__/supabaseModelosAviso.test.ts`, `src/vendor/promo-tarefas/adapters/__tests__/supabaseRobosTarefa.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseModelosAviso.ts` … |
| `tarefa_motivos_cancelamento` | Motivos de cancelamento oferecidos ao fechar uma tarefa | ativo | `src/vendor/promo-tarefas/adapters/__tests__/supabaseTarefas.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseTarefas.ts`, `scripts/db-audit/known-violations.json` |
| `tarefa_papeis_vagos` | Papéis sem responsável no time, à espera de alocação | roadmap | — |
| `tarefa_quadros` | Quadros de tarefas por time | ativo | `src/vendor/promo-tarefas/adapter.ts`, `src/vendor/promo-tarefas/adapters/__tests__/supabaseTarefas.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseTarefas.ts` … |
| `tarefa_robo_execucoes` | Execuções de cada robô, com resultado e erro | ativo | `src/vendor/promo-tarefas/adapters/__tests__/supabaseRobosTarefa.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseRobosTarefa.ts`, `src/vendor/promo-tarefas/components/tasks/robos/RobosTarefaView.tsx` |
| `tarefa_robo_passos` | Passos de cada robô, na ordem em que rodam | ativo | `src/vendor/promo-tarefas/adapters/__tests__/supabaseRobosTarefa.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseRobosTarefa.ts`, `src/vendor/promo-tarefas/components/tasks/robos/RobosTarefaView.tsx` |
| `tarefa_robo_versoes` | Versões publicadas de cada robô | ativo | `src/vendor/promo-tarefas/components/tasks/robos/RobosTarefaView.tsx` |
| `tarefa_robos` | Robôs de automação do módulo Tarefas | ativo | `src/vendor/promo-tarefas/adapters/__tests__/supabaseRobosTarefa.test.ts`, `src/vendor/promo-tarefas/adapters/supabaseRobosTarefa.ts`, `src/vendor/promo-tarefas/components/tasks/__tests__/TasksModule.robos.test.tsx` … |
| `tarefa_rodizio_posicao` | Posição atual do rodízio de atendimento por time | roadmap | — |
| `tarefa_times_dp` | De-para: departamento do DP -> departamento do Zapp | ativo | `src/hooks/admin/useTarefaTimesDp.ts`, `src/components/settings/TarefaTimesDpPanel.tsx`, `src/components/settings/__tests__/TarefaTimesDpPanel.test.tsx` |
| `tarefas` | Registro central das tarefas: prazo, responsável, estado e vínculo com o quadro | ativo | `src/components/CommandPalette.tsx`, `src/components/admin/CronJobsTab.tsx`, `src/components/admin/RetencaoLgpdCard.tsx` … |
| `team_chat_media_acl_r2_db_020_rb` | Infra de rollback da R2-DB-020 (ACL de mídia do chat interno): guarda o `media_bucket` original; sem policy de propósito, só service_role | parcial | `scripts/db-audit/team-chat-media-acl-r2-db-020.test.sh` |
| `team_conversation_members` | Participantes das conversas do chat interno, com leitura e silêncio | ativo | `src/components/team-chat/__tests__/useTeamChatPanel.mute.test.tsx`, `src/components/team-chat/useTeamChatPanel.ts`, `src/hooks/__tests__/useTeamChatNotifications.behavior.test.ts` … |
| `team_conversations` | Conversas do chat interno (tipo, nome e criador) | ativo | `src/components/team-chat/__tests__/team-chat-comprehensive.test.ts`, `src/hooks/team-chat/README.md`, `src/hooks/team-chat/__tests__/useTeamConversations.inbox.test.tsx` … |
| `team_message_mentions` | Quem foi mencionado em cada mensagem do Team Chat (append-only) | ativo | `src/components/team-chat/TeamMentionsDialog.tsx`, `src/hooks/team-chat/queryKeys.ts`, `src/hooks/team-chat/useTeamMentions.ts` |
| `team_message_reactions` | Reações nas mensagens do chat interno | ativo | `src/hooks/team-chat/README.md`, `src/hooks/team-chat/__tests__/useTeamMessageReactions.toggle-rpc.test.tsx`, `src/hooks/team-chat/teamChatTypes.ts` … |
| `team_message_receipts` | Recibos de entrega e leitura das mensagens do chat interno | ativo | `src/hooks/team-chat/README.md`, `src/hooks/team-chat/__tests__/useTeamConversations.test.tsx`, `src/hooks/team-chat/__tests__/useTeamMessages.test.tsx` … |
| `team_messages` | Mensagens do chat interno (autor, conteúdo e resposta) | ativo | `src/components/team-chat/__tests__/team-chat-comprehensive.test.ts`, `src/components/team-chat/__tests__/useTeamChatPanel.search-antigas.test.tsx`, `src/components/team-chat/useTeamChatPanel.ts` … |
| `training_sessions` | Sessões de treinamento de agente (cenário, mensagens e nota) | ativo | `src/components/admin/TrainingMode.tsx`, `src/components/admin/__tests__/TrainingMode.avaliacao.test.tsx` |
| `user_devices` | Dispositivos do usuário (impressão digital, navegador e sistema) | ativo | `src/hooks/__tests__/useDeviceDetection.test.tsx`, `src/hooks/ui/__tests__/useDeviceDetection.select.test.ts`, `src/hooks/ui/useDeviceDetection.ts` … |
| `user_roles` | Papéis atribuídos a cada usuário | ativo | `src/components/admin/VisibilityGrantsManager.tsx`, `src/components/admin/__tests__/VisibilityGrantsManager.a11y.test.tsx`, `src/components/admin/__tests__/useAdminData.erros-auditoria.test.ts` … |
| `user_service_accounts` | Contas de serviço do usuário (tipo, e-mail e estado) | ativo | `src/components/admin/AdminView.tsx`, `src/components/admin/__tests__/AdminView.servicosGoogle.test.tsx`, `supabase/functions/create-user/index.test.ts` … |
| `user_sessions` | Sessões do usuário (dispositivo, IP, agente e estado) | ativo | `src/hooks/__tests__/useDeviceDetection.test.tsx`, `src/hooks/ui/useDeviceDetection.ts`, `supabase/functions/detect-new-device/index.test.ts` … |
| `user_settings` | Preferências do usuário (horário de trabalho, notificações e canais) | ativo | `src/components/monitoring/hooks/useMonitoringNotifications.ts`, `src/components/notifications/SoundVolumeControl.tsx`, `src/components/onboarding/__tests__/OnboardingChecklist.test.tsx` … |
| `voice_command_logs` | Comandos de voz registrados (transcrição, ação e resposta) | ativo | `src/hooks/voice/logVoiceCommand.ts` |
| `voip_profile_credentials` | Credenciais de ramal VoIP por usuário (SIP e autenticação) | ativo | `supabase/functions/get-sip-password/index.ts` |
| `warroom_alerts` | Alertas do war-room (tipo, origem e leitura) | ativo | `src/components/dashboard/__tests__/WarRoomDashboard.estado-a11y.test.tsx`, `src/hooks/__tests__/useWarRoomAlerts.test.tsx`, `src/hooks/business/useWarRoomAlerts.ts` … |
| `webauthn_challenges` | Desafios WebAuthn pendentes, com validade | ativo | `supabase/functions/webauthn/index.test.ts`, `supabase/functions/webauthn/index.ts` |
| `webhook_failures` | Falhas de webhook registradas (endpoint, evento e payload truncado) | ativo | `supabase/functions/_shared/webhook-dead-letter.ts`, `supabase/functions/evolution-webhook/index.ts`, `supabase/functions/webhook-replay/index.ts` |
| `webhook_rate_limits` | Contador de webhooks por instância e tipo de evento, em janela | ativo | `supabase/functions/metrics/index.test.ts`, `supabase/functions/metrics/index.ts` |
| `whatsapp_connection_queues` | Vínculo entre conexão de WhatsApp e fila de atendimento | ativo | `src/hooks/__tests__/useConnectionQueues.test.tsx`, `src/hooks/inbox/useConnectionQueues.ts`, `scripts/db-audit/dispatch-scheduled-messages.test.sh` … |
| `whatsapp_connections` | Conexões de WhatsApp (instância, telefone, estado e QR) | ativo | `src/__tests__/rls-boundary.test.ts`, `src/components/admin/__tests__/CrisisRoom.canais.test.tsx`, `src/components/agents/ConnectionsHeader.tsx` … |
| `whatsapp_flows` | Fluxos do WhatsApp (JSON de telas e publicação) | ativo | `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` |
| `whatsapp_groups` | Grupos de WhatsApp conhecidos, com participantes | ativo | `src/components/groups/__tests__/GroupsView.a11y.test.tsx`, `src/hooks/chat/__tests__/useForwardMessage.test.ts`, `src/hooks/chat/useForwardMedia.ts` … |
| `whatsapp_templates` | Modelos de mensagem do WhatsApp (categoria, idioma e conteúdo) | ativo | `src/components/catalog/__tests__/WhatsAppTemplatesManager.adminGate.test.tsx`, `src/hooks/integrations/useWhatsAppTemplates.ts` |
| `whisper_messages` | Mensagens sussurradas entre agentes dentro de uma conversa | ativo | `src/components/inbox/WhisperAudioPlayer.tsx`, `src/components/inbox/WhisperMode.tsx`, `src/components/inbox/__tests__/WhisperMode.contador.test.tsx` … |
| `ai_alert_thresholds` | Limiares por escopo do alerta de consumo anômalo de IA (IA-058), ajustáveis por UPDATE sem deploy | ativo | `src/components/admin/AiAlertThresholdsCard.tsx`, `src/components/admin/__tests__/AiAlertThresholdsCard.test.tsx`, `src/hooks/admin/useAiAlertThresholds.ts` |
| `ai_capability_blocks` | Bloqueio por capacidade de IA: pausa com motivo e retomada manual (IA-058) | ativo | `src/hooks/analytics/useAIAnomalias.ts`, `tests/contracts/ia058-runtime.contract.test.ts` |
| `ai_usage_incidents` | Incidentes de consumo anômalo de IA, com dedup por escopo, alvo, sinal e janela (IA-058) | ativo | `src/hooks/analytics/useAIAnomalias.ts`, `src/components/admin/__tests__/AIAnomaliasTab.ia058.test.tsx`, `tests/contracts/ia058-runtime.contract.test.ts` |
| `automation_executions` | Execuções de automação com chave de idempotência por evento (L-05/L-06). Escrita por `run_automations` (SECURITY DEFINER); o histórico aparece no botão Histórico do gerenciador de automações, visível para admin e supervisor pela policy `Authenticated can view automation executions` | ativo | `src/components/automations/AutomationsManager.tsx`, `src/hooks/automations/useAutomationExecutions.ts`, `src/components/automations/__tests__/AutomationExecutionsPanel.test.tsx` … |
| `knowledge_base_chunks` | Trechos vetorizados dos artigos da base de conhecimento, gravados pela ingestão | ativo | `supabase/functions/ai-kb-ingest/index.test.ts`, `supabase/functions/ai-kb-ingest/index.ts` |
| `mfa_backup_codes` | Códigos de backup do segundo fator (MFA), guardados com hash (L-39) | ativo | `src/components/mfa/MFABackupCodes.tsx`, `scripts/db-audit/l39-codigos-backup-mfa.test.mjs` |
| `ops_alert_thresholds` | Limiares dos alertas operacionais calculados no servidor (CE-35) | ativo | `src/hooks/admin/useLimiaresEAlertas.ts` |
| `talkx_crm_link_issues` | Pendências do vínculo em lote Talk X ↔ CRM 360 (contato sem par ou ambíguo) | ativo | `src/components/talkx/tracking/TalkXCrmLinkBatchCard.tsx`, `src/hooks/integrations/useTalkXCrmLinkBatch.ts`, `supabase/functions/crm-integration/index.test.ts` … |
| `talkx_segment_count_history` | Ponto diário da contagem de contatos por segmento (X103) | ativo | `src/hooks/integrations/useTalkXSegmentCountHistory.ts`, `scripts/db-audit/talkx-segment-count-history.test.mjs` |

## Nota histórica

A auditoria de 28/08/2026 (§8) mediu o mesmo tipo de acoplamento. Cruzando com o que este
inventário apura hoje:

- `crisis_room_alerts` e `webhook_rate_limits` (§8.1, "sem NENHUMA referência de código") não estão
  na mesma situação hoje: `crisis_room_alerts` passou a `ativo` (painel "Alertas de crise" da Sala de
  Crise, `src/components/admin/CrisisAlertsPanel.tsx`); já `webhook_rate_limits` passou a `ativo` — a Edge `metrics` a consulta
  (`supabase/functions/metrics/index.ts:67`) e o teste dela a inclui no mock
  (`supabase/functions/metrics/index.test.ts:53`).
- `link_preview_cache_metrics` e `mfa_sessions` (§8.2, "via de escrita ausente ou acoplamento
  mínimo") também estão como `roadmap`: nenhum arquivo do repositório as cita — o efeito que a
  auditoria descrevia (limpeza por cron, policy esperando o produtor) vive no banco, não aqui.
  `mfa_sessions` é legado superado: o portão do 2FA é o nível AAL2 da sessão do Supabase Auth
  (`ProtectedRoute.tsx`, `useReauthentication.ts`) e a contingência são os códigos de backup
  (`mfa_backup_codes`). A policy FOR ALL da tabela deixaria o próprio usuário gravar `verified_at`,
  então ela NÃO pode virar portão de segurança; se um dia houver desafio por ação sensível, valide
  o AAL2/`amr` do JWT. Nada foi removido; revogar INSERT/UPDATE/DELETE de `authenticated` é
  endurecimento opcional (DDL, decisão do dono).
- `ai_budget_reservations` é `parcial`: só o ferramental (`scripts/db-audit/`,
  `scripts/qa/`, `.github/workflows/`) a cita. `talkx_alerts` saiu dessa lista e virou
  `ativo`: o card "Alertas do motor" lê os alertas abertos no acompanhamento da campanha
  (`src/hooks/integrations/useTalkXEngineAlerts.ts`, montado em `TalkXLiveMonitor.tsx`).
  `webhook_failures` passou a `ativo` (E35): o ingest de mensagem recebida grava nela
  (`_shared/webhook-dead-letter.ts`), o roteador responde 503 para pedir reenvio em falha
  transitória e a Edge `webhook-replay` reprocessa a fila. `multiplix_audience_members`, `multiplix_audiences`, `talkx_campaign_segments` e
  `talkx_conversions` saíram dessa lista: viraram `ativo` (consumidoras de produto).

As contagens de 28/08 (124 tabelas) são históricas; o catálogo de hoje tem 210.
