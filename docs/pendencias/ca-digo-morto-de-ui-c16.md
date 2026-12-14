# C-16 — Código morto de UI

- **Estado**: CONCLUÍDO (varredura de 12/10/2026 encerrada; sobras justificadas abaixo)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Código morto de UI.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): 70 arquivos sem importador, entre eles inbox/{LinkPreview,SentimentIndicator,AIToolsPopover,MessageContextMenu,MessagePreview,SpeedSelector,SwipeableListItem,TemplatesWithVariables}.tsx, inbox/chat/{index.ts,ChatHeaderToolbar.tsx} (logo ChatHeader também morto), dashboard/{DraggableWidgetContainer,SatisfactionAgentRanking,MetricComparison,TrendIndicator,MetricComponents}.tsx, gamification/AchievementDetailDialog.tsx, a11y/KeyboardNavigation.tsx, effects/{ParallaxContainer,ScrollEffects}.tsx, reports/ScheduledReportsManager.tsx, tasks/useMyTasks.ts, 10 ui/ (form, menubar, pagination, resizable, sidebar…), 17 barris hooks//index.ts
- **Falta**: limpeza
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Resolução (reconferência byte-a-byte, 08/12/2026)

Dos 70 arquivos apontados, grande parte **não era código morto**: o grep original
buscava o caminho exato do arquivo e perdia consumidores via barril (`index.ts`) e
reexports. Reconferência por `from '.*/<Nome>'`:

### Ligados na UI (eram funcionalidade de outro agente, pronta e sem entrada)

| Arquivo | Onde passou a ser usado | Evidência |
|---|---|---|
| `inbox/ChatHeaderToolbar.tsx` | `inbox/chat/ChatPanelHeader.tsx` (≥ lg) | `ChatPanelHeader.barra-acoes-c16.test.tsx` |
| `inbox/LinkPreview.tsx` | `inbox/LinkPreviewCard.tsx` (imagem/vídeo/YouTube, respeitando PL-09) | `LinkPreviewCard.imagem-proxy.test.tsx` |
| `dashboard/SatisfactionAgentRanking.tsx` | `dashboard/SatisfactionMetrics.tsx` ("Ver ranking completo") | `SatisfactionMetrics.ranking-completo-c16.test.tsx` |
| `gamification/AchievementDetailDialog.tsx` | `gamification/AchievementsPanel.tsx` (badge clicável) | `AchievementsPanel.detalhe-c16.test.tsx` |
| `inbox/ai-tools/SentimentEmoji.tsx` | `inbox/ai-tools/HistoryTab.tsx` | `HistoryTab.test.tsx` |
| `inbox/TemplatesWithVariables.tsx` | aba "Com variáveis" de `inbox/MessageTemplates.tsx`, gravando em `message_templates` | `MessageTemplates.aba-variaveis-c16.test.tsx` |
| `inbox/UniversityHelp.tsx` | `inbox/tabs/AiTab.tsx` (seção "Ajuda dos universitários") | `AiTab.test.tsx` |

### Tinham consumidor (falso positivo da auditoria)

`inbox/ai-tools/ToneSelector.tsx`, `inbox/ToolPanel.tsx`, `reports/ScheduledReportsManager.tsx`
(2 consumidores), `dashboard/MetricComponents.tsx` (barril; **corrigido em 14/12/2026**: não tem consumidor),
`tasks/useMyTasks.ts` (usado internamente por `vendor/promo-tarefas/hooks/tasks/useMyWorkItems.ts`),
`a11y/KeyboardNavigation.tsx` (barril de `a11yHooks`/`a11yComponents`, consumidos por
`WidgetConfigSheet` e `App`), `hooks/ui/index.ts` e demais barris.

### Não existem mais no repositório

`inbox/MessageContextMenu.tsx`, `inbox/SwipeableListItem.tsx` — já removidos antes desta rodada.

### Ligados depois desta rodada

`hooks/chat/useChatKeyboardNavigation.ts` — **ligado**. O que faltava era o destaque de
"mensagem selecionada" na lista (sem ele o `r` responderia a uma mensagem invisível). O balão
ganhou destaque PRÓPRIO, separado do da busca (`MessageBubble.tsx:178` —
`data-keyboard-selected`/`aria-current` + anel `ring-primary`), repassado pela área
(`ChatMessagesArea.tsx:457`) e o hook é chamado pelo painel vivo em `ChatPanel.tsx:407`, que
também rola até a mensagem selecionada e liga o `r` ao mesmo handler de responder da bolha.
Reação (`e`) segue sem caminho programático: o seletor de emoji do balão só abre por hover
(`MessageReactions.tsx:330`, estado interno do `QuickReactionBar`).

### Sobras justificadas (mantidas, não excluídas)

| Arquivo | Motivo para não ligar |
|---|---|
| `inbox/AIToolsPopover.tsx` | Duplicado de ponta a ponta pelo `AiTab`, que monta as mesmas duas ferramentas (`ObjectionDetector` + `UniversityHelp`). Ligar criaria dois caminhos para o mesmo recurso. |
| `dashboard/DraggableWidgetContainer.tsx` | Variante de layout do dashboard que exige `renderWidget` central; a Visão Geral atual é organizada por `DashboardZone` com componentes por zona. Trocar o layout é mudança de arquitetura (regra 8), não limpeza. |
| `effects/ParallaxContainer.tsx`, `effects/ScrollEffects.tsx`, `effects/EasterEggs.tsx` | Biblioteca de efeitos decorativos de marketing; nenhuma tela operacional pede parallax/magnetic. Ligar seria churn visual sem requisito. |
| `hooks/ui/useParallax.ts`, `a11y/a11yHooks.tsx` (parte sem consumo) | Utilidades públicas com teste próprio; `SkipLinks`/`LiveRegion` já têm equivalente em `components/ui`. |
| `hooks/chat/useMessageStatus.ts` | Realtime de `messages.status`/`status_updated_at` com teste próprio, mas sem tela: o status já chega no objeto `Message` e a bolha desenha por `MessageStatusIcon` (`MessageBubble.tsx:396`), com o realtime do inbox invalidando a query. Ligar criaria a segunda fonte para o mesmo estado. |
| `hooks/ui/usePrefetchOnHover.ts` | Desligado de propósito: o teste `layout/__tests__/SidebarNavItem.prefetch.test.tsx` prova que o item de menu **não** deve disparar `prefetchQuery` (6 das 8 chaves não existiam). O prefetch que funciona é de chunk, em `components/performance/hotRoutePrefetch.ts`. |
| `hooks/team-chat/useTeamPresence.ts` | Presença de equipe já é entregue por `useAgentPresenceMap` (`hooks/crm/useAgentPresence.ts:191`) + `teamPresence.ts`, usados em `TeamMemberProfileHeader.tsx:55` e `TeamMemberDetails.tsx:48`. Um canal de presence por conversa seria um terceiro caminho. |
| `hooks/team-chat/useTeamMessageSearch.ts` | A busca no histórico completo já está no próprio painel (`components/team-chat/useTeamChatPanel.ts:323`, RPC `search_team_messages`) — o hook é a mesma consulta em paralelo. |

## Reconferencia 14/12/2026 — a linha do `MetricComponents` estava errada

Na seção "Tinham consumidor (falso positivo da auditoria)" este card afirma que
`dashboard/MetricComponents.tsx` é barril com exportações consumidas. Medido em
`origin/main` (`a050fb12d2`, 14/12/2026):

```
grep -rn "MetricComponents" src                     -> 0 importadores
grep -rn "from '@/components/dashboard/metrics'" src -> 0 importadores
```

O único consumidor de `components/dashboard/metrics/*` é o próprio barril
(`MetricComponents.tsx:9`). A ilha `MetricComponents.tsx` + `dashboard/metrics/*`
(`AnimatedMetricCard`, `TrendIndicator`, `MiniSparkline`, `MetricComparison`,
`GoalProgressRing`) está fechada em si mesma: nada fora dela a importa.

Conclusão: **a classificação de código morto está correta** e a linha acima deste card
é que está errada — corrigida aqui. Confere com o levantamento independente de
`docs/auditoria/orfaos-2026-12-14/` (PR #3994, categorias C para os `metrics/*`).

Não há exclusão nesta rodada: a ilha só sai com varredura byte-a-byte e decisão do dono.
## Reconferencia 16/12/2026 ? os dois ultimos orfaos sem justificativa nesta lista

Varredura de importadores em `origin/main` (`grep` por nome do arquivo em `src/**/*.{ts,tsx}`):

| Arquivo | Importadores | Conclusao |
| --- | --- | --- |
| `src/lib/a11y.ts` (`announceStatus`/`announceAlert`) | 0 | **NAO e codigo morto**: as regioes vivas que ele escreve existem em `src/components/layout/A11yBoilerplate.tsx:14` (`#a11y-status`, `role=status`) e `:21` (`#a11y-alert`, `role=alert`), renderizadas por `src/components/layout/AppShell.tsx:90`. E utilitario para quem anuncia fora de componente (callbacks de mutation/query). Nao apagar. |
| `src/vendor/promo-tarefas/components/tasks/list/taskRowCells.tsx` | 0 | **Trabalho de outro agente esperando a peca seguinte**: `PriorityCell`/`DueCell`/`RemindCell`/`StatusCell` sao as quatro celulas da direita da Lista **em tabela** (etapas 056/057/059/060, clique de linha = etapa 063, conforme o cabecalho do proprio arquivo). A Lista de hoje (`TasksListMode.tsx:5`) monta `WorkItemCard`, ou seja o layout de tabela (etapas 061/062) nunca chegou neste repo. Nao apagar: quando a tabela for montada, estas celulas sao a peca pronta. |

## Camadas afetadas

banco, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Confunde quem audita ("existe componente" ≠ funcionalidade)

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).