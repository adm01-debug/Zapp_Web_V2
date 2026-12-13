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

### Religados na varredura de 13/12/2026 (varredura por basename de import)

| Arquivo | Onde passou a ser usado | Evidência |
|---|---|---|
| `inbox/tabs/ContactStatsStrip.tsx` | `inbox/tabs/SalesViewTab.tsx`, card "Atividade do contato" (mensagens, tempo médio, atendimentos, CSAT dos últimos 30 dias) | `SalesViewTab.test.tsx` + `ContactStatsStrip.test.tsx` |
| `settings/ConnectionAlertPreferences.tsx` (PD-38/39) | `settings/SettingsView.tsx`, aba **Notificações** — as quatro preferências de aviso da saúde da conexão de WhatsApp | `SettingsView.test.tsx` + `ConnectionAlertPreferences.test.tsx` |
| `talkx/TalkXHelp.tsx` (N-135) | `talkx/help/TalkXHelpCenter.tsx`, bloco "Mais vistos" na tela inicial da Ajuda | `talkx/__tests__/TalkXHelp.test.tsx` |

`ConnectionAlertPreferences` fechava um ciclo quebrado: o `EvolutionDisconnectBanner`
lia a preferência (`alert_on_degraded`/`alert_on_disconnected`) que **nenhuma tela
gravava**. `TalkXHelp` idem: a RPC `talkx_help_top_topics` e a tabela
`talkx_help_views` existem em produção (0 linhas) porque ninguém registrava a
abertura — agora o clique grava por `recordTalkXHelpView`.

### Tinham consumidor (falso positivo da auditoria)

`inbox/ai-tools/ToneSelector.tsx`, `inbox/ToolPanel.tsx`, `reports/ScheduledReportsManager.tsx`
(2 consumidores), `dashboard/MetricComponents.tsx` (barril: as exportações têm consumidores),
`tasks/useMyTasks.ts` (usado internamente por `vendor/promo-tarefas/hooks/tasks/useMyWorkItems.ts`),
`a11y/KeyboardNavigation.tsx` (barril de `a11yHooks`/`a11yComponents`, consumidos por
`WidgetConfigSheet` e `App`), `hooks/ui/index.ts` e demais barris.

### Não existem mais no repositório

`inbox/MessageContextMenu.tsx`, `inbox/SwipeableListItem.tsx` — já removidos antes desta rodada.

### Sobras justificadas (mantidas, não excluídas)

| Arquivo | Motivo para não ligar |
|---|---|
| `inbox/AIToolsPopover.tsx` | Duplicado de ponta a ponta pelo `AiTab`, que monta as mesmas duas ferramentas (`ObjectionDetector` + `UniversityHelp`). Ligar criaria dois caminhos para o mesmo recurso. |
| `dashboard/DraggableWidgetContainer.tsx` | Variante de layout do dashboard que exige `renderWidget` central; a Visão Geral atual é organizada por `DashboardZone` com componentes por zona. Trocar o layout é mudança de arquitetura (regra 8), não limpeza. |
| `effects/ParallaxContainer.tsx`, `effects/ScrollEffects.tsx`, `effects/EasterEggs.tsx` | Biblioteca de efeitos decorativos de marketing; nenhuma tela operacional pede parallax/magnetic. Ligar seria churn visual sem requisito. |
| `hooks/chat/useChatKeyboardNavigation.ts` | Navegação por teclado nas mensagens pronta e testada, mas depende de destaque de "mensagem selecionada" na lista para ser honesta (`r` responderia a uma mensagem invisível). Pendência de UI, registrada em `_ordem.md`. |
| `hooks/ui/useParallax.ts`, `a11y/a11yHooks.tsx` (parte sem consumo) | Utilidades públicas com teste próprio; `SkipLinks`/`LiveRegion` já têm equivalente em `components/ui`. |
| `hooks/chat/useMessageStatus.ts` | Realtime de `messages.status`/`status_updated_at` com teste próprio, mas sem tela: o status já chega no objeto `Message` e a bolha desenha por `MessageStatusIcon` (`MessageBubble.tsx:396`), com o realtime do inbox invalidando a query. Ligar criaria a segunda fonte para o mesmo estado. |
| `hooks/ui/usePrefetchOnHover.ts` | Desligado de propósito: o teste `layout/__tests__/SidebarNavItem.prefetch.test.tsx` prova que o item de menu **não** deve disparar `prefetchQuery` (6 das 8 chaves não existiam). O prefetch que funciona é de chunk, em `components/performance/hotRoutePrefetch.ts`. |
| `hooks/team-chat/useTeamPresence.ts` | Presença de equipe já é entregue por `useAgentPresenceMap` (`hooks/crm/useAgentPresence.ts:191`) + `teamPresence.ts`, usados em `TeamMemberProfileHeader.tsx:55` e `TeamMemberDetails.tsx:48`. Um canal de presence por conversa seria um terceiro caminho. |
| `hooks/team-chat/useTeamMessageSearch.ts` | A busca no histórico completo já está no próprio painel (`components/team-chat/useTeamChatPanel.ts:323`, RPC `search_team_messages`) — o hook é a mesma consulta em paralelo. |
| `inbox/copilot/InsightCard.tsx` (CV-040) | Explicabilidade já entregue por `inbox/copilot/LiveSuggestions.tsx` ("Por que sugerindo?" + lista de fontes, linhas 67-155) e por `RadarLive.tsx`, consumidores reais de `useLiveSuggestions`. Um segundo cartão criaria UI concorrente para o mesmo insight. |
| `ui/empty-states.tsx` | Versão anterior da família de empty states, **superada** por `ui/empty-states/` (`ContextualEmptyState` + `contextConfigs` com 11 contextos e mais ações por tela). Ninguém importa o caminho antigo; todos os contextos e mais existem no sucessor. |
| `ui/SkeletonList.tsx` | Deliberadamente distinto de `SkeletonList` de `ui/skeleton.tsx`: o teste `skeleton-regiao-carregamento.test.tsx:5` importa o layout como `SkeletonListLayout` e prova que ele usa **uma** `SkeletonRegion` para a lista inteira (1 anúncio), contra N anúncios. Não é duplicata. |
| `components/SearchInput.tsx` | Utilitário de input com debounce sem nenhuma tela usando; o padrão vivo é `Input` + ícone dentro de cada tela. Não há funcionalidade de negócio pendente nele (`value/onChange/isLoading` apenas), então não se liga para não criar um terceiro padrão de busca. |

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