# Auditoria dos módulos sem chamador — Zapp_Web_V2

**Data:** 14/12/2026 · **Método:** grafo de imports de todo `src/` (import de produção, excluindo `*.test.*`) + leitura do arquivo e do substituto canônico.

## Por que este documento existe

Uma varredura de imports encontrou **47 módulos de `src/` sem nenhum importador de produção**. A pergunta que este documento responde, item por item, é a única que importa para a regra de zero-perda: **isto é trabalho de outro agente que ficou pela metade — e que precisa ser religado — ou é peça que uma refatoração posterior substituiu?**

Sem essa distinção, o próximo agente tem dois erros disponíveis: religar código já superado (regressão de UX) ou apagar trabalho que ninguém terminou (perda). **Nada foi apagado nesta auditoria.** O que não tem chamador continua no repositório, agora com o motivo registrado.

## Resultado em uma linha

**Nenhum dos 47 é feature inacabada que precise de religação.** São quatro grupos:

| Grupo | Qtd | Situação |
|---|---|---|
| Substituído por refatoração posterior, ou genérico nunca adotado (o canônico está em produção) | 15 | manter; não religar |
| `@deprecated` / barrel de compatibilidade / alias | 25 | manter; sem comportamento próprio |
| Cópia vendor do kit `promo-tarefas` (travada por lock) | 3 | reconciliação é do repo do kit, não do Zapp |
| Infra de teste (carregada por `vitest.config.ts`, não por import) | 4 | falso positivo do grafo |

## Grupo 1 — substituído por refatoração (o canônico está em produção)

| Arquivo órfão | Substituto em produção (evidência) | Conclusão |
|---|---|---|
| `src/components/ErrorBoundary.tsx` (14 linhas) | Shim marcado `@deprecated`; `src/App.tsx:4` importa `@/components/errors/ErrorBoundary` | não religar — é ponte de compatibilidade |
| `src/components/ui/empty-states.tsx` (181) | `src/components/ui/empty-state.tsx` (props `icon`/`title`/`description`, 12 telas) + diretório modular `src/components/ui/empty-states/` reexportado por `contextual-empty-states.tsx` (usado em `AgentsView.tsx`) | superado **e incompatível**: o órfão passa `context`/`compact`, props que o `EmptyState` canônico não aceita. Religar exigiria reescrever; a versão modular já cobre os mesmos contextos |
| `src/hooks/ui/usePrefetchOnHover.ts` (45) | `src/components/layout/__tests__/SidebarNavItem.prefetch.test.tsx` afirma que o hover **não pode** disparar `prefetchQuery`; o prefetch que funciona é de chunk, em `src/components/performance/hotRoutePrefetch.ts` | remoção foi **deliberada**. O hook também estava quebrado por construção: `prefetchQuery({queryKey, staleTime})` sem `queryFn` falha em silêncio |
| `src/hooks/team-chat/useTeamPresence.ts` (37) | Presença do chat de equipe usa `useAgentPresenceMap` (`src/components/team-chat/TeamMemberProfileHeader.tsx:12,55` e `TeamMemberDetails.tsx:19,48`) | duplicata de mecanismo existente — religar criaria dois canais de presença para a mesma tela |
| `src/i18n/team-chat.ts` (77) | `teamChatStrings` tem **zero** importadores: os textos do chat de equipe são literais nos componentes | catálogo não adotado; adotar é refatoração de i18n, não religação |
| `src/components/SearchInput.tsx` (88) | Não existe busca centralizada em `src/components/ui` (nenhum `search*`): cada tela faz a busca no próprio campo | genérico sem adotante; manter |
| `src/components/a11y/KeyboardNavigation.tsx` (3) | Barrel de compatibilidade; o consumo real é `a11y/a11yHooks` + `a11y/a11yComponents` (`WidgetConfigSheet.tsx`) | ponte de compatibilidade |
| `src/components/cognitive/ProgressiveDisclosure.tsx` (117) | `src/components/dashboard/ProgressiveDisclosureDashboard.tsx`, montado por `DashboardView` | o dashboard foi refeito em nível de tela; o antigo contexto `basic/intermediate/advanced` ficou sem uso |
| `src/components/dashboard/DraggableWidgetContainer.tsx` (158) | Grade do dashboard hoje é estática (`WidgetGrid` em `ProgressiveDisclosureDashboard.tsx`); drag-and-drop sobreviveu só em `WidgetConfigSheet.tsx` e `ContactKanbanView.tsx` | reordenar widget por arrastar saiu do redesign — religar mudaria a UX decidida |
| `src/components/dashboard/MetricComponents.tsx` (13) | Barrel para `./metrics`; nenhum consumidor usa o barrel | barrel de compatibilidade |
| `src/components/effects/ScrollEffects.tsx` (309) | `MagneticButton` canônico é `src/components/ui/micro-interactions/buttons.tsx:218`, reexportado por `micro-interactions.tsx:5` | duplicata superada |
| `src/components/effects/ParallaxContainer.tsx` (268) | Sem equivalente e sem consumidor: o produto é aplicação de operação, não página de marketing | manter; só faz sentido se surgir landing page |
| `src/lib/a11y.ts` (31) | `announceStatus` escreve em `#a11y-status`, elemento que existe (`src/components/layout/A11yBoilerplate.tsx:14`), mas **nenhum** chamador; o anunciador oficial é `useAnnouncer` (`a11y/a11yHooks`) | helper não adotado; dois anunciadores para o mesmo live region seria pior |
| `src/components/inbox/MessagePreview.tsx` (179) | Sem consumidor; a superfície de IA da inbox é `src/components/inbox/tabs/AiTab.tsx` | manter; preview markdown-like não está no fluxo atual |
| `src/components/inbox/AIToolsPopover.tsx` (81) | Sem consumidor; ferramentas de IA entram por `AiTab` e `ObjectionDetector` | manter |

## Grupo 2 — `@deprecated`, barrels e aliases (sem comportamento próprio)

`src/components/ui/use-toast.ts` (reexporta `@/hooks/ui/use-toast`) · `src/hooks/analytics/index.ts` · `business` · `chat` · `communication` · `dashboard` · `evolution` · `gamification` · `gmail` · `groups` · `integrations` · `performance` · `reactions` · `realtime` · `shortcuts` · `sip` · `sla` · `sticker-picker` · `team-chat` · `voice` · `src/components/copilot/index.ts` · `src/components/inbox/chat/index.ts` + `dialogKeys.ts` · `src/components/performance/index.ts` · `src/services/index.ts` · `src/vendor/promo-tarefas/index.ts` (cópia travada — ver Grupo 3).

Nenhum tem comportamento: são listas de `export … from`. Não religar nem apagar; não há ganho em nenhuma das duas direções.

## Grupo 3 — cópia vendor do kit `promo-tarefas`

`src/vendor/promo-tarefas/**` **não pertence a este repositório**: `.promo-tarefas.lock` (v0.3.1, commit `60900355f4a`) é gerado pelo `vendor-sync` de `adm01-debug/promo-tarefas` e `scripts/check-promo-tarefas.mjs` **reprova** qualquer arquivo editado, criado ou apagado na cópia.

| Arquivo | Situação |
|---|---|
| `components/tasks/list/taskRowCells.tsx` (248) | Exporta `PriorityCell`, `DueCell`, `RemindCell`, `StatusCell`; `TasksListMode.tsx` não os importa (células inline). Órfão **dentro do kit** — reconciliação só por PR no repo do kit + novo `vendor-sync` |
| `hooks/tasks/useMyTasks.ts` (2) | Alias `@deprecated` de `useMyWorkItems` |
| `components/tasks/TasksModule.tsx` | Citado em `docs/COMPLETE_SYSTEM_FEATURES.md:836`, mas nenhuma tela do Zapp monta o módulo de tarefas (tarefas são do sistema dono do kit). Não é órfão a religar aqui |

## Grupo 4 — falso positivo do grafo (infra de teste)

`src/test/setup.ts` e `src/test/global-setup-tz.ts` são carregados por `vitest.config.ts:17-18` (`globalSetup`/`setupFiles`); `src/test/mocks/auth.tsx` e `src/test/volumeControlMocks.ts` são importados por `vi.mock`/testes. Não aparecem como import de produção porque não são código de produção.

## Regra para o próximo agente

1. Antes de religar qualquer um destes, confira o substituto citado — se ele está montado, não religue.
2. Antes de apagar, prove que o substituto cobre **todas** as funções do órfão (item por item, não por nome de arquivo).
3. Em `src/vendor/promo-tarefas/**`, nenhuma edição: a cópia é travada por hash.