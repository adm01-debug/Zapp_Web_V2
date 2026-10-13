Especialista: iris

## O que mudou e por quê
- src/components/dashboard/DashboardFilters.tsx: selo de filtros ativos — botão com nome acessível "Limpar filtros (N ativos)" que mostra quantos filtros estão aplicados e zera tudo em um clique, voltando ao recorte padrão (`getDefaultFilters()`: "hoje" no fuso do app, fila e agente nulos). Conta período diferente de "hoje" + fila + agente; fila/agente só contam quando o filtro de time é exibido (`showTeamFilters`), pois para agent/special_agent ele não aparece e não há o que limpar.
- src/components/dashboard/GoalsConfigDialog.tsx: validação das metas — taxa de resolução entre 0% e 100% e alvos crescentes com o período (semanal >= diária, mensal >= semanal). Mensagem em pt-BR junto do cartão da meta (`role="alert"`), `max` e `aria-invalid` nos campos, Salvar bloqueado enquanto houver meta incoerente.
- Testes: src/components/dashboard/__tests__/DashboardFilters.limpar.test.tsx e src/components/dashboard/__tests__/GoalsConfigDialog.metas.test.tsx — renderizam os componentes REAIS; apenas os hooks de fila/agente e o cliente supabase são mockados, para fornecer dado.

Sobre o caminho do GoalsConfigDialog: o cartão cita `src/components/dashboard/goals/GoalsConfigDialog.tsx`, que não existe no repositório; o arquivo real do mesmo componente é `src/components/dashboard/GoalsConfigDialog.tsx` (o diretório `goals/` só tem GoalsRail/GoalsTable/goalsStatus) e foi indispensável tocar o real, onde mora a validação pedida no "O QUE FAZER".

## Prova
- verificação do cartão: `zapp-verify . --rapido` → `OK db_guard 1s / OK tipos 335s / OK lint 6s / OK migrations 1s` / `VERIFY: VERDE SEM BANCO (343s)`; `EXIT=0`. O cartão não pede migration e nenhum banco foi alterado.
- vermelho antes: `npx vitest run src/components/dashboard/__tests__/DashboardFilters.limpar.test.tsx src/components/dashboard/__tests__/GoalsConfigDialog.metas.test.tsx` com as duas fontes na versão da base (`git show HEAD:<arquivo>`) → `Test Files  2 failed (2)` / `Tests  6 failed | 3 passed (9)`
- verde depois: `npx vitest run src/components/dashboard/__tests__/DashboardFilters.limpar.test.tsx src/components/dashboard/__tests__/GoalsConfigDialog.metas.test.tsx` → `Test Files 2 passed (2); Tests 9 passed (9)`
- regressão: `npx vitest run src/components/dashboard/__tests__/DashboardFilters.limpar.test.tsx src/components/dashboard/__tests__/GoalsConfigDialog.metas.test.tsx src/components/dashboard/__tests__/GoalsConfigDialog.test.tsx src/components/dashboard/__tests__/DashboardFilters.a11y.test.tsx` → `Test Files 4 passed (4); Tests 13 passed (13)` (os testes #429 e N-049 seguem verdes)

## O que NÃO fiz e por quê
- Sem migration: a regra é validação de formulário; o banco não decide esses valores (o UNIQUE(profile_id, goal_type) já existe).
- Não mexi em `useDashboardUrlFilters`: limpar passa pelo `onFiltersChange` que o DashboardView já usa (`setFilters`), que apaga `queue`/`agent` e volta `period=today` na URL.
- Nada novo que exporte, baixe, copie ou imprima dado; nenhuma dependência nova.
