# Tarefas/Quadro · Catálogo · Mapa/Busca · Etiquetas · Evolution GO multi-conexão · Filas, SLA e Distribuição — revalidação 28/11/2026

Base: `main` @ `30bb871`, somente leitura. Banco: snapshot ao vivo versionado em `docs/contexto/supabase/` (policies, functions, tables, vault, migrations.md); `cron.md` do snapshot veio vazio ("_nenhum_"), então nada sobre pg_cron foi provado por ele.

Fontes lidas: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (≈150 pendências + placar de 15 planos) · `docs/design/PLANO_TAREFAS_FINALIZACAO_100_ETAPAS.md` (100) · `docs/design/PLANO_TAREFAS_QUADRO_FUSAO_150_ETAPAS.md` (150, substituído em 29/09, não pontuado) · `docs/plans/PLANO_FUSAO_QUADRO_TAREFAS_50_ETAPAS_2026-10-07.md` (50) · `docs/plans/PLANO_TAREFAS_NIVEL_DESIGN_200_ETAPAS_2026-10-11.md` (200 etapas, 12 blocos; novo) · `docs/catalogo/PLANO_FINALIZACAO_CATALOGO_100.md` (100) · `docs/mapa/PLANO_FINALIZACAO_100_ETAPAS_2026-09-29.md` (100) · `docs/mapa/PLANO_BUSCA_SEARCHBOX_50_ETAPAS.md` (50, substituído) · `docs/audits/PLANO_REMOCAO_ETIQUETAS_100_ETAPAS_2026-09-27.md` (100) · `docs/plans/PLANO_REMOCAO_TAGS_2026-10-12.md` (9 cartões TG-A..TG-I; novo) · `docs/audits/PLANO_MULTI_CONEXAO_EVOLUTION_GO_50_ETAPAS_2026-09-25.md` (50) · `docs/migration/GO_GAPS.md` + `docs/migration/PLANO.md` (substituídos na prática; 6 resíduos) · `docs/DISTRIBUTION-FALLBACKS.md` (7) · `docs/SLA-ESCALATION-CRON.md` (6) · `docs/adr/ADR-009-arquitetura-sla-canonica.md` (5 decisões, já vigentes no código) · `docs/plans/PLANO_100_ETAPAS_PARIDADE_V1_V3_2026-09-01.md` (só 027/028/077/078) · Y16/Y17 (14 + 14 achados de a11y) · `docs/pendencias/` da área (E16, E23, CT-10, CT-64, E27 etc., usados só como ponteiro) · lista de commits desde 11/10.

## Placar

Os planos substituídos (Fusão 150, Search Box 50, Catálogo Implementação 100) não entram nas somas. O plano de 200 etapas foi pontuado **por bloco**: cada bloco recebeu o estado que domina nele. É uma estimativa, porque o plano não marca as etapas.

| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| Tarefas — Finalização 100 | 100 | 98 | 0 | 0 | 2 | 0 | 0 |
| Tarefas — resíduos v1/auditorias + Y16 | 7 | 2 | 1 | 3 | 0 | 1 | 0 |
| Fusão Quadro→Tarefas 50 | 50 | 32 | 1 | 2 | 0 | 15 | 0 |
| Tarefas — Nível Design 200 (novo, por bloco) | 200 | 107 | 74 | 4 | 0 | 15 | 0 |
| Catálogo — Finalização 100 (CT) | 100 | 78 | 5 | 2 | 14 | 1 | 0 |
| Catálogo — extras (Y22-6, Y22-8, §10, §12, DEC-1) | 5 | 1 | 1 | 1 | 1 | 1 | 0 |
| Mapa/Search Box — Finalização 100 | 100 | 96 | 0 | 0 | 3 | 0 | 1 |
| Mapa — extras (perFile, E98-b) | 2 | 0 | 0 | 0 | 1 | 1 | 0 |
| Remoção de Etiquetas 100 (27/09) | 100 | 54 | 0 | 0 | 6 | 32 | 8 |
| Remoção da função Tags (12/10, TG-A..I) (novo) | 9 | 1 | 3 | 4 | 0 | 1 | 0 |
| Multi-conexão Evolution GO 50 | 50 | 25 | 7 | 6 | 5 | 7 | 0 |
| Recursos GO sem equivalente (GO-01..12) | 12 | 6 | 1 | 5 | 0 | 0 | 0 |
| DOC-DIST-001 (distribuição) | 7 | 0 | 5 | 2 | 0 | 0 | 0 |
| DOC-CRON-001 (escalonamento de SLA) | 6 | 0 | 1 | 5 | 0 | 0 | 0 |
| Paridade V1/V3 — 027, 028, 077, 078 | 4 | 2 | 1 | 1 | 0 | 0 | 0 |
| A11y Y17 (Filas/SLA/War Room/Catálogo) | 14 | 2 | 0 | 1 | 0 | 11 | 0 |
| Filas/SLA — achados fora de plano | 7 | 1 | 4 | 2 | 0 | 0 | 0 |
| Migração fresh install / handoffs / ADR | 6 | 0 | 2 | 0 | 1 | 1 | 2 |
| **Total** | **779** | **505** | **106** | **38** | **33** | **86** | **11** |

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)

### Tarefas — Finalização 100 e resíduos
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| 96 | Conferência dos lembretes migrados | BLOQUEADO (Joaquim) | BLOQUEADO | docs/design/TAREFAS_QUADRO_STATUS.md:819 | Dono abrir a tarefa migrada com o Admin 01 | P3 |
| 100 | Verificação final em produção | BLOQUEADO (Joaquim) | BLOQUEADO | TAREFAS_QUADRO_STATUS.md:822 | Conferência presencial do dono | P3 |
| v1-9 | Ver todos os lembretes de um contato | NÃO IMPLEMENTADO | PARCIAL | ausente: grep `useContactTasks\|ContactTasks` em src/ sem resultado; a policy `tasks_select_contact_visible` (20261016030109:36-40) já permite ler | Seção "Tarefas/lembretes" no painel do contato, lendo `conversation_tasks` por contact_id | P3 |
| Res-1 | Delegar tarefa (`assigned_to`) | NÃO IMPLEMENTADO | NÃO INICIADO | trigger força `NEW.assigned_to := NEW.created_by` (supabase/migrations/20260928140000_tasks_unify_reminders_kanban.sql:113) | Decisão de produto + campo "Responsável" no modal/painel + trigger que aceite outro dono | P2 |
| Res-2 | Recorrência, subtarefas, anexos, comentários, push do navegador | NÃO IMPLEMENTADO | NÃO INICIADO | ausente: grep `recurr\|subtask\|subtarefa` em src/hooks/tasks e src/components/tasks | Backlog v2 inteiro | P3 |
| Res-4 | Resíduos técnicos | PARCIAL | PARCIAL | os índices saíram (20261010180000/…180001_conversation_tasks_owner_status_*_idx.sql); o import `Filter` continua morto (src/components/tasks/TasksModule.tsx:3, sem nenhum uso); o alias `useMyWorkItemsBadge` só tem consumidor em testes e no re-export (src/hooks/tasks/useMyTasks.ts:2) | Apagar o import e o alias | P3 |
| Y16-02..14 | Combobox sem nome, card `role=button` com focáveis dentro, contraste, alvos < 44px, gráficos sem texto | NÃO VERIFICÁVEL | NÃO INICIADO | o módulo foi redesenhado depois (NewTaskDialog, WorkItemSheet não modal); os achados não foram reconferidos um a um | Rodar `e2e/a11y-tarefas-dashboard.spec.ts` (axe) logado e fechar o que sobrar | P2 |

### Fusão Quadro→Tarefas (50)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| E15 | Margem lateral (gutter) de Lista e Agenda | PARCIAL (divergente) | DIVERGENTE | `tasks` em `layout:'full'` (src/services/navigation.service.ts:63); `ViewContainer` devolve os filhos sem wrapper (src/components/layout/ViewContainer.tsx:33); raiz sem padding (TasksModule.tsx:321; TasksAgendaMode.tsx:79) | Padding nas raízes do módulo, mais conferência visual no navegador | P2 |
| E45 | Evidências em `docs/evidencias/plano-quadro-tarefas/` | NÃO IMPLEMENTADO | NÃO INICIADO | `docs/evidencias/` só tem `plano-volume-50` | Guardar saídas e capturas | P3 |
| E46 | §7 "Estado de execução" do plano | NÃO IMPLEMENTADO | NÃO INICIADO | PLANO_FUSAO_QUADRO_TAREFAS_50_ETAPAS_2026-10-07.md:256-258 ("_Preenchido na etapa E46._") | Preencher | P3 |
| E30, E32–E44, E50 | Portões manuais (preview, 390 px, atalhos, CRM360, axe, E2E, pós-deploy) | NÃO VERIFICÁVEL | não verificável | e2e/tarefas-quadro.spec.ts, e2e/tarefas-linha-de-base.spec.ts existem | Registro de execução logada | P3 |

### Tarefas — Nível Design 200 etapas (novo, 11/10) — por bloco
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| Bloco A (001–012) | Fundamentos: ADR das decisões D1–D21, `docs/tarefas/DESIGN_REFERENCIA.md`, linha de base, orçamentos | 1 concluída, 2 não impl., 9 não verif. | novo | linha de base existe (e2e/tarefas-linha-de-base.spec.ts); `docs/tarefas/` não existe; nenhum ADR de Tarefas em docs/adr/ | ADR (etapa 002) e doc de referência (012) | P3 |
| Bloco D (049–078) | **Lista em tabela** (colunas Tarefa/Contato/Prioridade/Prazo/Lembrete/Estado, linha selecionada, grupos recolhidos) | PARCIAL | novo | a Lista ainda empilha `WorkItemCard` (src/components/tasks/list/TasksListMode.tsx:5, sem `<table>`/`role=grid`); as células da tabela existem em `list/taskRowCells.tsx`, mas **nenhum arquivo de src/ as importa** (código órfão) | Montar a tabela (≥1024 px) com `taskRowCells` e cabeçalho de colunas | P2 |
| Bloco E (101–102) | Quadro "Agrupar por prazo" (alternância só de leitura, D1) | NÃO IMPLEMENTADO | novo | ausente: grep "Agrupar por prazo" em src/components/tasks | Alternância opcional | P3 |
| Bloco F (107–130) | Agenda: "Próximos 7 dias" + intervalo + nota, painel **Resumo do dia**, painel da tarefa selecionada | PARCIAL | novo | ausente: grep "Resumo do dia" e "O lembrete avisa você" em src/components/tasks; a Agenda tem 183 linhas, com faixa de atrasadas, dias e grupos (TasksAgendaMode.tsx:26-31, 79-82) | Painéis laterais e cabeçalho do período | P2 |
| Bloco I (175–180) | Vocabulário "Lembrete" em vez de "Alarme" | PARCIAL | novo | o título visível "Alarmes" continua na Agenda (TasksAgendaMode.tsx:28) | Trocar para "Lembretes" | P3 |
| Bloco J (181–188) | A11y, teclado e **virtualização** | PARCIAL | novo | ausente: grep `useVirtualizer` em src/components/tasks | Virtualizar listas longas e medir com axe | P3 |
| Bloco K (189–194) | E2E e regressão visual | PARCIAL | novo | os specs existem (e2e/tarefas-quadro.spec.ts, a11y-tarefas-dashboard.spec.ts); não há snapshot visual das telas novas | Spec visual (claro/escuro, 360/768/1280) | P3 |
| Bloco L (195–200) | Portões e entrega por bloco completo (D15) | NÃO VERIFICÁVEL | novo | — | Registro do aceite do dono | P3 |

### Catálogo — Finalização (CT) e extras
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| CT-10 | 1º envio real de produto (2 fotos + legenda) | BLOQUEADO (Joaquim + conexão ativa) | BLOQUEADO | docs/catalogo/ENVIO_E2E.md:54 ("AINDA NÃO COLETADA"), :83 | Envio real com ids registrados | P0 |
| CT-11 | Falha induzida → `partial` | BLOQUEADO | BLOQUEADO | depende de CT-10 | Envio real | P1 |
| CT-12 | Fechamento do bloco A | BLOQUEADO | BLOQUEADO | depende de CT-03/CT-10 | — | P2 |
| CT-18 | Envio real pelo chat | BLOQUEADO | BLOQUEADO | depende de CT-10 | Envio real | P1 |
| CT-03 | REVOKE de `zapp_catalog_stats()` no PromoGifts | BLOQUEADO (dono do PromoGifts) | BLOQUEADO | decisão: não fazer DDL externa | Aplicar no banco externo | P2 |
| CT-22 | "Mais pedidos" volta quando houver dado | PARCIAL | PARCIAL | opção removida (src/components/catalog/__tests__/ExternalProductManagement.test.tsx:498-511) | Flag `has_order_data` no PromoGifts | P3 |
| CT-49 | Rail "Envios hoje / 7 dias" | NÃO IMPLEMENTADO | NÃO INICIADO | a view existe ao vivo (docs/contexto/supabase/views.md); grep `send_stats` em src (fora do types.ts) = 0 | Componente que leia `catalog_send_stats` | P2 |
| CT-50/56/88 | Fechamentos E/F/I | BLOQUEADO | BLOQUEADO | dependem de CT-10 | Envio real + e2e verde | P2 |
| CT-52 | "Enviar produto" no perfil do contato | BLOQUEADO (prova) | DIVERGENTE | botão implementado (ContactDetailPanel.tsx:304-329, conforme 11/10) | Prova com envio real | P3 |
| CT-60 | Contagem por fornecedor | PARCIAL | PARCIAL | dado indisponível no PromoGifts | Contagem na fonte | P3 |
| CT-69 | Contraste dos badges Novo/Top/Promo | PARCIAL | PARCIAL | docs/catalogo/CONTRASTE.md (13/24 pares < 4,5:1) | Decisão de cor (DEC-2) | P2 |
| CT-73 | Payload de `list_products` < 30 KB | PARCIAL | PARCIAL | sem medição nova desde 81,5 KB | Enxugar campos na edge | P2 |
| CT-74 | Lighthouse ≥ 90 / CLS < 0,05 | PARCIAL | PARCIAL | sem medição nova desde perf 44 / CLS 0,245 | Atribuir o layout shift e medir | P2 |
| CT-82 | `e2e/catalog.spec.ts` verde nos 3 browsers | BLOQUEADO | BLOQUEADO | depende de envio real | Conexão ativa | P2 |
| CT-91 | RLS com 2 usuários reais | BLOQUEADO (Joaquim) | BLOQUEADO | — | Duas sessões reais | P2 |
| CT-93 | Breadcrumbs `catalog.*` + alerta no Sentry | NÃO IMPLEMENTADO | NÃO INICIADO | `@sentry` ausente do package.json (grep = 0); só existe o formulário src/components/integrations/SentryIntegrationView.tsx | SDK + alerta | P2 |
| CT-94 | Print da UI reagindo ao 429 | BLOQUEADO | BLOQUEADO | — | Print autenticado | P3 |
| CT-97 | Manifesto de edges = deploy | BLOQUEADO (token) | BLOQUEADO | — | `SUPABASE_ACCESS_TOKEN` | P3 |
| CT-99 | Checkboxes do plano de 11/09 + validador | NÃO VERIFICÁVEL | PARCIAL | o validador mudou depois (#2918, #2934, #2963) | Rodar `validate-plan.mjs` e conferir | P3 |
| CT-100 | Release `catalog-v1.0.0` | BLOQUEADO (Joaquim) | BLOQUEADO | — | Tag e seção no CLAUDE.md | P3 |
| DEC-1 | Piso de cobertura do catálogo | BLOQUEADO (decisão) | BLOQUEADO | fora do coverage.include (vitest.config.ts) | Decisão | P3 |
| Y22-8 | Ajuda do catálogo com prints reais | PARCIAL | PARCIAL | src/components/catalog/CatalogHelpSheet.tsx:24-27 ("prints reais NÃO existem") | Capturas reais | P3 |
| §12 | Recomendação de produtos na aba IA lê a tabela local `products` | NÃO IMPLEMENTADO | NÃO INICIADO | src/hooks/chat/useRecommendedProducts.ts:75 | Ler do PromoGifts (edge `promogifts-catalog`) | P3 |
| §10 | Sheet de detalhes fecha sozinho | NÃO VERIFICÁVEL | não verificável | — | Reproduzir no navegador | P2 |

### Mapa / Search Box
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| E65 | 4º print (teclado virtual) | BLOQUEADO (aparelho/Joaquim) | BLOQUEADO 3/4 | docs/mapa/prints/ (6 arquivos) | Print em aparelho real | P3 |
| E90 | Restringir o token Mapbox aos domínios | BLOQUEADO (Joaquim, painel Mapbox) | BLOQUEADO | nada no repo | Configurar no painel + prova 403 | P2 |
| E91 | Alerta de custo por e-mail | BLOQUEADO (segredos) | PARCIAL | a edge existe (supabase/functions/searchbox-budget-alert); `searchbox_alert_cron_secret` **não está** no Vault ao vivo (docs/contexto/supabase/vault.md) | Segredo no Vault + `CRON_SECRET` | P3 |
| Fase 7 | Piso de cobertura por arquivo (`perFile`) | BLOQUEADO (decisão) | BLOQUEADO | vitest.config.ts:50 | Decisão | P3 |
| E98-b | Contraste no inbox (7 SERIOUS) | NÃO VERIFICÁVEL | não verificável | e2e/a11y-contraste.spec.ts mede só Contatos | Medir o inbox | P2 |

### Remoção de Etiquetas (100, 27/09)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| E31, E49, E66, E91, E92, E94 | Aceites humanos (CRM360, label real, menu/redirect, filtro e massa no inbox) | BLOQUEADO (Joaquim) | BLOQUEADO | — | Smoke do dono (parte foi esvaziada pela ordem de 12/10) | P3 |
| E95 + 31 | Evidência histórica pré-DROP | NÃO VERIFICÁVEL | não verificável | tabelas removidas (20260927410000) | — | P3 |

### Remoção da função de Tags (ordem do Joaquim, 12/10) — novo
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| TG-A | Inbox sem tags (filtros, IA, lista, cabeçalho, popup) | PARCIAL | novo | hook `useInboxFilterTags` removido; ainda leem `contact.tags`: src/components/inbox/tabs/AiTab.tsx:54, VirtualizedRealtimeList.tsx, ContactHeaderSection.tsx:72,91 (VIP), src/pages/ChatPopup.tsx; `fetchInboxFilterTags` órfão em src/services/inbox.service.ts:23 | Tirar `tags` dessas telas; VIP vira campo próprio (D-T2) | P1 |
| TG-B | Contatos sem tags (tabela, card, filtros, mescla, massa) | NÃO IMPLEMENTADO | novo | src/components/contacts/ContactsTable.tsx:286, ContactCard.tsx:236-242, ContactMergeDialog.tsx; `ContactBulkTagDialog` montado (src/components/contacts/ContactsView.tsx:15,233) | Remover das ~10 telas de contatos | P1 |
| TG-D | Talk X sem segmentação por tag | NÃO IMPLEMENTADO (regressão) | novo | em 26/11 a #3407 **reintroduziu** o painel `talkx_segment_tags` (src/components/talkx/segments/SegmentTagsBlock.tsx; src/hooks/integrations/useTalkXSegmentTags.ts; TalkXSegments.tsx) | Decidir com o dono; se a ordem vale, remover | P1 |
| TG-E | Hooks/serviços/tipos sem uso | PARCIAL | novo | `filterCustomTags` ainda é usado (src/hooks/crm/useContactsSearch.ts); a guarda lista o que falta (src/lib/__tests__/semTagDeContato.test.ts:9-16) | Cair junto com TG-B | P2 |
| TG-F | Edges: `ai-auto-tag`, `ai-classify-tickets`, contexto de IA | NÃO IMPLEMENTADO | novo | supabase/functions/ai-auto-tag/ existe e é citado em assistant-gateway, ai-suggest-reply, automation-suggest-reply; `ai-classify-tickets` chamado em src/components/ai/AutoTicketClassifier.tsx:146 | Remover a edge e as linhas "Tags:" | P2 |
| TG-G | Migration: arquivar e dropar `contacts.tags`, `ai_conversation_tags`, funções | NÃO IMPLEMENTADO | novo | a coluna continua ao vivo (docs/contexto/supabase/tables/public/contacts.md:15); `add_wa_tag_if_not_exists` e `replace_ai_conversation_tags` ainda são chamadas por edges | Migration com arquivo + Rollback, aplicada pelo dono (D-T1) | P2 |
| TG-H | Teste-trava contra a volta das tags | PARCIAL | novo | a guarda cobre só os helpers de `src/lib/tags.ts` (semTagDeContato.test.ts) | Trava sobre telas, edges e banco | P3 |
| TG-I | Documentação | NÃO VERIFICÁVEL | novo | — | Atualizar capacidades/inventários após TG-G | P3 |

### Multi-conexão Evolution GO (50)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| E12 | Exclusão da instância limpa o Vault | PARCIAL | PARCIAL | o bloco `delete-instance` (supabase/functions/evolution-api/index.ts:1259+) não apaga o segredo (grep vault/secret no trecho = 0) | Apagar o secret do Vault ao excluir | P2 |
| E13 | Badge "conexão sem credencial" | NÃO IMPLEMENTADO | NÃO INICIADO | ausente: grep `no_credentials\|hasToken` em src/components/connections | Badge no card | P2 |
| E14 | Rotação do token da instância | NÃO IMPLEMENTADO | NÃO INICIADO | só existem `bootstrap`/`sync-instance-token` (evolution-api/index.ts:429-474); `rotate` ausente | Ação de rotação | P2 |
| E20 | Tirar `'PRINCIPAL'` fixo | PARCIAL | PARCIAL | o fallback pela padrão continua (supabase/functions/_shared/evolution-api-proxy.ts:149-159) | Limpar após aceite | P2 |
| E21 | Aposentar `EVOLUTION_INSTANCE_TOKEN` | NÃO IMPLEMENTADO (desbloqueado) | BLOQUEADO | ainda é fallback em evolution-api-proxy.ts:152-159 e no ramo v2 (evolution-api/index.ts:781) | Remover o fallback e o secret | P2 |
| E27/E28 | UI de criação + monitoring por instância | PARCIAL | PARCIAL | a criação continua travada (`multiConnectionEnabled` false, src/components/connections/ConnectionsView.tsx:46-49); flag ausente do banco | Badge (E13) + prova com 2 instâncias | P2 |
| E32 | Webhook de instância desconhecida → 202 | NÃO IMPLEMENTADO | NÃO INICIADO | ausente: grep `unknown_instance\|202` em supabase/functions/evolution-webhook/index.ts | Retorno antecipado | P3 |
| E33 | Rate limit do webhook por instância | NÃO IMPLEMENTADO | NÃO INICIADO | `enforceRateLimit(\`evowh:${ip}\`, 200, 60_000)` (evolution-webhook/index.ts:114) | Chave por instância | P2 |
| E38/E39 | Filas por conexão / mesmo contato em 2 números | BLOQUEADO (decisão do Joaquim) | BLOQUEADO | o "Vincular Filas" grava `whatsapp_connection_queues` (ConnectionQueuesDialog.tsx:24), mas nenhuma edge lê a tabela (grep em supabase/functions = 0): só o escopo de envio a usa (20260930200000_enforce_enqueue_connection_scope.sql) | Política + roteamento de entrada | P3 |
| E41 | Nova conversa sempre com conexão (padrão) | PARCIAL | PARCIAL | carrega só as `connected`, sem `is_default` (src/hooks/chat/useNewConversation.ts:43); grava `selectedConnection \|\| null` (:110, :118) | Pré-selecionar a padrão; proibir null | P2 |
| E43 | Remover ações que a GO não tem | PARCIAL | PARCIAL | a maior parte saiu (ver Fechados); continuam no roteador as rotas v2 sem par na GO (supabase/functions/_shared/evolution-go-routes.ts:362-363) | Podar ou responder `notSupported` | P3 |
| E46 | Matriz de rotas GO (substitui o doc de 04/2026) | NÃO IMPLEMENTADO | NÃO INICIADO | ausente: `evolution-go-route-matrix` em scripts/ e docs/; docs/EVOLUTION_API_GAPS_ANALYSIS.md (157 linhas, v2) continua lá | Script + doc | P3 |
| E48 | Observabilidade por instância | PARCIAL | PARCIAL | painel de pausas (src/components/connections/InstancePausesPanel.tsx), trilha de auditoria (#3398), freio por instância (#3144) | Painel de volume/erros por instância | P3 |
| E04 | Número reserva (swap) | BLOQUEADO (Joaquim) | BLOQUEADO | — | Decisão de negócio | P2 |
| E49/E50 | Aceite com 2 instâncias reais + documentação final | BLOQUEADO (Joaquim; código E16/E18/E23 pronto) | BLOQUEADO | a flag `multi_connection_enabled` não está no snapshot do banco | Ligar a flag em teste + roteiro de 8 passos com 2 números | P1 |
| E03, E05, E06, E29, E34, E36, E44 | Diagnóstico, índices, grants, falha visível < 90 s | NÃO VERIFICÁVEL | não verificável | — | Evidência viva | P3 |

### Recursos da v2 sem equivalente na GO
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| GO-05 | Votos/resultado de enquete | NÃO IMPLEMENTADO | NÃO INICIADO | ausente: grep `pollUpdate` em supabase/functions | Processar `pollUpdateMessage` ou usar /polls/{id}/results | P2 |
| GO-06 | Ver status/stories | NÃO IMPLEMENTADO (por config) | NÃO INICIADO | GO_GAPS D5 (`EVENT_IGNORE_STATUS=true`) | — | P3 |
| GO-07 | Iniciar chamada pelo WhatsApp | NÃO IMPLEMENTADO | NÃO INICIADO | sem rota na GO | — | P3 |
| GO-08 | Templates oficiais da Meta | NÃO IMPLEMENTADO | NÃO INICIADO | sem rota na GO | — | P3 |
| GO-09 | Grupos: info de convite / temporárias | NÃO IMPLEMENTADO | NÃO INICIADO | sem rota na GO | — | P3 |
| GO-12 | Exclusivos da GO (pareamento por código, etiquetas, bloqueados…) | PARCIAL | NÃO INICIADO | a ação `pairing-code` existe na edge (evolution-api/index.ts:326, 718; #3290), mas nenhuma tela a usa (grep `pairing` em .tsx = 0) | Botão "Conectar por código" no diálogo de QR | P3 |

### Filas, SLA e Distribuição
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| DIST-1..5 | Cascata histórico → habilidade → menor carga → round-robin → transbordo | PARCIAL (UI feita; conferido 09/12) | NÃO INICIADO | **novo no banco:** `queue_pick_agent` com `round_robin`/`least_busy`/`skill`, `sticky_enabled` (último atendente), `max_per_agent`, `overflow_queue_id`, `paused` (supabase/migrations/20261011193310_queues_distribution_overflow.sql:31-36, 87-175; ao vivo em docs/contexto/supabase/tables/public/queues.md:17-24). Tela de configuração agora existe (conferido 09/12): `EditQueueDialog.tsx` edita método (`QUEUE_DISTRIBUTIONS`, `:234`), sticky (`:244-249`), limite por atendente (`:259`), fila de transbordo (`:284`) e pausa (`:300-306`), e envia só os campos alterados (`:154-170`) via `updateQueue` em `QueuesView.tsx:167` (#3522). Segue pendente no banco: `queue_pick_agent` não checa quem está online (só `is_active`, `:140-150`) e a carga conta todos os contatos atribuídos (`:150`) | Filtro de online e carga só de conversas abertas em `queue_pick_agent` | P1 |
| DIST-6/7 | Painel da distribuição e alertas de fallback | NÃO IMPLEMENTADO | NÃO INICIADO | nada | Painel | P2 |
| DIST-cfg | Preferência "método de distribuição" do usuário | NÃO IMPLEMENTADO (divergente) | DIVERGENTE | `auto_assignment_method: 'roundrobin'` sem UI e sem leitor no banco (src/hooks/system/useUserSettings.ts:32,64,141); COMPLETE_SYSTEM_FEATURES.md:434-435 ainda diz ✅ | Remover (a regra agora é por fila) ou ligar | P2 |
| PAR-077 | Roteador sticky + round-robin + skills | PARCIAL (UI feita; conferido 09/12) | PARCIAL | igual a DIST-1..5: a UI do `EditQueueDialog.tsx` já configura método, sticky, limite, transbordo e pausa; falta o filtro de online | Filtro de online | P2 |
| PAR-078 | Rebalanceamento automático de filas | CONCLUÍDO (29/11, após este audit) | FEITO | `supabase/migrations/20261129130000_par078_rebalanceamento_automatico.sql` cria `public.run_queue_rebalance()` e `cron.schedule('run_queue_rebalance', '*/5 * * * *', ...)`; confirmado ao vivo em produção (30/11): migration no ledger, job `run_queue_rebalance` ativo em `cron.job` | — | — |
| SLA-ESC | Escalonamento automático de SLA (150/200/300%) | CONCLUÍDO (29/11, após este audit) | FEITO | `supabase/migrations/20261129120000_slaesc_escalonamento_automatico.sql` cria `public.check_sla_violations()`, `public.sla_violation_upsert()` e `cron.schedule('sla-escalation-5min', '*/5 * * * *', ...)`; confirmado ao vivo em produção (30/11): migration no ledger, job `sla-escalation-5min` ativo em `cron.job` | — | — |
| SLA-MON | Monitor de SLA no servidor | IMPLEMENTADO (03/12) | IMPLEMENTADO | `supabase/migrations/20261203190500_sla_mon_alerta_estouro.sql`: `public.sla_alert_severity` (régua 80%/100%) + `public.check_sla_alert_events` (SECURITY DEFINER, usa `resolve_applicable_*_minutes` e grava via `record_sla_alert`, idempotente; conversas de até 24h, `:85,105`) + cron `sla-monitor-alerts-2min`. `20261204121000_sla_mon_cron_servidor.sql` soma `sla_mon_run`/`sla_mon_resolve_answered` (janela 72h, cron `sla-mon-servidor` a cada 5 min). O cron `sla-monitor-alerts-2min` falhava 214/214 por falta de papel de serviço; `20261208141500_crons_service_role_claim.sql` adiciona `check_sla_alert_events_tick()` (declara `service_role`) para o job chamar; ao vivo (`cron.job`, 09/12) `sla-monitor-alerts-2min` executa `check_sla_alert_events_tick()` e `sla-mon-servidor` executa `sla_mon_run(72)`, ambos ativos. Taxa de sucesso depois do reparo NÃO VERIFICADA. Aviso ao operador (toast/som) e alerta do War Room seguem no cliente porque dependem da sessão | — | P1 |
| SLA-RES | SLA de resolução | PARCIAL | PARCIAL | ninguém grava `resolution_breached` (grep de escrita em migrations/edges = 0); a nova linha do tempo do contato o **lê** (src/lib/slaTimeline.ts:306; src/services/contact.service.ts:256) | Trigger que marque a quebra ao resolver | P2 |
| FILA-AL | Alertas de fila: espera e mensagens pendentes | PARCIAL | PARCIAL | as 4 métricas vêm da RPC (src/components/queues/QueuesView.tsx:31-44; 20261015232316_rpc_queue_goal_metrics.sql); a espera média depende de `queue_positions`, que **ninguém grava** (sem trigger/função no snapshot: triggers.md e functions.md sem `queue_positions`) | Gravar `queue_positions.entered_at` na entrada da fila | P2 |
| FILA-PER | Alerta de fila persistido | NÃO IMPLEMENTADO | PARCIAL | dispensa em estado local (QueuesView.tsx:59) | Persistir/histórico | P3 |
| "Vincular Filas" | Conexão → fila na entrada | PARCIAL | (fora de plano) | ver E38/E39 | Roteamento de entrada | P2 |
| Y17-03 | Rolagem horizontal em `/queues/comparison` (celular) | NÃO VERIFICÁVEL | NÃO INICIADO | não reconferido | Medir em 390 px | P1 |
| Y17-04 | Contraste de selos (60 nós) | NÃO VERIFICÁVEL | NÃO INICIADO | não reconferido | axe | P1 |
| Y17-05 | "Metas e Alertas" com rótulos sem `htmlFor` | NÃO IMPLEMENTADO | NÃO INICIADO | `<Label>` sem `htmlFor`/`id` (src/components/queues/QueueGoalsDialog.tsx:100, 134; grep `htmlFor` = 0) | Associar rótulo e campo | P2 |
| Y17-06..14 | h1/landmarks, skip link, alvos < 44 px, `<li>` aninhado, "Close" em inglês | NÃO VERIFICÁVEL | NÃO INICIADO | não reconferido | axe logado | P2/P3 |

### Migração / handoffs / ADR
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| MIG-71/99 | CSP aplicada | PARCIAL | PARCIAL | só `Content-Security-Policy-Report-Only` (vercel.json:50) | Passar para enforce | P2 |
| MIG-97 | Rotação das credenciais expostas | BLOQUEADO (Joaquim) | BLOQUEADO | não verificável no repo | Rotação | P1 |
| MIG-16/88 | SSH/firewall da VPS da GO | NÃO VERIFICÁVEL | não verificável | — | Conferir na VPS (MCP HOSTINGER) | P2 |
| HAND-GO | "Gaps GO com 501 explícito" | PARCIAL | DIVERGENTE | hoje é `notSupported` com HTTP 200 (evolution-api/index.ts:24-28) em settings/mark-unread; as demais rotas v2 seguem como passthrough → 404 | Atualizar docs/migration/HANDOFF.md:254-262 | P3 |

## Fechados desde 11/10

| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| Res-3 | INSERT de tarefa só com contato visível | policy ao vivo `tasks_insert_own` com `is_contact_visible_to_user` (docs/contexto/supabase/policies.md:138); supabase/migrations/20261009060425_sec_rls_conversation_tasks_insert_visibility.sql:14-20 | lote 880 (025d0258) |
| Y16-01 | Botões Lista/Quadro/Agenda com nome | src/components/tasks/shared/ModeSwitcher.tsx:34 (`aria-label`) | — |
| Fusão E12 / E31 | Sobras "pipeline" no EmptyState e na paleta | grep `pipeline` em src/components/ui/EmptyState.tsx e CommandPalette.tsx = 0; restam só usos legítimos (redirect legado em src/hooks/system/useNavigationHistory.ts:112; modo do CRM em useContactsSearch.ts:20) | — |
| Design 200 — Bloco B | KPIs com subtítulo, anel do limite, clique que filtra, tempo médio "da criação à conclusão" | src/components/tasks/shared/TasksKpiStrip.tsx:29-53 ("Requer atenção", "Limite atingido", "Da criação à conclusão") | — |
| Design 200 — Bloco C | Subtítulo "Seu espaço de execução", botão "+ Nova tarefa", linha de captura | src/components/tasks/TasksModule.tsx:31-49, 358-362, 485 | — |
| Design 200 — Bloco E (exceto 101–102) | Barra de progresso segmentada e rodapé do limite no Quadro | src/components/tasks/board/BoardColumn.tsx:147-154, 296-303 | — |
| Design 200 — Bloco G | Painel "Detalhes da tarefa" não modal, "Alterações não salvas", Concluir, Abrir conversa | src/components/tasks/shared/WorkItemSheet.tsx:597-633, 710; shared/sheet/PainelRodape.tsx; testes WorkItemSheet.naoModal/rodape | #2223 (C007) |
| Design 200 — Bloco H | Modal "Nova tarefa" com prévia (lazy) | src/components/tasks/shared/NewTaskDialog.tsx; shared/new-task/TaskPreview.tsx; montado em TasksModule.tsx:36-49 | #2223 (C007) |
| CT-64 | Contagem de "Novidades" pela regra canônica do banco | supabase/functions/promogifts-catalog/index.ts:188-206 | #3379 |
| Y22-6 | Download de fotos do catálogo respeita `can_download` | src/components/catalog/SendProductDialog.tsx:183-184, 363, 371; o CSV de `catalogExport` não é oferecido em nenhuma tela | — |
| Mapa E94 | Envio real de localização | `location_sent` = 1 em out/2026 (docs/mapa/USO_SEARCHBOX.md:202); o print segue faltando | — |
| Mapa E53 | Card "Sessões Search Box" | CANCELADO deliberadamente (#1507) | — |
| Etiquetas E15/E17/E18/E27 | Teste nominal do helper, URLs antigas, cor derivada | CANCELADO/SUBSTITUÍDO pela ordem de 12/10 (docs/plans/PLANO_REMOCAO_TAGS_2026-10-12.md:3); guarda em src/lib/__tests__/semTagDeContato.test.ts | — |
| Etiquetas E38/E39 | RPC de label do WhatsApp por conexão aplicada | ledger ao vivo docs/contexto/supabase/migrations.md:877 (20261009150000) | — |
| TG-C | Configuração de etiquetas automáticas de IA removida | `AIAutoTagsConfig` ausente de src/ + guardas (docs/audits/adjudicacao-261117/reauditoria-dos-descartes.md:49) | — |
| E16 | Proxy usa o token da instância | supabase/functions/evolution-api/index.ts:293-300 (`resolveInstanceToken`); _shared/evolution-api-proxy.ts:149-150 | #3045 |
| E23 | QR/connect/status/logout com o token da instância (GO) | evolution-api/index.ts:845-912 (Vault + `instance_token_invalid`) | #3045 |
| E18 | `message-delivery` envia pela conexão do claim | supabase/functions/message-delivery/index.ts:16, 437-441 | — |
| E35 | "Definir como padrão": RPC atômica versionada | supabase/migrations/20261006234158_whatsapp_default_connection_rpc_atomica.sql; tipada (src/integrations/supabase/types.ts:15137); ao vivo (docs/contexto/supabase/functions.md) | #2330 |
| E37 | Salvar o WhatsApp do departamento | agora usa a RPC `set_department_whatsapp_config` (src/hooks/team-chat/useDepartmentManagement.ts:253); a tabela inexistente saiu | — |
| E02 | Aviso de WhatsApp caído no compositor | src/components/inbox/chat/ChatInputArea.tsx:144, 264-265, 299 (regra dos três níveis) | #2677 |
| GO-01 | Integrações (6 abas) incompatíveis | `IntegrationsPanel` apagado; o menu do card não oferece mais (src/components/connections/ConnectionCard.tsx:209-224) | — |
| GO-02 | Configurações da instância | `notSupported` na GO (evolution-api/index.ts:1356-1357) e campos marcados "Indisponível" (src/components/connections/InstanceSettingsDialog.tsx:29-31) | — |
| GO-03 | "Marcar como não lida" | a barra marca no Zapp e registra o "não suportado" (src/components/inbox/chat/MessageHoverToolbar.tsx:115-131); a edge responde `notSupported` (evolution-api/index.ts:1527-1528) | — |
| GO-04 | "Sincronizar histórico" com falso sucesso | aviso honesto e a ação some depois disso (src/components/connections/ConnectionsView.tsx:101-123) | — |
| GO-10 / GO-11 | Ações mortas no hook (pin/mute/star/clear/disappearing; filas/EvoAI/n8n/proxy) | grep dessas ações em src/hooks/evolution = 0; `useEvolutionIntegrations` apagado | — |
| PAR-028 | Pausa de processamento por instância | supabase/migrations/20261011183812_instance_pauses.sql; InstancePausesPanel montado em ConnectionsView | #2822, #3144, #3386 |
| Y17-01 / Y17-02 | Botões de ícone e barras com nome (amostra) | QueueCard.tsx:85; WarRoomAlertRow.tsx:35; WarRoomDashboard.tsx:107-109; WarRoomAgentCard.tsx:45; WarRoomQueueRow.tsx:41 | #3197 |
| Posição na fila morta | `QueuePositionNotifier` consultando tabela sem escritor | componente removido (src/components/inbox/QueuePositionNotifier.tsx não existe) | — |

## Fachadas e promessas visíveis que não funcionam

- **Tags de contato continuam na tela, contra a ordem de 12/10.** A tabela e os cards de Contatos mostram tags (src/components/contacts/ContactsTable.tsx:286; ContactCard.tsx:236-242). A edição de tags em massa continua montada (ContactsView.tsx:233). Em 26/11 o Talk X ganhou um painel de "tags mais usadas" (src/components/talkx/segments/SegmentTagsBlock.tsx).
- **Linha do tempo de SLA do contato:** o atendente vê o status de "resolução" (src/lib/slaTimeline.ts:306), mas nenhum código grava `resolution_breached`. O selo nunca fica vermelho.
- **Meta "Tempo máximo de espera" da fila** (src/components/queues/QueueGoalsDialog.tsx:134): a métrica vem de `queue_positions`, que nenhuma trigger ou edge grava (20261015232316_rpc_queue_goal_metrics.sql:14-16). O alerta de espera nunca dispara.
- **"Vincular Filas" na conexão** (src/components/connections/ConnectionCard.tsx:216): grava o vínculo, mas a conversa que chega não é roteada para a fila vinculada. Nenhuma edge lê `whatsapp_connection_queues`; só o escopo de envio usa a tabela.
- **Distribuição "round-robin":** o motor existe no banco (`queue_pick_agent`), mas não há tela para escolher o método. A preferência do usuário `auto_assignment_method='roundrobin'` não tem efeito (src/hooks/system/useUserSettings.ts:64), e docs/COMPLETE_SYSTEM_FEATURES.md:434-435 diz ✅.
- **Alerta de SLA só com o painel aberto:** o detector roda no navegador de admin/supervisor (src/hooks/business/useWarRoomAlerts.ts:233). Sem ninguém logado, ninguém é avisado.
- **Alerta de fila dispensado volta ao recarregar** (src/components/queues/QueuesView.tsx:59).
- **Formulário de DSN do Sentry** (src/components/integrations/SentryIntegrationView.tsx) sem SDK no app: configurar não liga nada.
- **Latente (sem tela hoje):** `MessageContextActions` (sem nenhum import) mostraria "Marcada como não lida" mesmo com `notSupported`, porque a edge responde 200 (src/components/inbox/MessageContextActions.tsx:104-109; evolution-api/index.ts:24-28). `list/taskRowCells.tsx` é a tabela da Lista pronta e sem uso.
