# Dashboard, Relatórios e KPIs — revalidação 28/11/2026
Fontes lidas: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` §3.4–3.8 (Plano Dashboard 100 = 100 itens, sendo 81 pendentes em 11/10; Navy 100 = 100; Abas = 8; Prompt Mestre WIDE = 11; Resíduos/débitos = 12; A11Y Y16 = 14) · `docs/evidencias/plano-volume-50/e49-dash083-relatorios-agendados.md` (1) · `docs/pendencias/*dash*.md` (85 arquivos, mesmos IDs) · snapshot do banco ao vivo `docs/contexto/supabase/` (coleta de 25/11/2026 10:53Z) · lista de commits desde 11/10. Código: `src/components/dashboard/**`, `src/hooks/{dashboard,analytics,business,sla,gamification}/**`, `supabase/functions/send-scheduled-report/index.ts`, migrations desde 20261011.
Observação: o plano WIDE, o Navy e os STATUS do redesign não foram relidos linha a linha; os itens deles que não têm sinal de mudança no código mantêm o estado de 11/10.

## Placar
| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| Plano Dashboard 100 etapas (DASH-001…100) | 100 | 25 (19 + 6 novos) | 38 | 24 | 5 | 8 | 0 |
| Redesign Navy 100 etapas | 100 | 97 | 2 | 0 | 0 | 1 | 0 |
| Redesign Dashboard Abas (7 fases + CP8) | 8 | 6 | 2 | 0 | 0 | 0 | 0 |
| Prompt Mestre WIDE 24" (10 telas + QA) | 11 | 0 | 0 | 11 | 0 | 0 | 0 |
| Resíduos/débitos (README, STATUS, RES-*, E46/E47/E53, DASH-CONTROLS-001) | 12 | 4 | 3 | 2 | 2 | 1 | 0 |
| Auditoria A11Y Dashboard (Y16) | 14 | 3 | 0 | 2 | 0 | 9 | 0 |
| **Total** | **245** | **135** | **45** | **39** | **7** | **19** | **0** |

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|

### Plano Dashboard 100 — Relatórios agendados (o que você pediu para conferir primeiro)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| DASH-083 | Relatório agendado por e-mail executa? | NÃO VERIFICÁVEL (o código da cadeia está pronto; o envio em produção não está provado) | NÃO IMPLEMENTADO | Cron `send-scheduled-report-trigger` a cada 2 min → `trigger_due_scheduled_report_configs()` → `net.http_post` com `x-cron-secret` (`supabase/migrations/20261120080000_scheduled_report_cron.sql:42-81`). A migration está no ledger (`docs/contexto/supabase/migrations.md:1155`) e a função existe ao vivo (`docs/contexto/supabase/functions/public/trigger_due_scheduled_report_configs__*.sql`). A edge lê `scheduled_report_configs` por `configId` (`supabase/functions/send-scheduled-report/index.ts:204-215`) e mapeia os tipos (`:77-87`); `verify_jwt=false` (`supabase/config.toml:75-76`). **Risco de 401 em todo tick**: a edge prefere o env `CRON_SECRET` e só lê o segredo do Vault quando esse env está vazio (`index.ts:153-162`). `CRON_SECRET` é env de projeto e outras edges o exigem (`searchbox-budget-alert/index.ts:25`). Se ele estiver definido, o header do cron (segredo do Vault gerado no banco) nunca confere e o cron recebe 401. O snapshot não mostra cron (`docs/contexto/supabase/cron.md` = "_nenhum_", coletor sem acesso) nem edges (Management API desligada). | Conferir no banco `cron.job_run_details` + `net._http_response` do job `send-scheduled-report-trigger` e se `RESEND_API_KEY`/`CRON_SECRET` estão definidos. Se `CRON_SECRET` existir, a edge deve conferir o header também contra o segredo do Vault. Fazer 1 envio real com destinatário `@promobrindes.com.br`. | P0 |
| DASH-084 | Execução idempotente | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Não há chave por ocorrência. Quando o envio falha (Resend ausente, domínio recusado, >20 destinatários), `next_send_at` não avança (`index.ts:316-360,392-404`) e o cron reelege a config a cada 2 min, sem fim (`20261120080000_*.sql:57`). O avanço só vem depois do envio (`index.ts:411-415`), então um tick simultâneo pode enviar em dobro. | Gravar a ocorrência/status por envio, criar backoff para falha e reservar a config antes de enviar (lock). | P1 |
| DASH-085 | Controle de entrega/acesso | PARCIAL | PARCIAL | A edge distingue sent/partial/failed (`index.ts:390-462`) e agora é alcançável, mas só responde ao chamador: a tabela não tem coluna de status nem log (`docs/contexto/supabase/tables/public/scheduled_report_configs.md` colunas 1-12). A UI mostra só a contagem de destinatários (`ScheduledReportsManager.tsx:163`). | Persistir o último status/erro e mostrar na lista. | P1 |
| DASH-086 | Relatório = Dashboard | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | A edge recalcula por conta própria, com leituras sem paginação (`index.ts:234-235,248,263,275`) e defaults `|| 50`/`|| 3` (`:268-269`). A janela é sempre de 7 dias (`:226`), inclusive no relatório "diário". | Reusar as RPCs `dashboard_kpi`/`sentiment_trend` e fazer a janela seguir a frequência. | P2 |
| DASH-081 | Validar configuração de relatório | PARCIAL | PARCIAL | O front só faz split por vírgula, sem validar formato nem domínio (`ScheduledReportsManager.tsx:75`). A edge valida formato e domínio confiável (`index.ts:111-124`), mas só na hora do envio. O banco não tem CHECK em `frequency`/`report_type` (`scheduled_report_configs.md` constraints). | Validar no form (domínio `promobrindes.com.br`, máx. 20) e criar CHECK no banco. | P2 |
| DASH-087 | Endurecer alterações | PARCIAL | PARCIAL | Já existe confirmação de exclusão (`ScheduledReportsManager.tsx:177-193`), mas o delete não confere as linhas afetadas (`useScheduledReportConfigs.ts:87-90`). Reativar a config não recalcula `next_send_at` (`:62-67`): uma config antiga dispara na hora. | `.select()` no delete + recálculo ao reativar. | P3 |

### Plano Dashboard 100 — KPIs, fila e períodos
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| DASH-013 | "Pendentes da fila" do agente | NÃO IMPLEMENTADO (o card saiu da tela do agente; o rótulo engana) | PARCIAL | A função ao vivo filtra `c.assigned_to = e.agent` (`docs/contexto/supabase/functions/public/dashboard_contact_counts__*.sql:19`) e conta `pending` com `assigned_to IS NULL` (`:49`): para o agente, o resultado é sempre 0. A tabela de filas só aparece para staff (`DashboardView.tsx:272-274`). O card do agente se chama "Fila: Conversas Abertas", mas mostra só as atribuídas a ele (`overview/DashboardKpiRow.tsx:37-38`). | Separar o escopo da fila do agente (filas em que ele atua) do escopo pessoal e mostrar "Aguardando na minha fila". | P1 |
| DASH-024 | Estoque × fluxo | IMPLEMENTADO | IMPLEMENTADO | Ao vivo, `open`/`pending`/`myActive`/`waiting`/`inService` saem de `estoque` (sem `p_since`/`p_until`); só `total` e o fluxo (`avgResponse`/`slaRate`, por `conversation_sla.first_message_at`) usam data — `supabase/migrations/20261129171000_dash024_estoque_x_fluxo.sql`. | — | P1 |
| DASH-025 | Estados contados unificados | IMPLEMENTADO | IMPLEMENTADO | `myActive` agora exige `conversation_status = 'open'`, o mesmo estado de "Conversas Abertas" (`supabase/migrations/20261204050000_dash025_myactive_so_aberta.sql`). | — | P2 |
| DASH-022 | Autoria e fila do momento do fato | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | O SLA por agente usa o `contacts.assigned_to` atual (`src/hooks/sla/useSLAMetrics.ts:93,128`). | Fatos com o autor do evento. | P1 |
| DASH-014 | Histórico por autoria × RLS | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nada novo. | Depende do DASH-022. | P2 |
| DASH-021/023 | Ciclo de atendimento e recomposição | NÃO IMPLEMENTADO (2) | NÃO IMPLEMENTADO | Nada novo. | Modelo de atendimento ≠ contato + backfill. | P2 |
| DASH-008 | Períodos padronizados (SP) | IMPLEMENTADO | IMPLEMENTADO | `useSLAMetrics.getPeriodStart`, `useSLAHistory` e a série diária do `useAIStats` já usam `src/lib/localDay.ts`; a janela de leitura do `useAIStats` passou a fechar no 00:00 de São Paulo (`useAIStats.ts:89-91`, `appDayStart`), a mesma régua dos baldes. | — | P2 |
| DASH-027/028/029 | Instante de referência, filtros, média × mediana | PARCIAL (3) | PARCIAL | O fim do período agora chega à KPI (`DashboardView.tsx:118-121`) e existe a assinatura `dashboard_kpi(p_from,p_until,…)` ao vivo (`dashboard_kpi__37292448b58a30e5.sql:1`). Os demais cards seguem sem um corte único. | Completar nos outros cards. | P2 |
| DASH-026/030 | Limites de dashboard_kpi; integridade temporal | NÃO VERIFICÁVEL (2) | NÃO VERIFICÁVEL | Há migration nova `20261026210000_dashboard_kpi_periodo_aditivo.sql`; os limites não foram auditados. | Auditar `p_from`/`p_until` extremos. | P3 |
| DASH-031 | SLA agregado no servidor | PARCIAL | PARCIAL | Ainda é leitura paginada no cliente (`useSLAMetrics.ts:87-97`). | RPC de agregação. | P2 |
| DASH-033 | Análises/sentimento agregados | PARCIAL | PARCIAL | A aba Sentimento usa a RPC `sentiment_trend` (`src/hooks/dashboard/useSentimentTrend.ts`). A aba IA lê linhas sem paginação (`src/hooks/analytics/useAIStats.ts:70-83`): o total trava em 1.000. | RPC também para `useAIStats`/`useAIInsights`. | P2 |
| DASH-034 | NPS sem teto de 500 | PARCIAL (rótulo honesto, teto mantido) | NÃO IMPLEMENTADO | `NPS_SURVEY_LIMIT = 500` (`src/hooks/business/useNPSSurveys.ts:34,68`). Agora avisa "baseado nas últimas 500 respostas" (`SatisfactionMetrics.tsx:111`). | Agregação no servidor. | P2 |
| DASH-035 | Heatmaps agregados no banco | PARCIAL (sem corte em 1.000, mas lê tudo no cliente) | NÃO IMPLEMENTADO | `fetchAllRows` paginado sobre `messages` de até 365 dias (`ActivityHeatmap.tsx:68-74`; trava em 100 mil linhas sem aviso, `src/lib/fetchAllRows.ts:37-48`). | RPC de buckets dia/hora. | P2 |
| DASH-036 | Ativas com DISTINCT no servidor | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | `.limit(5000)` (`src/hooks/analytics/useRealtimeDashboard.ts:171`). | RPC. | P3 |
<<<<<<< HEAD
| DASH-040 | Orçamento de desempenho | IMPLEMENTADO | IMPLEMENTADO | `src/lib/widgetLatency.ts` mede, por card, do mount até a primeira exibição de dado real, contra teto de 2,5 s; `DashboardKpiCard` fecha a medição quando o skeleton sai e publica as amostras em `window.__zappWidgetLatency` (só em dev/teste ou com `localStorage['zapp:widget-latency']='1'`). Nada é enviado para fora do navegador. | Metas de latência por widget. | P3 |
| DASH-043 | Deltas imutáveis | PARCIAL | PARCIAL | `minuteCountRef` é zerado e lido fora do snapshot (`useRealtimeDashboard.ts:226,249,350`). | Copiar o contador antes do setState. | P3 |
| DASH-047 | Invalidar todos os indicadores | PARCIAL | PARCIAL | O refresh invalida só 3 chaves (`DashboardView.tsx:146-154`). | Mapa evento → query. | P3 |
=======
| DASH-040 | Orçamento de desempenho | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nada. | Metas de latência por widget. | P3 |
| DASH-043 | Deltas imutáveis | IMPLEMENTADO | IMPLEMENTADO | O intervalo de 1 min copia `minuteCountRef.current` para o fecho (`chegadasNoMinuto`) e zera o ref ANTES do `setState` (`useRealtimeDashboard.ts:339-369`). O updater adiado/repetido pelo React não lê mais o ref vivo: o minuto encerrado publica o valor dele e as chegadas seguintes contam no minuto novo. | — (teste `useRealtimeDashboard.visibilidade.test.tsx`, prova por mutação: voltar a ler o ref dentro do updater derruba os 2 casos) | P3 |
| DASH-047 | Invalidar todos os indicadores | IMPLEMENTADO | IMPLEMENTADO | Mapa evento → query em `src/lib/dashboard/refreshIndicators.ts` (26 famílias: Visão Geral, SLA, CSAT, sentimento, metas, IA, previsão); `DashboardView.handleRefresh` aguarda `refetch()` + a lista inteira. | — (teste `refreshIndicators.test.ts`) | P3 |
>>>>>>> 4cf375377ec (feat(dashboard): DASH-043/047/088 — contagem por minuto imutável, refresh de todos os indicadores e erro ≠ vazio no histórico de SLA)
| DASH-051 | Elegibilidade única de SLA | PARCIAL | PARCIAL | Sem mudança. | Unificar com a RPC. | P2 |
| DASH-088 | Estados de widget (erro ≠ vazio) | IMPLEMENTADO | IMPLEMENTADO | `useSLAMetrics` já expunha `isError/error/refetch` e o painel consome; `useSLAHistory` passou a devolver `{ data, loading, isError, error, refetch }` (`useSLAHistory.ts:204-213`) e `SLAHistoryDashboard` separa erro de vazio pelo `isError` (`SLAHistoryDashboard.tsx:37,50-53`). | — (10 casos em `SLAHistoryDashboard.sem-dados-erro.test.tsx`, incluindo erro antes do 1º dado e estado carregando) | P2 |

### Plano Dashboard 100 — Metas, ranking, CSAT/NPS, sentimento, IA, previsão
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| DASH-053 | Resolução por fatos operacionais | PARCIAL | NÃO IMPLEMENTADO | Deixou de vir da IA: agora conta contatos com `conversation_status='resolved'`, mas filtra pelo `created_at` do contato (`src/hooks/analytics/useGoalsDashboard.ts:126-130`). | Contar encerramentos do período (`conversation_closures`). | P1 |
| DASH-054 | Contatos atendidos reais | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Ainda é `contacts.created_at` atribuído (`useGoalsDashboard.ts:114-115`). | Evidência de atendimento no período. | P1 |
| DASH-055 | Metas sem configuração/zero | IMPLEMENTADO | IMPLEMENTADO | IMPLEMENTADO — `overallProgress` filtra `Number.isFinite(target) && target > 0` e `Math.max(0, current)`; `completedGoals` e a celebração ignoram alvo 0 (0 >= 0 não é conquista). Testes em `useGoalsDashboard.test.tsx`. | P3 |
| DASH-056 | Metas versionadas | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nada. | Vigência. | P3 |
| DASH-057 | Período das metas na interface | IMPLEMENTADO | IMPLEMENTADO | IMPLEMENTADO — `dayTick` (`appDayKey`) com `setInterval` de 60 s recompõe `dateRange` na virada do dia local sem trocar o período. Teste com timers falsos atravessando a meia-noite. | P3 |
| DASH-058 | Ledger de XP idempotente | PARCIAL | PARCIAL | Sem prova nova. | Teste de reabertura. | P3 |
| DASH-059 | Ranking com variação real | PARCIAL | PARCIAL | `previousRank` vem da leitura anterior na mesma sessão (`src/hooks/gamification/useLeaderboard.ts:77,128`), não do período anterior. | Snapshot no servidor. | P3 |
| DASH-060 | Presença real no ranking | IMPLEMENTADO | IMPLEMENTADO | `useLeaderboard` cruza `agent_presence` (por auth user id) com `get_team_profiles` e calcula `isOnline` fora do fetch; `is_online` da RPC (conta ativa) é ignorado. `away`/sem presença = offline. Prova em `useLeaderboard.test.tsx`. | — | P2 |
| DASH-061 | Conceito único de CSAT | BLOQUEADO (decisão do dono) | BLOQUEADO | — | Decisão: média × % satisfeitos. | P2 |
| DASH-062 | Cache derivado de CSAT | PARCIAL | PARCIAL | Sem mudança. | Unificar. | P3 |
| DASH-063 | Série NPS no gráfico | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Só existe `<Line dataKey="CSAT">` (`SatisfactionMetrics.tsx:177`), mas a legenda mostra "NPS" no modo "CSAT e NPS" (`:137,185`). | Desenhar a série ou tirar a opção. | P2 |
| DASH-064 | Janelas das avaliações | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | — | — | P3 |
| DASH-068 | Total de alertas ≠ lista recente | PARCIAL | NÃO IMPLEMENTADO | Aba Sentimento: leitura paginada e "Ver todos (N)" real (`useRecentSentimentAlerts.ts:49-59`; `SentimentTrendChart.tsx:226`). Aba IA: o card "Alertas de Sentimento" ainda conta até 5 linhas de `audit_logs` de 24 h (`AIQuickAccess.tsx:79,132`; `useAIStats.ts:143-144`). | Usar a contagem real no card da aba IA. | P1 |
| DASH-070 | Fontes de sentimento consolidadas | PARCIAL | PARCIAL | Ainda há 3 fontes: `useAIStats`, `useSentimentTrend` (RPC) e `useSentimentData` (RPC `dashboard_sentiment_alerts`, `useSentimentData.ts:113`). | Fonte única. | P3 |
| DASH-073 | Alertas de IA por interface restrita | PARCIAL | NÃO IMPLEMENTADO | A tela de alertas usa a RPC (`useSentimentData.ts:113`). A aba IA lê `audit_logs` direto e ignora o erro (`useAIStats.ts:142-144`). | Trocar pela RPC. | P2 |
| DASH-074 | Tendências de IA corretas | IMPLEMENTADO | IMPLEMENTADO | IMPLEMENTADO — `TrendData.semBase` quando o período anterior é 0: `percentage: 0` e a UI (`AIStatsWidget`, `AIQuickAccess`) mostra "+N no período" com tooltip explicando a ausência de base, nunca "100%". | P3 |
| DASH-020 | Minimizar dados sensíveis | PARCIAL | PARCIAL | `audit_logs` com `details` vai para o cliente (`useAIStats.ts:143`). | Projeção mínima/RPC. | P2 |
| DASH-075 | "95% de confiança" | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | O tooltip diz "intervalo de confiança de 95%" (`src/components/dashboard/DemandPrediction.tsx:75`) e o card traz o selo "IA" (`:64-67`). A faixa é heurística: ±20% + i (`src/hooks/business/useDemandPrediction.ts:43-45`). | Texto honesto ("faixa estimada") e tirar o selo IA. | P1 |
| DASH-076/077 | Observado × estimado; metodologia | NÃO IMPLEMENTADO (2) | NÃO IMPLEMENTADO | "Real" = média de 7 dias por hora (`useDemandPrediction.ts:30-35,69-71`), e isso também aparece no gráfico da Visão Geral (`overview/VolumeChart.tsx:49,58-66`). | Séries reais + backtest. | P2 |
| DASH-078 | Capacidade configurada | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Fixa em 35 (`DemandPrediction.tsx:24`; `useDemandPrediction.ts:52`). | Configuração. | P2 |
| DASH-079 | Previsão: entradas vazias/NaN e teto | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Leitura de 7 dias sem paginação (corta em 1.000 msgs) (`useDemandPrediction.ts:55-59`); sem guardas (`:80-86`). | Paginar/RPC + guardas. | P2 |

### Plano Dashboard 100 — governança, segurança, testes e liberação
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| DASH-001 | Versão publicada identificada | NÃO VERIFICÁVEL | PARCIAL | Exige Vercel. | Confirmar o deploy. | P3 |
| DASH-002 | Mapa de dependências | PARCIAL | PARCIAL | `docs/dashboard/README.md` não foi relido; sem sinal de atualização. | Atualizar (aba IA, relatórios). | P3 |
| DASH-004 | Repositório × banco | BLOQUEADO (leitura de produção) | BLOQUEADO | O snapshot existe, mas sem cron/edges (`docs/contexto/supabase/cron.md`, `edge-functions.md`). | Dar acesso ao coletor. | P2 |
| DASH-005 | Identidades documentadas | PARCIAL | PARCIAL | — | Documento. | P3 |
| DASH-006 | Dicionário de indicadores | IMPLEMENTADO | IMPLEMENTADO | `docs/dashboard/DICIONARIO-INDICADORES.md`: cada indicador com população, janela, fuso, fonte (RPC/tabela), papel e armadilha; ligado às regras reais (`slaFirstResponse.ts`, `getPeriodStart`, `DEMAND_METHODOLOGY`, `dashboard_active_conversations`). | — | P1 |
| DASH-007 | Matriz de acesso aprovada | BLOQUEADO (aprovação do dono) | PARCIAL | `special_agent` saiu do sistema (#2692, `20261113172000_remove_enum_special_agent.sql`). | Aprovação + regra de perda de papel. | P2 |
| DASH-009 | Contrato analítico versionado | PARCIAL | PARCIAL | Casts seguem nos hooks. | Envelope tipado. | P3 |
| DASH-010 | Conjunto de aceitação | PARCIAL | PARCIAL | — | Cenários de transferência/reabertura. | P2 |
| DASH-012 | Controle no servidor das abas | PARCIAL | PARCIAL | — | Matriz completa. | P2 |
| DASH-016 | Revalidar aba ao perder papel | IMPLEMENTADO | IMPLEMENTADO | Reset derivado no render: se a aba ativa saiu de `visibleTabs`, o estado volta para a Visão Geral e o `Tabs` usa a aba válida (`DashboardView.tsx`, `activeTab`); sem effect que pisca a aba antiga. Teste `DashboardView.test.tsx` derruba a correção quando removida. | — | P3 |
| DASH-017 | Isolar caches | IMPLEMENTADO | IMPLEMENTADO | `scheduledReportsQueryKey(userId)` → `['scheduled-reports', userId]`, usada na leitura e em todas as invalidações; sessão encerrada usa `anon`. Teste em `useScheduledReportConfigs.test.tsx`. | — | P3 |
| DASH-018 | INVOKER/DEFINER intencional | PARCIAL | PARCIAL | Lotes de `search_path` (`20261016170000_*`, `20261016190000_*`). | Revisão das RPCs do dashboard. | P3 |
| DASH-019 | Validar parâmetros no backend | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | — | — | P3 |
| DASH-038/039 | Índices e restrições | NÃO VERIFICÁVEL (2) | NÃO VERIFICÁVEL | — | EXPLAIN. | P3 |
| DASH-089 | A11Y das 9 abas | PARCIAL | PARCIAL | Ver a seção A11Y. | — | P2 |
| DASH-090 | Instrumentar confiabilidade | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nada. | — | P3 |
| DASH-093 | Fixtures de escala | PARCIAL | PARCIAL | — | NPS > 500, análises > 1.000. | P2 |
| DASH-094 | E2E das 9 abas | PARCIAL | NÃO IMPLEMENTADO | Só `e2e/a11y-tarefas-dashboard.spec.ts` (2 testes, RPCs mockadas, `:61-65`). | Specs por aba e papel. | P2 |
| DASH-095 | Concorrência/realtime | PARCIAL | PARCIAL | — | Meia-noite/reconexão. | P3 |
| DASH-097/098 | Backfill e carga | NÃO IMPLEMENTADO (2) | NÃO IMPLEMENTADO | — | Ambiente de ensaio. | P3 |
| DASH-099 | Revisão independente | BLOQUEADO (humano) | BLOQUEADO | — | — | P2 |
| DASH-100 | Liberação autorizada | BLOQUEADO (dono) | BLOQUEADO | — | — | P2 |

### Redesign Navy 100 etapas
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| 96 | Gates completos | PARCIAL (não reverificado) | PARCIAL | `docs/design/REDESIGN_DASHBOARD_STATUS.md:16` | Lint/typecheck-ratchet. | P3 |
| 97 | E.5 funcional | PARCIAL (não reverificado) | PARCIAL | 20/21 | 1 check. | P3 |
| 100 | Verificação em produção (CP12) | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | O status nunca foi fechado. | Print de produção + fechar CP12. | P3 |

### Redesign Abas
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| FASE1 | Metas: delta, sparklines, kebab | PARCIAL | PARCIAL | `delta={null}` / `bars={null}` (`src/components/dashboard/GoalsDashboard.tsx:124-125`). | Série do período anterior. | P3 |
| FASE3 | SLA: deltas "No Prazo"/"Total" | PARCIAL (não reverificado) | PARCIAL | — | Trend. | P3 |

### Prompt Mestre WIDE 24" (1920×1080)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| WIDE-1…9 | Redesign wide de 9 telas | NÃO IMPLEMENTADO (9) | NÃO IMPLEMENTADO | `grep 1920 src/components/dashboard` sem resultado. O prompt depende de "prompts por tela a serem enviados" pelo dono. | Prompts por tela + execução. | P3 |
| WIDE-10 | QA global | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | — | — | P3 |
| WIDE-§100 | Auditoria inicial do shell | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | — | — | P3 |

### Resíduos/débitos
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| RES-capacidade | Capacidade máx. e deltas da Visão Geral | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | `delta={null}` em Abertas/Não lidas (`overview/DashboardKpiRow.tsx:39,50`). | Fonte de dado (ver DASH-078). | P3 |
| DASH-CONTROLS-001 | Previsão heurística (95%, 35) | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Igual ao DASH-075/078. | — | P1 |
| RES-limpeza | Componentes órfãos | PARCIAL | PARCIAL | `WidgetConfigSheet` agora está montado (`DashboardView.tsx`); `DraggableWidgetContainer.tsx` tem 0 imports. `src/components/reports/ScheduledReportsManager.tsx`/`ScheduledReportConfigs.tsx` seguem sem import em view. | Remover ou ligar. | P3 |
| E47 | Web Vitals reais | PARCIAL (não reverificado) | PARCIAL | — | Speed Insights. | P3 |
| E46 | Smoke E2E do Dashboard | PARCIAL | NÃO IMPLEMENTADO | `e2e/a11y-tarefas-dashboard.spec.ts` (mockado). | Smoke real logado. | P2 |
| RES-geom / E53 | Geometria; card Search Box | BLOQUEADO (2, dono) | BLOQUEADO | — | Decisão. | P3 |
| RES-sla | Rótulo SLA violado / barra Equipe | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | Depende de dados. | — | P3 |

### A11Y Dashboard
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| A11Y-04 | Botão só ícone sem nome | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | O botão de refresh sem `aria-label` (`SentimentAlertsDashboard.tsx:29`). | `aria-label="Atualizar"`. | P1 |
| A11Y-09 | `aria-expanded` em div | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | `CollapsibleTrigger asChild` + `<div>` (`ProgressiveDisclosureDashboard.tsx:96-97`). | Botão real. | P2 |
| A11Y-01,03,05,07,08,10–13 | Demais achados Y16 | NÃO VERIFICÁVEL (9) | NÃO VERIFICÁVEL | Não reverificados. | Rodar axe logado. | P2–P3 |

## Fechados desde 11/10
| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| DASH-032 | Metas sem teto de 1.000 | `count: 'exact', head: true` (`useGoalsDashboard.ts:101-103,114,126`) | #2239 / #3125 |
| DASH-049 | Respostas fora de ordem (ranking) | Contador de geração descarta a resposta antiga (`useLeaderboard.ts:68-71,84-93`) | #3113 |
| DASH-067 | Sentimento ponderado por amostra | `summarizeWindow` ponderado (`SentimentTrendChart.tsx:39-43`; `useSentimentTrend.ts`) | #2301, #2332 |
| DASH-069 | Comparação temporal equivalente | Período atual × anterior de mesmo tamanho (`SentimentTrendChart.tsx:34,39-43`; migration `20261015221500_sentiment_trend_rpc.sql`) | #2301 |
| DASH-080 | Semântica do heatmap (escopo reduzido) | Rótulo fixo "mensagens", sem métrica falsa (`ActivityHeatmap.tsx:37-41`) | 025d0258 |
| DASH-082 / FASE7 / RES-personalizada | Frequência "Personalizada — Sob demanda" | Botão "Enviar agora" (`ScheduledReportsManager.tsx:170-175`; `useScheduledReportConfigs.ts:72-86`); `custom` fora do cron (`20261120080000_*.sql:58`) e sem avançar `next_send_at` (`index.ts:411`) | PR do DASH-083 (01737c9ec, 20/11) |
| Atalhos 404 de sentimento (div. 13) | `/sentiment-alerts` → view `sentiment` | `aiFeatures.ts:16-20,79-89`; `AIQuickAccess.tsx:126,173`; nenhum `'/sentiment-alerts'` em `src/` | 025d0258 (16/10) |
| A11Y-02 | Combobox de filtros com nome | `aria-label` (`DashboardFilters.tsx:225,246`) | — |
| A11Y-06 | Progresso com nome | Nome padrão "Progresso" (`src/components/ui/progress.tsx:18-20`) | — |
| A11Y-14 | Gráfico com alternativa textual | `role="img" aria-label` (`overview/VolumeChart.tsx:73,103`) | — |
| — (código de DASH-083) | Cadeia cron → edge → Resend lendo `scheduled_report_configs` | Ver a linha DASH-083 (o código está fechado; falta provar o envio em produção) | #3301, #3303 |

## Fachadas e promessas visíveis que não funcionam
- **Relatórios por e-mail**: a aba diz "relatórios automáticos enviados por email" (`ScheduledReportsManager.tsx:98`) e o código agora fecha a cadeia, mas nenhum envio real foi provado. Se o env `CRON_SECRET` estiver definido no projeto, todo tick do cron leva 401 (`send-scheduled-report/index.ts:153-165`). Destinatário fora de `@promobrindes.com.br` é aceito no form (`ScheduledReportsManager.tsx:75,284`), recusado só no envio (422) e reprocessado a cada 2 min, sem nenhum aviso na tela (`index.ts:340-360`; sem coluna de status).
- **"Intervalo de confiança de 95%" + selo "IA"** na Previsão de Demanda (`DemandPrediction.tsx:64-67,75`): na prática é a média de 7 dias com faixa de ±20% (`useDemandPrediction.ts:43-45`), calculada sobre no máximo 1.000 mensagens (`:55-59`), e "Capacidade OK/Em risco" compara com 35 fixo (`:52`).
- **Modo "CSAT e NPS"**: a legenda mostra NPS, mas só a linha de CSAT é desenhada (`SatisfactionMetrics.tsx:137,177,185`). O card NPS fica "—" porque a V2 não envia pesquisa NPS (`:66-67`).
- **Agente: "Fila: Conversas Abertas"** mostra só as conversas atribuídas a ele, não a fila (`DashboardKpiRow.tsx:37-38` + `dashboard_contact_counts` ao vivo `:19`). "Pendentes da fila" é sempre 0 para o agente (`:49`).
- **Aba IA — "Alertas de Sentimento / Conversas com sentimento negativo"** mostra no máximo 5 (as linhas de `audit_logs` das últimas 24 h) com "vs. ontem" (`AIQuickAccess.tsx:79,131-136`; `useAIStats.ts:143-144`). "Processamentos este mês / vs. mês anterior" usa uma janela móvel de 30 dias e trava em 1.000 linhas (`AIQuickAccess.tsx:117-120`; `useAIStats.ts:70-83`).
- **Ranking: bolinha "online"** = perfil ativo, não presença (`dashboard_leaderboard` ao vivo `:56`).
- **Meta "Contatos atendidos"** conta contatos criados no período (`useGoalsDashboard.ts:114-115`); retomar um cliente antigo não conta.
- **Fora da frente, para registrar**: `claim_due_csat_surveys` (pipeline de CSAT, `20261015210626_csat_pipeline.sql:115`) não tem nenhum chamador em `supabase/functions/`, então o convite de CSAT pode nunca ser enviado. NÃO VERIFICÁVEL sem o banco (pode existir chamador externo).
