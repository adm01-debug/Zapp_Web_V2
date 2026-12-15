# Orfaos "vale ligar" — conferencia contra a main (2026-12-13)

Fonte: `docs/audits/mapa-branches-importadas-2026-10-27.md`, secao
"Codigo pronto na main que nenhuma tela usa", tabela "vale ligar".

O mapa listou 16 grupos como pendentes em 2026-10-27. Conferi cada um linha a
linha contra a `main` de hoje: **11 ja estao ligados/entregues**, **1 e
obsoleto por decisao do dono**, **2 foram ligados nesta rodada** e **2 seguem
parciais com motivo declarado**. Nenhum item ficou sem veredito.

Regra de leitura desta tabela, para nao refazer trabalho: so trate um item como
pendente se a coluna Estado disser PARCIAL ou NAO IMPLEMENTADO.

| Item | Estado | Evidencia |
| --- | --- | --- |
| Selos "fora do horario" e diagnostico da IA | IMPLEMENTADO | O mapa de outubro apontava o selo como orfao; ele existe e esta ligado: `src/components/inbox/BusinessHoursBadge.tsx` renderiza Aberto/Fechado com tooltip (Sun/Clock, `text-3xs`), e o cabecalho do contato o monta em `src/components/inbox/contact-details/ContactHeaderSection.tsx:265` (`<BusinessHoursBadge connectionId={conversation?.contact?.whatsapp_connection_id} />`). O hook `useBusinessHoursCheck` (`src/hooks/business/useBusinessHoursCheck.ts`) trata os tres estados: `true` aberto, `false` fechado, `null` sem configuracao para o dia (nunca "Aberto" por omissao) e lanca em erro de leitura em vez de fingir ausencia de dado. Nada a criar. |
| Indicador de sentimento (emoji) | IMPLEMENTADO | `ContactHeaderSection.tsx:257-266` chip `data-testid="contact-sentiment-chip"`; `SentimentEmoji` em uso em `src/components/inbox/tabs/ai-tools/HistoryTab.tsx:7`. |
| Engajamento real do contato | ENTREGUE (PR #3916) | `ContactHeaderSection` passa a calcular pelo `useContactStats` em vez do 50 fixo; formula em `src/lib/engagementScore.ts:24-44`. Registro: `engajamento-real-do-contato-orfaos.md`. |
| Sugestoes de resposta da IA no compositor | IMPLEMENTADO (PR #3913) | `GhostText` com 16 consumidores fora do proprio arquivo. |
| Ranking de atendentes por satisfacao | IMPLEMENTADO | `SatisfactionAgentRanking` renderizado em `SatisfactionMetrics.tsx:10,339`. |
| Gerenciar grupo interno + transferir dono | IMPLEMENTADO | `TeamChatPanel.tsx:136` liga `onRenameGroup`/`onLeaveGroup`; `:255-265` monta o `GroupManagementDialog` (renomear, remover, papel de membro). |
| Estatisticas da conversa interna | IMPLEMENTADO | `TeamChatPanel.tsx:167` `<ParticipantStatsGraph>`; `TeamPerformancePanel` tem 2 usos. |
| "Esta digitando" e "online" no team chat | IMPLEMENTADO | `teamPresence.ts` consumido em `TeamMemberProfileHeader.tsx:13` e `TeamMemberDetails.tsx:18`. |
| Arquivos da equipe | IMPLEMENTADO | `TeamChatPanel.tsx:171` `{s.showFiles && <TeamFilesPanel />}`. |
| Contatos v2: ficha sem campos vazios + dados do Singu | IMPLEMENTADO | `contactDisplay.ts:73` normaliza vazio/`'null'` em `null` e a tela omite a linha; aba "Perfil Singu" em `ContactDetailPanel.tsx:33,208,213` com `SinguProfileTile` e `@/lib/singuLabels`. Teste: `ContactDetailPanel.redesign.test.tsx`. |
| Links de pagamento | OBSOLETO | Removido por decisao do dono em 2026-11-03: `supabase/migrations/20261103201500_remove_pagamentos_e_special_agent.sql` derruba `payment_links` e `contact_purchases`. Nao recriar. |
| Detalhe e resgate de conquista | IMPLEMENTADO | `AchievementDetailDialog` em `AchievementsPanel.tsx:17,181`, renderizado por `AchievementsSystem.tsx:76`, chamado em `src/pages/ViewRouter.tsx:110`. |
| Ajuda do Talk X: mais vistos | ENTREGUE (PR #3934) | `src/components/talkx/TalkXHelp.tsx:2,49` com RPC `talkx_help_top_topics` e erro inline em `:51`. |
| Checkbox redondo de tarefa | LIGADO NESTA RODADA | `WorkItemCard.tsx` usava um segundo desenho `rounded-[4px]`; agora renderiza o `TaskCheckbox` compartilhado (`role=checkbox`, alvo de 40px). Ver commit desta PR. |
| Estados dos jobs de IA | LIGADO NESTA RODADA | `src/lib/aiJobs/status.ts` (vocabulario pinado da IA-046) nao era consumido pela tela; a aba "Fila de IA" escrevia rotulos proprios. Agora usa `AI_JOB_STATUS_LABELS`, inclusive `outcome_unknown` = "Resultado incerto — verificar". Contrato: `tests/contracts/ai-jobs-estados-e-durabilidade.contract.test.ts` (28 casos, verde). |
| Motor de ligacoes WhatsApp (MeowCaller) | PARCIAL POR DESENHO | `src/lib/calls/WhatsAppCallEngine.ts` e declarado como etapa E005 do plano das 100 etapas: fixa a fronteira e o teste de contrato *antes* de qualquer motor real. `WhatsAppCallAdapter.dial` lanca `NotSupportedError` de proposito. Implementar o motor exige a infra Evolution GO + meowcaller, que nao vive neste repo. Nao e trabalho descartado. |

## O que isso muda

Dos 16 itens que o mapa dava como pendentes, 15 nao exigem mais trabalho: ou ja
estao na main, ou sao obsoletos, ou foram fechados aqui. Resta um, de infra
externa:

1. motor de ligacoes (MeowCaller): depende de Evolution GO + meowcaller, nao
   de codigo deste repo — contrato E005 mantido por desenho.

## Verificacao

- `src/vendor/promo-tarefas`: 199 falhas antes e 199 depois — lista identica a
  `origin/main` (`/tmp/main-base`), provando que a troca de checkbox nao
  introduziu nenhuma falha. `primitivosCompartilhados.test.tsx` 29/29.
- `AiJobsPanel.test.tsx`: 7 falhas na main, 6 na branch (a que olhava o rotulo
  passou a passar). Nenhuma nova.
- `tests/contracts/ai-jobs-estados-e-durabilidade.contract.test.ts` + 
  `src/lib/aiJobs`: 28/28.
- `tsc -b --force`: 0 erros.

## Varredura de orfaos na main de hoje (nao confiar no mapa de outubro)

O mapa de 2026-10-27 dizia 116 arquivos em 69 grupos. Recalculei o mapa de
imports na `main` deste mes: sobram **19 arquivos sem nenhum importador** (de
2.114 arquivos em `src/`, sem contar testes). A queda mostra que a maior parte
ja foi ligada ou apagada.

| Arquivo | Veredito | Motivo |
| --- | --- | --- |
| `src/components/inbox/AIToolsPopover.tsx` | DUPLICATA MORTA | Embrulha `ObjectionDetector` + `UniversityHelp` num popover; os dois ja estao ligados em `tabs/AiTab.tsx:18,19,184,194` e em `chat/ChatToolPanels.tsx:9`. Nao religar. |
| `src/components/dashboard/MetricComponents.tsx` | BARREL MORTO | So re-exporta de `dashboard/metrics/`. |
| `src/components/a11y/KeyboardNavigation.tsx` | BARREL MORTO | Re-exporta `a11yHooks` e `a11yComponents`; quem consome importa direto. |
| `src/hooks/team-chat/useTeamPresence.ts` | DUPLICATA MORTA | O `teamPresence.ts` e quem esta ligado (ver tabela acima). |
| `src/vendor/promo-tarefas/components/tasks/list/taskRowCells.tsx` | DUPLICATA MORTA | As etapas 056/057/059/060 ("quatro celulas da direita") fecharam dentro do card, com `PriorityChip`/`DueChip`/`RemindChip` (`WorkItemCard.tsx:98,100,220`). Estas celulas sao a tentativa anterior, sem nenhum teste. |
| `src/vendor/promo-tarefas/hooks/tasks/useMyTasks.ts` | MORTO DECLARADO | O proprio arquivo diz `@deprecated — use useMyWorkItems`. |
| `src/hooks/ui/usePrefetchOnHover.ts` | OTIMIZACAO MORTA | Prefetch por hover; ninguem chama. Sem efeito de negocio. |
| `src/components/effects/ParallaxContainer.tsx` | DECORATIVO MORTO | Efeito visual, sem funcao de produto. |
| `src/components/effects/ScrollEffects.tsx` | DECORATIVO MORTO | Idem. |
| `src/components/ui/empty-states.tsx` | BIBLIOTECA SEM USO | `EmptyState`, `InboxEmptyState`, `ContactsEmptyState`, `DashboardEmptyState` e mais 4. As telas montam o proprio vazio (ou usam `TalkXEmptyState`). Nao e funcionalidade perdida: e peca pronta. |
| `src/components/SearchInput.tsx` | BIBLIOTECA SEM USO | Campo de busca generico; as telas usam os seus. |
| `src/lib/a11y.ts` | BIBLIOTECA SEM USO | `announceStatus`/`announceAlert`; o anuncio acontece pelas live regions do `AppShell`. |
| `src/components/cognitive/ProgressiveDisclosure.tsx` | BIBLIOTECA SEM USO | `ExpandableSection`, `ShowMore`, `ContextualTooltip`, `DisclosureProvider`. |
| `src/i18n/team-chat.ts` | PARCIAL (refatoracao) | Catalogo PT-BR do team chat (E96) escrito e nao consumido: o modulo usa texto direto. Ligar e refatorar a tela inteira, nao feature. |
| `src/components/inbox/chat/dialogKeys.ts` | PARCIAL (refatoracao) | Fonte unica das chaves dos dialogos do painel, nao adotada por `ChatPanel`/`ChatDialogs`. Mesma natureza. |
| `src/main.tsx` | ENTRADA | Carregado pelo `index.html`. |
| `src/test/setup.ts`, `src/test/global-setup-tz.ts`, `src/test/volumeControlMocks.ts` | INFRA DE TESTE | Carregados pela config do vitest. |

Nenhum destes foi apagado: a regra e nao perder trabalho. Os 12 primeiros sao
"nao religar"; os 2 marcados PARCIAL sao refatoracao com valor de manutencao, e
os 4 ultimos sao entrada/configuracao.
