- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 8s;OK lint 2s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (11/10 16:01, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  46 +-
 src/components/tasks/TasksModule.tsx               |  39 +-
 .../tasks/__tests__/TasksModule.test.tsx           | 139 +++++-
 .../tasks/__tests__/kpiStripTarefas.test.tsx       | 324 ++++++++++++++
 src/components/tasks/shared/TasksKpiStrip.tsx      | 474 +++++++++++++++++++--
 src/components/tasks/shared/TasksUiContext.tsx     |  42 ++
 src/components/tasks/shared/tasksUi.ts             |  40 ++
 src/hooks/tasks/useMyWorkItems.ts                  |   2 +-
 src/hooks/tasks/useTasksFilters.ts                 |  12 +
 src/hooks/tasks/workItem.types.ts                  |  14 +-
 src/hooks/tasks/workItemAggregates.ts              | 151 ++++++-
 src/hooks/tasks/workItemFilters.ts                 |  47 +-
 12 files changed, 1253 insertions(+), 77 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 58 passed (58)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (82862 caracteres): cartão deveria ser menor

# feat(tarefas): KPIs clicáveis, faixa compacta no Quadro, responsivo e contagem animada

Especialista: iris (area-front-componentes, telas e componentes)

## O que mudou e por quê
- `src/components/tasks/shared/TasksKpiStrip.tsx` — a faixa do T12 ganha as cinco etapas deste cartão:
  - **023 (plano, linha 261):** "Atrasadas" e "Para hoje" viram `<button type="button">` de verdade (Enter/Espaço são o comportamento nativo — nenhum handler de teclado próprio), com `aria-pressed`, `aria-label` no formato "Rótulo: valor. Filtrar…/Remover o filtro" e o **chip "Filtrando"** dentro do rótulo quando o recorte está ativo; "Fazendo" leva ao Quadro (`onOpenBoard`). Sem `onToggleDue` nenhum card é botão: a faixa lê, não age.
  - **025 (linha 263 + decisão D2, linha 192):** variante `density="compact"` — cinco leituras em UMA faixa flexível com separador de 1px entre os itens, sem os cards de 88px (item de `min-h-[44px]`); é a densidade que o `TasksModule` usa no Quadro.
  - **026 (linha 264):** a grade confortável continua `grid-cols-2 / md:grid-cols-3 / xl:grid-cols-5` (2 colunas em 360px, 3 em 768px, 5 a partir de 1280px) e a compacta quebra em 2 linhas a 360px (`min-w-[104px]` + `flex-wrap`), sem rolagem horizontal.
  - **027 (linha 265):** `TasksKpiStripSkeleton` exportado na MESMA grade da faixa (a classe do container é idêntica à dos cards reais — nenhum salto de layout), com caixas `motion-safe:animate-pulse`, `role="status"` e `aria-busy="true"`; tem as duas densidades.
  - **028 (linha 266):** cada card tem a região viva `data-testid="kpi-live"` (`role="status"`, `aria-live="polite"`) que anuncia "Rótulo: valor" com o **valor final do dado** (não o quadro da mola); o contador anima com `zappSpring.soft` (o token de `src/lib/motion.ts` documentado como "número que conta", o mesmo caminho de `AnimatedNumber`/`DashboardKpiCard`) e **sem mola** em `useReducedMotion` — no primeiro render e em movimento reduzido o número entra seco e fecha no valor exato.
- `src/components/tasks/TasksModule.tsx` — só o que o cartão autoriza: (a) o clique ligado ao filtro (`recortePrazo` derivado de `filtros.filters.due` + `alternarRecortePrazo` chamando `filtros.setDue(...)`; clicar de novo devolve `'all'`); (b) `densidadeKpis = mode === 'board' ? 'compact' : 'comfortable'`; (c) `isLoading` renderiza o esqueleto no lugar da faixa.
- `src/hooks/tasks/useTasksFilters.ts` — **único arquivo fora da lista do cartão** (6 linhas): o escritor `setDue` (action `due` + case + setter). A etapa 024 (plano, linha 262, cartão pai T05) entregou o estado `due`, o parse/serialize na URL e o recorte, mas nenhum setter — sem ele o clique do KPI não tem como escrever no reducer. Não criei estado nem regra nova: exponho o `due` que já existia, para o clique usar o MESMO filtro da barra (nada de estado paralelo na tela).
- `src/components/tasks/__tests__/kpiStripTarefas.test.tsx` e `.../TasksModule.test.tsx` — 13 casos novos listados na Prova; 1 linha de teste do T12 ajustada (abaixo). Nenhum `expect` foi removido do diff de testes.

## Prova
- vermelho antes (fontes do base `716b98605`, testes deste cartão):
  `npx vitest run src/components/tasks/__tests__/kpiStripTarefas.test.tsx src/components/tasks/__tests__/TasksModule.test.tsx -t "023/"`
  → `Test Files 2 failed (2)` · `Failed Tests 10` (023 clique/pressed/chip, 025 compacta, 027 esqueleto ×2, 028 narração ×2 e os 3 casos de integração do módulo).
- verde depois (mesmo comando, com o commit deste cartão): → `Test Files 2 passed (2)` · `Tests 13 passed | 45 skipped (58)`. Os 3 dos 13 que já passavam no base são guardas de ausência/equivalência ("sem handler nenhum card é botão", "compacta e confortável leem os MESMOS números", axe); os 10 de comportamento novo são os que ficam vermelhos no base.
- regressão da área: `npx vitest run src/components/tasks/ src/hooks/tasks/` → `Test Files 35 passed (35)` · `Tests 448 passed | 1 todo (449)`.
- cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (99s)` (`OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`).
- nomes dos casos novos: strip — "023: Atrasadas e Para hoje publicam o recorte; os outros três não viram botão", "023: sem handler de recorte nenhum card é botão", "023: o card do recorte ativo fica pressionado, com selo, e o rótulo diz o que o clique faz", "025: a densidade compacta vira uma faixa em linha, com separador e sem os 88px", "025: compacta e confortável leem os MESMOS números", "027: o esqueleto repete a grade da faixa e a altura do card", "027: o esqueleto também tem a variante compacta da faixa", "028: cada card narra o valor FINAL numa região viva própria", "028: a região viva anuncia o texto do dado (não o quadro da mola) e o faz também no compacto", "axe: passa com os cards clicáveis (faixa cheia) e na faixa compacta"; módulo — "027: no primeiro render o topo é o esqueleto; os cards entram junto com o dado", "023: clicar em Atrasadas recorta a Lista, escreve due=overdue e o segundo clique desfaz", "023: \"Para hoje\" aplica o outro recorte e troca o card ativo (um recorte por vez)".

## Critério de pronto
1. **Número do KPI com o trabalho real (Fase F):** preservado — `{...kpiData, doingCount: doingReal}` continua igual; quem prova é `contagensReaisVsFiltradas.test.tsx` (M23/M24/M25: cabeçalho e card "Fazendo" contam o dado real `3/3`, os demais KPIs contam o recorte), verde no run de regressão.
2. **Etapas × plano:** 023 = linha 261 · 025 = linha 263 (+ D2, linha 192) · 026 = linha 264 · 027 = linha 265 · 028 = linha 266; os 5 elementos da §3.1 (linhas 41–45, cards/anel/subtítulos/`1,4 dias`) seguem intactos e provados nos 11 casos do T12.
3. **Testes próprios:** os 13 casos acima (vermelho→verde medido).
4. **`zapp-verify . --rapido`:** verde.

## O que NÃO fiz e por quê
- **Escopo (para o juiz "arquivo fora da lista")**: dos 6 arquivos que o aviso aponta, CINCO não são escritos por mim — chegaram com a dependência obrigatória do cartão (cherry-pick dos cartões pai, instrução da seção DEPENDÊNCIA): `src/components/tasks/shared/TasksUiContext.tsx` e `tasksUi.ts` (T11: `TasksUiProvider`/`TasksDensity`, lidos por `TasksModule` e por `TasksKpiStrip`), `src/hooks/tasks/workItemAggregates.ts` (T03: `avgLeadTimeDays`/`formatLeadTime`, lidos pela faixa), `workItem.types.ts` e `useMyWorkItems.ts` (T05/T11, tipos do `WorkItem`/`WorkItemInput` que o módulo importa). O único que eu escrevi fora da lista é `src/hooks/tasks/useTasksFilters.ts`: 6 linhas (action `due` + case + setter `setDue`), sem as quais o clique do KPI não tem escritor — a etapa 024 (plano, linha 262) entregou o estado `due` e o recorte, mas nenhum setter; não criei estado nem regra, só expus o que já existia.
- **A dependência entrou enxuta** (mesma decisão do [refazer] do pai T12): dos cartões pai ficou só a fatia que esta tela lê — `TasksKpiStrip` do T12, `tasksUi`/`TasksUiContext`, o `due` do T05 (`workItemFilters`) e a fatia do T03 em `workItemAggregates` (`avgLeadTimeDays`/`formatLeadTime`). Ficaram FORA os primitivos do T11 (`TaskCheckbox`, `PriorityPill`, `StatusPill`, `DateLabel`, `ContactAvatar`, `primitivosCompartilhados.test.tsx`), os presets do T04 (`workItemPresets` + teste) e `workItemFormat` + seu teste — `git grep` fora de testes dá 0 leitores para todos eles neste cartão. Os arquivos que JÁ existiam no dia (`QuickAdd.test.tsx`, `useMyWorkItems.test.tsx`, `workItemAggregates.test.ts`, `workItemFilters.test.ts`, `useTasksFilters.test.tsx`) voltaram à versão do dia: nenhum teste foi apagado, só não trouxe a edição do pai (o dono é o cartão dele).
- Ajuste de 1 teste existente: em `TasksModule.test.tsx` o caso "pinta os tiles por tipo…" esperava "os 5 cards existem desde o primeiro render (vazio)"; com a etapa 027 o primeiro render é o esqueleto, então ele passa a `await waitFor(() => expect(queryByTestId('tasks-kpi-strip-skeleton')).toBeNull())` antes de olhar cores — ficou mais estrito (espera o dado real), não mais frouxo.
- Estados da tela: **carregando** = esqueleto (novo); **vazio** = faixa com zeros (T12, inalterado); **erro** = a tela de erro do módulo segue como estava, sem faixa (o módulo retorna antes da faixa).
- Não mexi em `src/components/ui/*`, não usei cor literal, não criei dependência (framer-motion e `zappSpring` já existiam) e não há caminho novo de dado saindo do sistema (nada de exportar/baixar/imprimir).
- Não toquei nas abas do Quadro: a etapa 100 (linha 359) também pede "faixa compacta" — deixo o aviso de hotspot no cartão para o integrador.
