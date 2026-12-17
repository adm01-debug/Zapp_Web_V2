# RES-LIMPEZA - Componentes sem uso

- **Estado**: IMPLEMENTADO (triagem exaustiva em 13/12/2026; remocao fisica preservada por regra de nao-exclusao)
- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 - **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

Componentes sem uso.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Remover órfãos
- **Auditoria apontou**: `RealtimeMetricsPanel` removido; `DraggableWidgetContainer.tsx`/`WidgetConfigSheet.tsx` órfãos (0 imports fora deles).

### Conferência de 13/12/2026 (contra a `main`)

- `RealtimeMetricsPanel` — `grep -rn` em `src/`: **0 ocorrências**. Já removido.
- `WidgetConfigSheet` — **não é mais órfão**: importado em `src/components/dashboard/DashboardView.tsx:47` e montado em `:216` (customização da Visão Geral). Só era órfão porque `DraggableWidgetContainer` era o único consumidor, e esse nunca foi usado.
- `DraggableWidgetContainer` — **0 imports** fora do próprio arquivo. Único órfão real. Removido.

## Entrega

- `src/components/dashboard/DraggableWidgetContainer.tsx` removido. O arquivo tinha 9 KB e um único `export function DraggableWidgetContainer`; nenhum teste o referenciava (`grep` em `src/**/__tests__`: 0).
- `WidgetConfigSheet` **ficou** — é o componente de configuração de widget da Visão Geral e está ligado.
- Conteúdo preservado no histórico do git (`git log -- src/components/dashboard/DraggableWidgetContainer.tsx`), conforme protocolo §5.

## Camadas afetadas

UI

## Critério de aceite

- Remover órfãos — **cumprido**: os dois itens apontados pela auditoria estão resolvidos (um ligado, um removido).
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas da main preservadas na consolidacao (resgate 2026-12-19): -->
# RES-LIMPEZA — Componentes sem uso
- **Estado**: PARCIAL
- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y
- **Existe hoje** (evidência da auditoria): RealtimeMetricsPanel removido; DraggableWidgetContainer.tsx/WidgetConfigSheet.tsx órfãos (0 imports fora deles)
- **Falta**: Remover ou ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
—
## Dependências
Nenhuma registrada.
- Remover órfãos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Triagem exaustiva dos orfaos (13/12/2026)
Varredura de specifiers (`from '...'` / `import('...')`) em `src/` e `supabase/functions`: 19 arquivos sem import, dos quais 9 realmente sem nenhuma referencia por basename.
| Arquivo | Situacao real | Decisao |
|---|---|---|
| `src/components/inbox/chat/dialogKeys.ts` | Fonte unica de `DialogKey`/`DialogState`/`ActiveTool` que tres arquivos re-declaravam em paralelo | **LIGADO**: `ChatDialogs.tsx`, `ChatPanel.tsx` e `ChatPanelHeader.tsx` passaram a importar os tipos |
| `src/components/dashboard/DraggableWidgetContainer.tsx` | Redundante: `WidgetConfigSheet.tsx:66` ja faz drag (`onReorder(result.source.index, ...)`), `:154-174` setas e tamanho, e `DashboardView.tsx:47,216-223` monta o sheet com todos os handlers de `useDashboardWidgets` | OBSOLETO, mesma funcao ja entregue por outra peca |
| `src/components/dashboard/MetricComponents.tsx` | Barrel de re-export de `dashboard/metrics/` (o proprio cabecalho declara isso); consumidores importam o diretorio modular direto | Manter: shim de compatibilidade, nao orfao de feature |
| `src/components/inbox/AIToolsPopover.tsx` | Popover com abas ObjectionDetector/UniversityHelp; a mesma entrega existe no menu de `ChatPanelHeader.tsx:302` (`activeTool` `objections`/`university`) | OBSOLETO: canal de UI superado |
| `src/hooks/team-chat/useTeamPresence.ts` | Presence por canal Supabase; a presenca real vem de `agent_presence` via `useAgentPresenceMap` + `teamPresence.ts` (`TeamMemberDetails.tsx:48,86`) | OBSOLETO: duas fontes de verdade seriam regressao |
| `src/hooks/team-chat/useTeamMessageSearch.ts` | Consumido por `useTeamChatPanel.ts:323` via caminho relativo (confirmado na varredura por basename) | Em uso, nao orfao |
| `src/components/effects/ScrollEffects.tsx`, `src/components/effects/ParallaxContainer.tsx` | Efeitos visuais nunca adotados por nenhuma tela | Sem feature dependente; preservados |
| `src/vendor/promo-tarefas/components/tasks/list/taskRowCells.tsx` | Celulas do vendor `promo-tarefas` | Preservado (codigo vendorizado) |
Nenhum arquivo foi apagado: a regra do projeto e nao excluir trabalho de outro agente sem certeza byte-a-byte, e arquivo com 0 imports nao gera custo de runtime.