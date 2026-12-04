# Dicionário de indicadores do Dashboard (DASH-006)

Cada número que aparece no Dashboard, com a pergunta que ele responde, a **população** que conta, a
**janela** de tempo, a **fonte** (RPC/tabela), o **fuso** e a **armadilha** conhecida. Serve para o card e
o número no banco falarem a mesma língua: quando um card mudar de definição, mude aqui na mesma PR.

Regras que valem para todos os indicadores:

- **Fuso**: dia e hora de referência são de `America/Sao_Paulo`, nunca do navegador. Início/fim de período
  no front vêm de `src/lib/localDay.ts` (`appDayStart`, `appMonthStart`, `appShiftDayKey`); no banco, as
  RPCs usam a mesma base.
- **Papel**: agente não-staff recebe escopo PESSOAL ou FILA; as RPCs de KPI travam `p_agent = auth.uid()`
  no servidor (E33), independente do filtro da tela. Detalhe por card em `README.md` (Matriz de escopo).
- **Taxa sem amostra não é 100%**: toda taxa do dashboard devolve 0 (ou `hasSample=false`) quando não há
  denominador (R2-SLA-001).

## Visão Geral

| Indicador | Pergunta que responde | População | Janela | Fonte | Armadilha |
|---|---|---|---|---|---|
| Conversas abertas | Quantas conversas estão em aberto agora? | `contacts` abertos no escopo (fila/agente) | Instante | RPC `dashboard_contact_counts(p_queue, p_agent)` | Conta contato, não mensagem; não-staff travado no próprio agente |
| Não lidas | Quantas mensagens do cliente esperam resposta? | mensagens não lidas do escopo | Instante | RPC `dashboard_contact_counts` + `useRealtimeDashboard` | Realtime só invalida; a contagem é sempre do servidor |
| Conversas ativas (agentes online) | Quantos clientes estão em atendimento agora? | `COUNT(DISTINCT contact_id)` de contatos com mensagem recente | desde `p_since` | RPC `dashboard_active_conversations(p_since, p_agent)` (DASH-036) | DISTINCT no servidor: antes `limit(5000)` somava várias linhas do mesmo cliente e estourava o teto |
| Resolvidas hoje | Quantas conversas foram resolvidas no dia? | `contacts` resolvidos no escopo | Dia de Brasília | RPC `dashboard_kpi` (`resolvedToday`) | "Hoje" é o dia local, não UTC |
| Resolvidas no período | Quantas no recorte escolhido no filtro do topo? | idem | Período do filtro | RPC `dashboard_kpi(from, until)` | O rótulo da zona diz "do período" quando não é hoje |
| Variação de resolvidas | Estamos melhor ou pior que ontem? | idem, hoje vs. ontem | 1 dia | `dashboard_kpi` (`resolvedToday` × `resolvedYesterday`) | Só é exibida com amostra mínima (`MIN_SAMPLE_FOR_DELTA`); abaixo disso, sem seta |
| Tempo médio de resposta (p50) | Metade das conversas foi respondida em menos de X? | 1ª resposta do escopo | Período | RPC `dashboard_kpi` — `percentile_cont(0.5)` no servidor | O tooltip mostra p90: média esconde a cauda, percentil não |
| Atendentes online | Quantos agentes estão disponíveis agora? | `agent_presence` com status online | Instante | `useAgentPresenceMap` | Presença é tempo real; "cadastro ativo" não é a mesma coisa (DASH-060) |
| Gráfico de volume | Como está o fluxo de mensagens por hora? | mensagens do escopo | Últimos 8 dias | RPC `dashboard_hourly_volume(p_days, p_queue, p_agent)` | Buckets de 3h já agregados no servidor |
| Previsão de demanda | Quantas mensagens esperar nas próximas horas? | mensagens de hoje por hora | Hoje + 4 h à frente | RPC `dashboard_hourly_volume` | Método exibido no próprio card (`DEMAND_METHODOLOGY`): média da mesma hora nos 7 dias anteriores; a chamada é **global** (sem fila/agente) |
| Saúde das filas | Qual fila está mais carregada? | contatos por fila | Instante | RPC `dashboard_contact_counts` (campo `queues[]`) | Staff-only |

## Metas e gamificação

| Indicador | Pergunta | População | Janela | Fonte | Armadilha |
|---|---|---|---|---|---|
| Meta diária/semanal/mensal | Quanto falta para o alvo do período? | `goals_configurations` (`daily_target`/`weekly_target`/`monthly_target`) | Dia/semana/mês | `useGoalsDashboard.ts` | Alvo 0 = meta desligada, nunca "100% cumprida" (DASH-055); sem config real, cai no seed |
| Progresso da meta | Percentual cumprido | conversas resolvidas do escopo | idem | `dashboard_contact_counts` / `dashboard_kpi` | Nunca passa de 100% na barra, mas o número real fica visível |
| XP / Nível | Quanto o agente acumulou? | `agent_stats.xp` | Acumulado | triggers de gamificação | Acumulado ≠ período; o ranking recalcula por período no servidor |
| Ranking (Equipe) | Quem mais rendeu no período? | agentes ativos | `p_period` | RPC `dashboard_leaderboard(p_period, p_limit)` | "Resolvidas" vem do recorte de período, não de `agent_stats` (débito PB-12) |
| Desafios do dia | Quais desafios estão ativos? | goals do papel do usuário | Dia | `useGoalsDashboard.ts` | Agente vê o próprio; staff vê a equipe |

## SLA

| Indicador | Pergunta | População | Janela | Fonte | Armadilha |
|---|---|---|---|---|---|
| Taxa de 1ª resposta no prazo | Quantas conversas foram respondidas dentro do prazo? | conversas **AVALIADAS** (no prazo + violadas) | Período do seletor | RPC `sla_first_response_metrics(p_since)` (DASH-031) | **Pendentes ficam fora do denominador** — não são "no prazo". Regra única em `src/hooks/sla/slaFirstResponse.ts` |
| Violações de 1ª resposta | Quantas passaram do prazo? | conversas com `first_response_breached` | Período | idem | Violação manda: há linha violada sem carimbo de resposta |
| Pendentes | Quantas ainda não tiveram 1ª resposta? | conversas sem violação e sem carimbo | Período | idem | Aparecem como aviso, nunca como sucesso |
| SLA por agente | Quem está fora do prazo? | `sla_first_response_by_actor` (dono do contato **no instante do fato**) | Período | RPC `sla_first_response_by_actor` | Plano B (RPC fora) agrupa pelo dono ATUAL — o número muda se o contato foi transferido |
| Semana do SLA | Desde quando conta o período "Esta Semana"? | — | Segunda a domingo | `getPeriodStart()` em `useSLAMetrics.ts` | **Começa na segunda**, diferente da semana da gamificação (domingo) |
| "Todos" | Qual o total histórico? | todas as conversas | Sem limite inferior | `getPeriodStart('all') === null` | Antes parava em 365 dias e escondia o histórico |

## Satisfação, sentimento e IA

| Indicador | Pergunta | População | Janela | Fonte | Armadilha |
|---|---|---|---|---|---|
| CSAT | Quem respondeu a pesquisa está satisfeito? | `csat_surveys` respondidas | Período (dia/semana/mês) | RLS nativa (agente = próprio, staff = tudo) | Só respostas: quem não responde não entra — a taxa não é "satisfação de todos" |
| NPS | Promotores menos detratores | `nps_surveys` | Período | idem | Vai de −100 a +100; não confundir com percentual de promotores |
| Sentimento | Como o cliente se sentiu nas conversas? | `conversation_analyses` | Período | `useSentimentData.ts`, `useSentimentTrend.ts`, `useAIStats.ts` | Três fontes legítimas (cards diferentes); a série vem da RPC `sentiment_trend` (DASH-070) |
| Alertas de sentimento | O que precisa de atenção agora? | `dashboard_sentiment_alerts(p_since)` | Período | RPC `SECURITY DEFINER` com guard interno | Fail-closed: sem permissão, lista vazia e erro visível — nunca "tudo calmo" |

## Operação e sistema

| Indicador | Pergunta | População | Janela | Fonte | Armadilha |
|---|---|---|---|---|---|
| Saúde do sistema | Os serviços estão de pé? | sinais internos | Instante | `SystemHealthCard` | É sinal de infraestrutura, não de atendimento |
| Relatórios agendados | O que vai ser enviado e quando? | `scheduled_report_configs` do usuário | Próximo envio | `useScheduledReportConfigs.ts` | Owner-only desde o E40; o cache leva o usuário na chave (DASH-017) |
| Status de entrega do relatório | O último envio chegou? | `scheduled_report_configs.last_delivery_*` | Último ciclo | Edge `send-scheduled-report` (DASH-085) | `partial` não é sucesso: mostra entregues/total |

## Como usar este documento

1. O número não bate com o que o time espera → procure o indicador aqui e veja a **população** antes de
   abrir bug. A maioria das divergências é de população (pendente, contato vs. mensagem, período local).
2. Vai mudar a definição de um número → mude o código, o card (methodology/tooltip) e esta tabela na mesma PR.
3. Vai criar um número novo → acrescente a linha aqui com fonte e armadilha, mesmo que ainda seja `TODO`.
