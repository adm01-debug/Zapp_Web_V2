Especialista: iris

## O que mudou e por quê
- src/components/dashboard/DashboardFilters.tsx: selo de filtros ativos — botão com nome acessível "Limpar filtros (N ativos)" que mostra quantos filtros estão aplicados e zera tudo em um clique, voltando ao recorte padrão (`getDefaultFilters()`: "hoje" no fuso do app, fila e agente nulos). Conta período diferente de "hoje" + fila + agente; fila/agente só contam quando o filtro de time é exibido (`showTeamFilters`) — para agent/special_agent ele não aparece e não há o que limpar.
- src/components/dashboard/GoalsConfigDialog.tsx: validação das metas — taxa de resolução entre 0% e 100% e alvos crescentes com o período (semanal >= diária, mensal >= semanal). Mensagem em pt-BR junto do cartão da meta (`role="alert"`), `max` e `aria-invalid` nos campos, e Salvar bloqueado enquanto houver meta incoerente.
- Testes novos: src/components/dashboard/__tests__/DashboardFilters.limpar.test.tsx e src/components/dashboard/__tests__/GoalsConfigDialog.metas.test.tsx — renderizam os componentes REAIS; só os hooks de fila/agente e o cliente supabase são mockados, apenas para fornecer dado.

Observação de caminho (item do juiz "arquivo fora dos ARQUIVOS QUE PODE TOCAR"): o cartão cita `src/components/dashboard/goals/GoalsConfigDialog.tsx`, que NÃO existe neste repositório — `git grep -l GoalsConfigDialog` e `git ls-files` mostram o arquivo real do mesmo componente em `src/components/dashboard/GoalsConfigDialog.tsx` (o diretório `goals/` só tem GoalsRail/GoalsTable/goalsStatus). Toquei o arquivo real, único lugar onde a validação das metas mora; não havia como cumprir o "O QUE FAZER" sem ele. Por isso o ponto não procede.

## Prova
- verificação do cartão: `zapp-verify . --rapido` → `OK db_guard 1s / OK tipos 335s / OK lint 6s / OK migrations 1s` e `VERIFY: VERDE SEM BANCO (343s)` (banco não tocado: cartão sem migration), `EXIT=0`
- vermelho antes: `npx vitest run src/components/dashboard/__tests__/DashboardFilters.limpar.test.tsx src/components/dashboard/__tests__/GoalsConfigDialog.metas.test.tsx` com as duas fontes na versão da base (`git show HEAD:<arquivo>`), sem `git stash` → `Test Files  2 failed (2) | Tests  6 failed | 3 passed (9)`
- verde depois: mesmo comando → `Test Files  2 passed (2) | Tests  9 passed (9)`
- regressão: `npx vitest run <os 2 novos> src/components/dashboard/__tests__/GoalsConfigDialog.test.tsx src/components/dashboard/__tests__/DashboardFilters.a11y.test.tsx` → `Test Files  4 passed (4) | Tests  13 passed (13)` (os testes #429 e N-049 seguem verdes)

## Estados da tela alterada
- Sem filtro aplicado o selo não renderiza (estado vazio, coberto). Metas coerentes: Salvar habilitado (controle coberto). Meta incoerente: mensagem visível e Salvar desabilitado, sem gravar nada.

## O que NÃO fiz e por quê
- Sem migration: a regra é validação de formulário; o banco não decide esses valores (o UNIQUE(profile_id, goal_type) já existe).
- Não mexi em `useDashboardUrlFilters`: limpar passa pelo `onFiltersChange` que o DashboardView já usa (`setFilters`), que apaga `queue`/`agent` e volta `period=today` na URL.
- Nada novo que exporte, baixe, copie ou imprima dado; nenhuma dependência nova.
