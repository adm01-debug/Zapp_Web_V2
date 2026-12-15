# Legado de funcionalidades + varredura do código (fachadas) — revalidação 28/11/2026
Fontes lidas: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (45 L + 12 E + 7 I + 20 C + 22 divergências) ·
`docs/EVOLUTION_API_GAPS_ANALYSIS.md` (6 gaps pendentes) · `docs/PRONTO_PRODUCAO.md` (9 fluxos) · `FEATURE_REGISTRY.md` (56 views, 11 Partial) ·
`ESTADO.md` (mapa de edges; 15 sem chamador) · `HANDOFF_NEXT_SESSION.md` (0 itens de produto; WhatsApp desligado por ordem do dono, :173) ·
`docs/CAPACIDADES.md` (1: gravação via Bitrix) · `docs/POP-ATENDIMENTO-BASICO.md` (KPI CSAT >90%, :18/:210) · `README.md` (3 promessas: CSAT :209,
campos customizáveis :214, Geo-blocking :234) · `src/components/docs/featuresSectionsData.ts` (doc in-app) · `docs/hermes/FLUXO-HERMES.md`,
`AUDIT-A-PROCESSAR-261031.md`, `RESGATE-ANALISE-261031.md`, `docs/resgate/*` (só git/branches — 0 itens de produto) ·
`docs/IMPROVEMENT_PLAN.md` e `docs/FORGOTTEN_FEATURES_REPORT.md` (não existem mais no repositório; itens deles já estão em L-xx) ·
varredura nova em `src/` + `supabase/functions/` (6 itens novos N-xx) · estado de issues/PR via `gh api` REST.

Contexto que vale para tudo: segundo `docs/PRONTO_PRODUCAO.md:15-17` o número WhatsApp (`PRINCIPAL`) está desconectado desde ~07/10 e o dono
pediu para não reconectar (`HANDOFF_NEXT_SESSION.md:173`). Logo, **nenhum executor de envio** (agendada, ausência, chatbot, interativas) pode ser
provado em produção hoje — os "CONCLUÍDO" abaixo são de código ligado ponta a ponta, não de mensagem real entregue. O snapshot do pg_cron
(`docs/contexto/supabase/cron.md`) está vazio ("_nenhum_"), então a existência dos jobs no banco ao vivo é NÃO VERIFICADA.

## Placar
| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| L — docs legados (CSF/IMPROVEMENT/FORGOTTEN/README) | 45 | 5 | 19 | 13 | 2 | 0 | 6 |
| E — engenharia (100 etapas, REFACTORING, ADRs) | 12 | 0 | 8 | 4 | 0 | 0 | 0 |
| I — issues/PR do GitHub | 8 | 5 | 1 | 0 | 0 | 1 | 1 |
| C — achados de código de 11/10 | 20 | 7 | 9 | 2 | 2 | 0 | 0 |
| G — EVOLUTION_API_GAPS_ANALYSIS | 6 | 4 | 0 | 0 | 0 | 2 | 0 |
| PP — PRONTO_PRODUCAO (fluxos críticos) | 9 | 0 | 1 | 0 | 3 | 5 | 0 |
| N — varredura nova 28/11 | 6 | 0 | 5 | 1 | 0 | 0 | 0 |
| **Total** | **106** | **21** | **43** | **20** | **7** | **8** | **7** |

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|

### L — Automação, chatbot e atendimento automático
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| L-04 | Chatbot / fluxos visuais + Chatbot L1 em mensagem recebida | PARCIAL | PARCIAL | Chatbot L1 agora é acionado pelo webhook: `supabase/functions/_shared/evolution-webhook-messages.ts:1393` (`triggerChatbotL1IfNeeded`), com 2 portões e **desligado por padrão** (flag `ai.capability.chatbot_l1`, ausência = desligado, `:607-613`). Fluxos visuais (keyword/menu/first_message) sem motor: `src/components/chatbot/ChatbotHonestNotice.tsx:7-12` ("Marcar o fluxo como Ativo não faz nada responder") | Motor dos fluxos visuais (ler `chatbot_flows.nodes/edges`, gravar `chatbot_executions`); dono ligar a flag do L1 (NÃO VERIFICADO se está ligada no banco) | P1 |
| L-05 | Automações genéricas (gatilho → ação) | PARCIAL (fachada) | PARCIAL | CRUD com `toast.success('Automação criada!')` (`src/components/automations/useAutomations.ts:55,67`); nenhum executor: `automations` só aparece em grants/índices nas migrations (grep em `supabase/functions` sem resultado); tela não avisa | Executor de `trigger_type/actions` (edge ou trigger SQL) **ou** faixa honesta como a do chatbot | P1 |
| L-06 | Sequências de follow-up | PARCIAL (fachada) | PARCIAL | CRUD `src/components/settings/FollowUpSequences.tsx`; `followup_executions` sem produtor (só migrations de março + `FollowUpExecutionsHistory.tsx` leitura) | Executor com atraso por passo + aviso na tela | P1 |
| L-08 | Boas-vindas e encerramento automáticos | NÃO IMPLEMENTADO | NÃO INICIADO | `src/components/settings/MessagesSettings.tsx:19-20,195` ("nenhum executor versionado lê ou envia") | Campo versionado + executor no webhook (mesmo molde da ausência, `evolution-webhook-messages.ts:443`) | P2 |
| L-09 | Auto-fechamento de conversas inativas | PARCIAL | PARCIAL | Edge com modo cron `supabase/functions/auto-close-conversations/index.ts:12-14`; **nenhum** `cron.schedule` a chama (grep em migrations/workflows só acha comentário em `20261007013217`); `ESTADO.md:57` "sem chamador no repositório" | Migration com `cron.schedule` + `net.http_post` (molde `20261120080000_scheduled_report_cron.sql:79`) | P2 |
| L-10 | Distribuição automática (round-robin/menor carga) | NÃO IMPLEMENTADO | DIVERGENTE | Campos só no tipo/default (`src/hooks/system/useUserSettings.ts:31-32,63-64`); tela agora é honesta: "Recurso não implementado neste sistema" (`src/components/settings/AutomationSettings.tsx:47`) | Decidir: implementar no roteamento (Talk-me) ou retirar os campos | P2 |

### L — Satisfação
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| L-12 | Pesquisa CSAT ao cliente | PARCIAL (fachada) | DIVERGENTE | Salvar config mostra "As pesquisas de satisfação serão enviadas automaticamente" (`src/components/settings/CSATAutoConfig.tsx:80,106`) mas nenhuma edge envia/recebe (grep `csat` em `supabase/functions` só acha IA de resumo/análise); `submitSurvey` sem chamador (`src/hooks/business/useCSAT.ts:101,126`) | Envio pós-encerramento pelo webhook + captura da nota na resposta do cliente; até lá, trocar o toast por aviso honesto | P1 |
| L-13 | NPS periódico | NÃO IMPLEMENTADO | NÃO INICIADO | Só `survey_type: 'manual'` (`src/hooks/business/useNPSSurveys.ts:115`) | Disparo periódico | P2 |
| L-14 | Métricas de satisfação | PARCIAL | PARCIAL | Telas montadas (`src/components/dashboard/overview/CsatCard.tsx:21`, `src/components/csat/CSATDashboard.tsx:20`) sem fonte de dado (depende de L-12) | L-12 | P2 |

### L — Notificações, PWA, idioma
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| L-15 | PWA + Web Push | NÃO IMPLEMENTADO | DIVERGENTE | `src/config/service_worker.ts:7-8` (`SERVICE_WORKER_ENABLED = false`); `public/sw.js` inexistente (`ls public` só `manifest.json`) | Decisão do dono; VitePWA + VAPID no servidor | P3 |
| L-16 | Idiomas PT/EN/ES | PARCIAL (fachada) | DIVERGENTE | Seletor existe (`src/components/settings/LanguageSelector.tsx`, `AppearanceSettings.tsx:11`); nenhum componente usa `useTranslation`/`t()` (grep só acha esses 2) | Traduzir telas ou tirar o seletor | P3 |
| L-17 | Atalhos do app instalado | PARCIAL | PARCIAL | `public/manifest.json:44` (shortcuts) sem SW (L-15) | L-15 | P3 |

### L — Relatórios, contatos, CRM
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| L-03 | Exportar relatórios (PDF/Excel/CSV) | PARCIAL | DIVERGENTE | Só o relatório de campanha Talk X exporta (`src/lib/talkxReportPdf.ts`, PR #2550); Relatórios gerais: `getExportData` desestruturado e não usado (`src/components/reports/AdvancedReportsView.tsx:42`) | Botão de exportar em Relatórios usando `getExportData` | P2 |
| L-22 | Avatar gerado por IA | NÃO IMPLEMENTADO | DIVERGENTE | Componente removido; nada equivalente (doc CSF 5.12 ainda cita) | Corrigir doc ou implementar | P3 |
| L-23 | Histórico de versões de registros | NÃO IMPLEMENTADO | DIVERGENTE | `src/hooks/system/useVersions.ts` também foi removido (ls: inexistente) | Corrigir doc (CSF 6.16) | P3 |
| L-24 | Campos customizáveis de contato | PARCIAL | PARCIAL | `useContactCustomFields` só usado no Talk X (`src/components/talkx/TalkXCampaignWizard.tsx`, `TalkXWizardDelivery.tsx`); sem tela no cadastro; README promete (`README.md:214`) | UI no detalhe/cadastro do contato | P2 |
| L-25 | Bitrix24 configurável pela tela | PARCIAL (fachada) | PARCIAL | URL/domínio só em `useState` e ignorados; teste usa segredo do servidor (`src/components/integrations/BitrixIntegrationView.tsx:13-14,28-30`) | Persistir/validar config ou tirar os campos | P3 |

### L — Integrações e telas-fachada
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| L-27 | Meta Conversions API | PARCIAL | PARCIAL | "envio para a Meta… ainda não foi implementado" (`src/components/meta-capi/MetaCAPIView.tsx:58-60,127`); menu "Em Desenvolvimento" (`src/services/navigation.service.ts:146-149`) | Envio ao Graph API + `sent_to_meta` | P3 |
| L-28 | Google Calendar | NÃO IMPLEMENTADO | NÃO INICIADO | Tela demo (`src/components/integrations/GoogleCalendarIntegration.tsx:44,87`); "desconectar" dá `toast.success` sem nada conectado (`:27`) | OAuth Google + sync | P3 |
| L-29 | n8n | NÃO IMPLEMENTADO | PARCIAL | Tela agora honesta: "não conecta, não testa webhooks e não salva" (`src/components/integrations/N8nIntegrationView.tsx:9,34-37`; `IntegrationsHub.tsx:22`) | Persistência real de webhooks ou retirar do hub | P3 |
| L-30 | Sentry | NÃO IMPLEMENTADO | NÃO INICIADO | Tela demo (`src/components/integrations/SentryIntegrationView.tsx:64-67,115`); sem `@sentry/*` no `package.json` | SDK + source maps | P3 |
| L-31 | WhatsApp Flows | PARCIAL (fachada) | PARCIAL | Builder grava JSON e mostra "Flow criado!" (`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx:106-111`); no menu principal (`navigation.service.ts:89`) **sem** aviso de demo (grep "demonstra" sem resultado no arquivo) | Publicar na Meta + enviar, ou faixa honesta/mover para "Em Desenvolvimento" | P3 |
| L-32 | Provedor WhatsApp Cloud API oficial | NÃO IMPLEMENTADO | NÃO INICIADO | `supabase/functions/_shared/providers/registry.ts:82-86` | Provider `cloud` | P3 |
| L-33 | Templates com aprovação oficial Meta | PARCIAL | PARCIAL | Status é do cadastro local (`src/hooks/integrations/useWhatsAppTemplates.ts:36-40`); Talk X ganhou gestão de templates (#3426) mas sem sync Meta | Sync com Meta (depende de L-32) | P3 |
| L-34 | Instagram/Telegram/Messenger/Webchat | PARCIAL | PARCIAL | "Cadastro sem executor… não ativa recebimento nem envio" (`src/lib/omnichannel/execucaoDeCanais.ts:102-107`) | Executor por canal + credenciais | P2 |
| L-35 | API pública | BLOQUEADO (dono) | BLOQUEADO | `supabase/functions/public-api/index.ts:7` (410) | Decisão do dono + credenciais por empresa | P3 |
| L-36 | Stripe e Google Sheets no hub | NÃO IMPLEMENTADO | NÃO INICIADO | Hub só tem n8n/Sentry (demo) + Bitrix24 (`src/components/integrations/IntegrationsHub.tsx:15-40`) | Retirar do doc ou implementar | P3 |

### L — Segurança, LGPD, IA, telefonia, webhooks
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| L-37 | LGPD — eliminação de dados | PARCIAL (fachada) | PARCIAL | Pedido vira só `log_audit_event('gdpr_deletion_request')` + "Um administrador irá processar em até 30 dias" (`src/components/compliance/LGPDComplianceView.tsx:36,49`); nenhuma fila/tela lê esse evento (grep só acha o próprio arquivo) | Fila de pedidos + tela do admin + execução | P2 |
| L-39 | Códigos de backup do 2FA | PARCIAL | PARCIAL | `src/components/mfa/MFABackupCodes.tsx` só importado por testes; nenhuma tabela/validação de backup code (grep `backup_code` sem resultado em migrations/functions) | Persistir hash + validar no login + montar tela | P2 |
| L-40 | Mascarar CPF/cartão antes da IA | IMPLEMENTADO | IMPLEMENTADO | Máscara no **cliente** (`mascararParaIA`, ex. `src/components/inbox/ConversationSummary.tsx`) **e no servidor**: `redactAiMessages` (`supabase/functions/_shared/redact-pii.ts`) aplicada em `ai-proxy/index.ts` (chatMessages, L634) e em `generateWithRouting` (`_shared/ai-generate.ts`), cobrindo jobs internos; mascara CPF/CNPJ/cartão em texto e em partes `{type:'text'}` sem remover nem reordenar mensagens | — | P1 |
edactAiMessages (_shared/redact-pii.ts) roda em i-proxy/index.ts (chatMessages, L634) e em generateWithRouting (_shared/ai-generate.ts), cobrindo tamb\u00e9m jobs internos; mascara CPF/CNPJ/cart\u00e3o em texto e em partes {type:'text'} sem remover nem reordenar mensagens | \u2014 | P1 |
| L-41 | Embeddings / busca semântica da Base de Conhecimento | PARCIAL | PARCIAL | `supabase/functions/ai-kb-ingest/index.ts:230-231` ("Nenhuma embedding é gerada aqui") | Gerar embeddings + busca vetorial | P2 |
| L-42 | Rotação de credenciais Evolution GO (runbook) | NÃO IMPLEMENTADO | PARCIAL | grep de rotação de `EVOLUTION_API_KEY`/`EVOLUTION_INSTANCE_TOKEN` em `docs/runbooks` e `docs/agentes` sem resultado; issue #380 aberta | Runbook de rotação | P2 |
| L-43 | Gravação/reconciliação de chamadas | BLOQUEADO (dono/Joaquim: N8N + `BITRIX_WEBHOOK_URL`) | BLOQUEADO | `supabase/functions/sync-call-records/index.ts:13,27,155` (agendamento externo no N8N) | Segredo + agendador | P3 |
| L-44 | Eventos Evolution STATUS_INSTANCE / LOGOUT_INSTANCE / SEND_MESSAGE_UPDATE | NÃO IMPLEMENTADO | NÃO INICIADO | Nenhum handler em `supabase/functions/evolution-webhook/` (só citados em `evolution-api` e `webhook-diagnostic`) | Handler de logout/status (alerta de número derrubado) | P2 |

### E — Engenharia
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| E-02 | Web Vitals oficial (RUM) | PARCIAL | PARCIAL | `web-vitals` ausente no `package.json` | Lib + destino | P3 |
| E-03 | Gate Lighthouse | NÃO IMPLEMENTADO | NÃO INICIADO | `lighthouse`/`@lhci` ausentes no `package.json` | Gate de CI | P3 |
| E-04 | SLO/SLI e alertas | PARCIAL | PARCIAL | sem mudança detectada (sem monitor externo) | Alertas por SLO | P2 |
| E-05 | Game day / restore provado | NÃO IMPLEMENTADO | NÃO INICIADO | Só a ficha `docs/pendencias/game-day-exerca-cio-de-dr-restore-provado-e05.md` | Exercício com evidência (dono) | P2 |
| E-06 | Release candidata / canary | NÃO IMPLEMENTADO | NÃO INICIADO | Só `docs/pendencias/release-candidata-sign-off-canary-e06.md` | Processo | P3 |
| E-07 | Cobertura além de lib/services | PARCIAL | PARCIAL | Pisos 36/35/43/31 (`vitest.config.ts:38-42`); issue #376 aberta | Incluir hooks/componentes | P3 |
| E-08 | Remover `any` explícito | PARCIAL | PARCIAL | 35 ocorrências `: any`/`as any` fora de teste (eram 49); issue #374 aberta | Zerar/ratchet | P3 |
| E-09 | 1 EmptyState | PARCIAL | PARCIAL | Ainda 5: `ui/EmptyState`, `ui/GenericEmptyState`, `ui/empty-states/ContextualEmptyState`, `tasks/TasksEmptyState`, `contacts/ContactEmptyState` (+ `ui/empty-states.tsx` órfão) | Consolidar | P3 |
| E-10 | Componentes duplicados | PARCIAL | PARCIAL | `MetricComparison/TrendIndicator/MiniSparkline` resolvidos; persistem `FloatingParticles` (dashboard × voice), `ConversationHeatmap` e `ScheduledReportsManager` (reports × dashboard; o de `reports/` é órfão) | Apagar as cópias | P3 |
| E-11 | Camada de serviços | PARCIAL | PARCIAL | 20 arquivos em `src/services` (eram 13) | Migração gradual | P3 |
| E-12 | Alerta de custo multiplataforma | PARCIAL | PARCIAL | Só IA (`supabase/functions/searchbox-budget-alert/index.ts:1-3`) | Vercel/Supabase/ElevenLabs | P3 |
| E-13 | E2E de chatbot/automação | NÃO IMPLEMENTADO | NÃO INICIADO | `ls e2e` sem spec de chatbot/automação | Spec do L1 com flag ligada | P3 |

### I — Issues
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| I-375 | Quebrar god-file do Talk X | PARCIAL | PARCIAL | `src/components/talkx/TalkXCampaignRunning.tsx` = 968 linhas (era 956); issue aberta | Dividir | P3 |
| I-377 | Auditoria de banco | NÃO VERIFICÁVEL | não verificável | issue aberta (`gh api …/issues/377`: open); exige SQL no banco | Rodar auditoria só leitura | P3 |

### C — Achados de código de 11/10
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| C-01 | Team Chat: sair/renomear grupo | PARCIAL | PARCIAL | Transferir depto ligado (`src/components/team-chat/TeamChatPanel.tsx:103` → `TeamChatHeader.tsx:247`); `onRenameGroup/onLeaveGroup` existem no header (`:63-64,253`) mas o painel não passa (`TeamChatPanel.tsx:101-106`); `GroupManagementDialog.tsx` e `TransferConversationDialog.tsx` sem importador | Passar os handlers (RPC `leave_team_group` existe) | P2 |
| C-03 | Aceite de convite de departamento | PARCIAL | PARCIAL | Hook pronto (`src/hooks/team-chat/useRedeemDepartmentInvite.ts:44`), componente `EnterDepartmentByCode.tsx` só em teste; tela bloqueada ainda manda "Solicite um convite" (`TeamChatPanel.tsx:91`) | Montar `<EnterDepartmentByCode />` no bloqueio (`TeamChatPanel.tsx:78-95`) | P2 |
| C-04 | RPCs do Team Chat sem consumidor | PARCIAL | PARCIAL | Ligadas agora: `get_team_inbox`, `get_team_messages_page`, `search_team_messages`, `toggle_team_reaction`, `mark_team_conversation_read`, `set_team_member_pref`, `transfer_team_conversation_*`; ainda sem uso em `src/`: `leave_team_group`, `remove_team_member`, `set_team_member_role` | Ligar (C-01) ou dropar | P3 |
| C-06 | Videochamada | NÃO IMPLEMENTADO | NÃO INICIADO | `toast.info('Em breve', 'Videochamada estará disponível em breve.')` (`src/components/inbox/contact-details/ContactActionButtons.tsx:181`) | Decisão de produto | P3 |
| C-11 | Talk X: peças prontas não ligadas | PARCIAL | PARCIAL | Ligados: `TalkXCampaignPaused` (`TalkXView.tsx:56`), `TalkXKeyMetricsCard`/`TalkXSentSummaryChart` (`TalkXCampaignPaused.tsx:16-17`); ainda só em teste: `TalkXInteractiveEditor.tsx`, `TalkXMediaDropzone.tsx`, `TalkXHelp.tsx` | Montar no wizard ou apagar | P3 |
| C-12 | Multiplix: vozes, retornos, falhas | PARCIAL | PARCIAL | Retornos ligados (`src/components/multiplix/MultiplixMonitor.tsx:15`), fila morta ligada (`src/hooks/system/useMultiplixDeadLetters.ts`, #3392); edge `multiplix-voices` sem chamador (`ESTADO.md:103`) | Ligar seletor de voz ou remover edge | P3 |
| C-13 | Multiplix: RPCs `*_recipient` legadas | PARCIAL | PARCIAL | Ainda no banco ao vivo: `claim/complete/mark_dispatch_started/persist_snapshot/record_delivered/record_sent/release/reschedule_multiplix_recipient` (`docs/contexto/supabase/functions.md`) | Migration de drop (DDL → dono) | P3 |
| C-14 | Agente de voz ElevenLabs ConvAI | NÃO IMPLEMENTADO | NÃO INICIADO | Edge `elevenlabs-agent-token` sem chamador (`ESTADO.md:72`); `@elevenlabs/react` deixou de ser morto (`src/components/inbox/RealtimeTranscription.tsx:2`) | Decidir/remover a edge | P3 |
| C-15 | `external-db-bridge` | PARCIAL | PARCIAL | Sem chamador (`ESTADO.md:84`; front usa `external-db-proxy`); só endurecido (SEC-Z018) | Remover ou usar | P3 |
| C-16 | Código morto de UI | PARCIAL | PARCIAL | Hoje 23 `.tsx` sem importador + 22 só por teste (eram 70 + 35) — lista na seção de fachadas | Apagar/ligar | P3 |
| C-17 | Doc dentro do app afirma 100% | PARCIAL | DIVERGENTE | `featureState` marca "active" tudo sem gate (`src/components/docs/featuresSectionsData.ts:397-400`); lista CSAT (`:143-147`), "Mensagem de pagamento (PIX)", "Carrinho de compras" (`:154-155`) | Gates por estado real | P2 |
| C-19 | Prévia de links (proxy de saída) | BLOQUEADO (dono: DNS/TLS/Traefik + segredo) | BLOQUEADO | `supabase/functions/_shared/secure-egress.ts:97-99` | Subir proxy + `PREVIEW_EGRESS_*` | P3 |
| C-20 | Sync CRM (outbox → Singu) | BLOQUEADO (dono) | BLOQUEADO | `.github/workflows/crm-sync-worker.yml:2-20` (schedule comentado, `vars.CRM_SYNC_WORKER_ENABLED` inexistente) | Decisão de religar | P3 |

### G — EVOLUTION_API_GAPS_ANALYSIS
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| G-03 | Retry com backoff exponencial no envio | NÃO VERIFICÁVEL | doc "PENDENTE" | Classificação `retryable/ambiguous` existe (`supabase/functions/message-delivery/index.ts:54-92`); política de backoff não conferida | Conferir agendamento de nova tentativa | P3 |
| G-05 | Job de reconciliação de envio | NÃO VERIFICÁVEL | doc "PENDENTE" | `supabase/functions/_shared/effect-reconcile.ts` existe; ligação a cron não conferida | Conferir chamador | P3 |

### PP — PRONTO_PRODUCAO (estado do doc em 01/11; não reconferido em produção)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| PP-2 | Conectar número WhatsApp | BLOQUEADO (dono pediu não reconectar) | — | `docs/PRONTO_PRODUCAO.md:15`; `HANDOFF_NEXT_SESSION.md:173` | Dono autorizar reconexão | P0 |
| PP-3 | Receber mensagem | BLOQUEADO (depende de PP-2) | — | `docs/PRONTO_PRODUCAO.md:16` (última recebida 07/10) | PP-2 | P0 |
| PP-4 | Enviar mensagem | BLOQUEADO (depende de PP-2) | — | `docs/PRONTO_PRODUCAO.md:17` | PP-2 | P0 |
| PP-1, PP-5…PP-8 | Login/papéis, inbox, contatos, admin, filas | NÃO VERIFICÁVEL | — | `docs/PRONTO_PRODUCAO.md:14,18-21` (E2E logado não terminava) | Prova em produção + E2E logado verde | P1 |
| PP-9 | Saúde da conexão | PARCIAL | — | `docs/PRONTO_PRODUCAO.md:22` (detecta, não reconecta) | Reconexão | P1 |

### N — Varredura nova 28/11
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| N-01 | Talk X: recorrência "Personalizado" no agendamento | PARCIAL | — | `src/components/talkx/TalkXCampaignScheduled.tsx:564` (`disabled`, "em breve") | Implementar ou tirar a opção | P3 |
| N-02 | Talk X: segmentar por lead score / risk score | NÃO IMPLEMENTADO | — | "Em breve: este indicador ainda não é calculado" (`src/components/talkx/segments/RuleRow.tsx:41`; `src/hooks/integrations/useTalkXSegments.ts:88-98`) | Calcular os scores no banco | P3 |
| N-03 | Restos do módulo de pagamentos removido | PARCIAL (lixo) | — | `src/hooks/payments/usePaymentLinks.ts:2,48,51` (lança "não implementado") e `src/components/payments/PaymentLinksView.tsx` só usados por teste, após a remoção decidida (#2690/#2693) | Apagar arquivos + teste | P3 |
| N-04 | Texto da ausência diz que nada envia (mas envia) | PARCIAL | — | `src/components/settings/MessagesSettings.tsx:41-42` "Nenhum executor versionado envia" × executor real `supabase/functions/_shared/evolution-webhook-messages.ts:443,1378` | Corrigir o texto da tela | P2 |
| N-05 | Cards do copiloto prontos e não montados | PARCIAL | — | Só em teste: `src/components/inbox/copilot/{BrindeMeter,InsightCard,MissingQuestions,StageIndicator}.tsx`, `inbox/tabs/ContactStatsStrip.tsx`, `settings/ConnectionAlertPreferences.tsx` | Montar ou apagar | P3 |
| N-06 | Cópias substituídas ainda no repo | PARCIAL | — | Só em teste/sem importador: `src/components/CommandPalette.tsx` (há `keyboard/CommandPaletteHost.tsx`), `calls/DialPad.tsx` (telefonia usa `TelefoniaView`), `reports/ScheduledReportsManager.tsx`, `team-chat/ParticipantStatsGraph.tsx`, `inbox/{AIToolsPopover,MessagePreview,AnalysisBadges,BusinessHoursBadge}.tsx`, `inbox/chat/ChatHeaderToolbar.tsx` | Apagar | P3 |

## Fechados desde 11/10
| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| L-01 | Envio de mensagem agendada | Função `dispatch_scheduled_messages` + `cron.schedule('dispatch-scheduled-messages','* * * * *')` (`supabase/migrations/20261011133612_dispatch_scheduled_messages.sql:296-300`), máquina de estado `20261016013528`, conexão caída `20261113171600`; função existe no banco ao vivo (`docs/contexto/supabase/functions.md:134`). Job no pg_cron e entrega real: NÃO VERIFICADOS (número desconectado) | migration 20261011133612 (após a base `99aa53f`) |
| L-02 | Mensagens interativas (botões/listas) | `src/components/inbox/chat/useChatPanelHandlers.ts:630-660` envia por `sendRichOutboundMessage` (`enqueue_rich_outbound_message`, migration `20261005130925`); rotas `send-list/send-buttons` (`supabase/functions/evolution-api/index.ts:1471-1472`). Entrega pela Evolution GO NÃO VERIFICADA | — |
| L-07 | Mensagem de ausência | `sendAwayMessageIfNeeded` (`supabase/functions/_shared/evolution-webhook-messages.ts:443`) chamado em `:1378`; decisão no banco `should_send_away_message` (`supabase/migrations/20261113170200_away_message_rpcs.sql`). Tela ainda diz que não envia (N-04) | migration 20261113170200 |
| L-19 | Relatórios agendados por e-mail | `cron.schedule('send-scheduled-report-trigger','*/2 * * * *')` (`supabase/migrations/20261120080000_scheduled_report_cron.sql:79-83`); tela montada (`src/components/dashboard/DashboardView.tsx:19`) | #3303 (evidência de deploy DASH-083) |
| L-38 | Whitelist de IP / bloqueio por país em todas as Edges | `requireAuth` aplica `resolve_network_policy` antes do handler (`supabase/functions/_shared/validation.ts:530-556`) | — |
| L-11 | Campanhas Clássicas (CANCELADO/SUBSTITUÍDO) | `src/components/campaigns/` removido em `025d0258` (16/10); motor de envio em massa é o Talk X (`talkx-scheduler-1min`) | 025d0258 |
| L-18 | Exportação automática (CANCELADO) | `AutoExportManager.tsx` removido (grep `AutoExport` em `src/` vazio); já era bloqueado por LGPD | — |
| L-20 | Pipeline de vendas (CANCELADO/SUBSTITUÍDO) | Fusão Quadro→Tarefas (E07): `src/hooks/system/useNavigationHistory.ts:111-117` | — |
| L-21 / L-26 | Carrinho/PIX no chat e Links de pagamento (CANCELADO) | Decisão 03/11: "remove módulo de pagamentos/compras do front (decisão 2026-11-03)" e drop de `payment_links/contact_purchases`; menu sem `payments`. Restos em N-03 e doc in-app ainda promete (C-17) | #2690, #2693, #2674 |
| L-45 | Etiqueta WA → estágio do pipeline (CANCELADO) | Pipeline removido (L-20); handler grava tag `wa:<id>:<nome>` (`supabase/functions/_shared/evolution-webhook-handlers.ts:389-393`) | — |
| I-1899 | CORS do domínio `zappweb.app.br` | `supabase/functions/_shared/cors-origins.ts:15-16`; PR fechada 15/10 | #1899 / #3374 |
| I-1265, I-1266, I-1267 | Reação cross-team, RPC do Team Chat, guards Multiplix | Issues fechadas 16/10 (`gh api`); correções nas migrations `20260930260000/280000/300000` | — |
| I-378 | Auto-delete de branch | `scripts/ci/github-settings-baseline.json:26` (`delete_branch_on_merge: true`); **issue #378 continua aberta** | — |
| I-382 | Status do plano Talk X 100 (CANCELADO/SUBSTITUÍDO) | Plano substituído pelo V4; **issue #382 continua aberta** | — |
| C-02 | Painel de performance do Team Chat | `src/components/team-chat/TeamChatPanel.tsx:105,125` | — |
| C-05 | Encaminhar arquivo (aba Arquivos) | grep "Disponível em breve" em `src/` vazio | #3004 |
| C-07 | Journey: ligações e e-mails | `src/hooks/chat/journey/useJourneyTimeline.ts:65-66`; `src/components/inbox/tabs/JourneyTab.tsx:17` | #3429, #3435 |
| C-08 | E-mails não lidos por contato | `src/components/inbox/contact-details/ContactActionButtons.tsx:19`; `RealtimeInboxView.tsx:25` | — |
| C-09 | Histórico de envio da mensagem | `src/components/inbox/chat/MessageHoverToolbar.tsx:7` | — |
| C-10 | Painéis CRM no detalhe do contato | `src/components/inbox/ContactDetails.tsx:12-13` | #3248 |
| C-18 | WhatsApp por departamento | `src/hooks/team-chat/useDepartmentManagement.ts:253` → `department-management/DepartmentWhatsAppView.tsx:30` montado em `DepartmentManagementDialog.tsx:7` | — |
| G-01, G-02 | HMAC e rate limit do webhook Evolution | `supabase/functions/evolution-webhook/index.ts:110,133-134` | — |
| G-04 | Fila dead-letter de webhook com replay | edge + tela | #3397, #3424 |
| G-06 | PRESENCE/CONTACTS/CHATS/CALL/LABELS tratados | já tratados em 11/10 (`evolution-webhook/index.ts:294-312`, divergência 12 do anexo 08) | — |

## Fachadas e promessas visíveis que não funcionam
- **Configurações → CSAT**: salvar mostra "As pesquisas de satisfação serão enviadas automaticamente" e nada envia (`src/components/settings/CSATAutoConfig.tsx:80`); o POP cobra CSAT > 90% (`docs/POP-ATENDIMENTO-BASICO.md:18,210`) e o README promete (`README.md:209`).
- **Automações e Follow-up**: criar regra/sequência dá "Automação criada!" (`src/components/automations/useAutomations.ts:55`) sem nenhum executor e sem aviso na tela.
- **Chatbot (fluxos visuais)**: fluxo "Ativo" não responde (faixa honesta em `ChatbotHonestNotice.tsx:18`); o L1 responde só com a flag `ai.capability.chatbot_l1` ligada (padrão desligado).
- **Boas-vindas/encerramento**: não existem; a ausência existe mas a tela diz que não (`MessagesSettings.tsx:41-42`).
- **Idioma**: trocar para EN/ES não traduz nada (`LanguageSelector.tsx`; zero `useTranslation` em `src/`).
- **WhatsApp Flows** (menu principal, `navigation.service.ts:89`): "Flow criado!" (`WhatsAppFlowsBuilder.tsx:111`), o cliente nunca recebe o formulário; sem aviso de demonstração.
- **LGPD → excluir meus dados**: "Um administrador irá processar em até 30 dias" (`LGPDComplianceView.tsx:49`), mas nenhuma tela ou fila mostra o pedido.
- **Google Calendar**: botão "Desconectar" dá `toast.success('Google Calendar desconectado')` sem nada conectado (`GoogleCalendarIntegration.tsx:27`).
- **Bitrix24**: URL e domínio digitados são ignorados; o teste usa o segredo do servidor (`BitrixIntegrationView.tsx:13-14,28-30`).
- **Templates "Aprovado"**: o selo é do cadastro local, não da Meta (`useWhatsAppTemplates.ts:36-40`).
- **Canais Instagram/Telegram/Messenger/Webchat**: o cadastro não liga recebimento nem envio (`execucaoDeCanais.ts:102-107`).
- **Meta CAPI, n8n, Sentry**: telas de demonstração, agora com aviso (`MetaCAPIView.tsx:58-60`, `N8nIntegrationView.tsx:34-37`, `SentryIntegrationView.tsx:64-67`).
- **Videochamada**: botão mostra "Em breve" (`ContactActionButtons.tsx:181`).
- **Team Chat**: não-membro vê "Solicite um convite ao administrador" mas o componente de entrar por código está pronto e desmontado (`TeamChatPanel.tsx:91`, `EnterDepartmentByCode.tsx`); sair/renomear grupo sem fiação (`TeamChatPanel.tsx:101-106`).
- **Doc in-app ("Documentação")**: marca como ativo tudo que não tem gate (`featuresSectionsData.ts:397-400`), incluindo CSAT, carrinho e pagamento PIX (`:143-155`) — os dois últimos foram removidos por decisão em 03/11.
- **Relatórios**: nenhum botão de exportar nos relatórios gerais (`AdvancedReportsView.tsx:42`); só o relatório de campanha Talk X exporta.
- **Talk X**: "Personalizado (em breve)" na recorrência (`TalkXCampaignScheduled.tsx:564`) e lead/risk score "em breve" na segmentação (`RuleRow.tsx:41`) — bloqueados de forma honesta.
- **Código órfão (C-16)**: 23 `.tsx` sem importador (ex.: `ErrorBoundary.tsx`, `SearchInput.tsx`, `cognitive/ProgressiveDisclosure.tsx`, `dashboard/{DraggableWidgetContainer,MetricComponents,SatisfactionAgentRanking,SentimentHelpers}.tsx`, `effects/{ParallaxContainer,ScrollEffects}.tsx`, `gamification/AchievementDetailDialog.tsx`, `team-chat/{GroupManagementDialog,TransferConversationDialog,TeamChatA11y}.tsx`, `ui/empty-states.tsx`) + 22 só usados por teste (ex.: `mfa/MFABackupCodes.tsx`, `payments/PaymentLinksView.tsx`, `talkx/{TalkXInteractiveEditor,TalkXMediaDropzone}.tsx`, `inbox/{LinkPreview,SentimentIndicator,TemplatesWithVariables,KeyboardShortcutsHelp}.tsx`). Edges sem chamador no repo: `auto-close-conversations`, `elevenlabs-agent-token`, `external-db-bridge`, `multiplix-voices`, `send-email`, `talkx-report` e outras (`ESTADO.md:57-118`).
- TODO/FIXME reais: só `src/hooks/payments/usePaymentLinks.ts:2` (código morto); os demais "TODO" são a palavra "todo" em comentários.
