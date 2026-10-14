Especialista: iris

Retomada do cartão de e2e (regra axe de Tarefas/Quadro/Dashboard).

## O que mudou e por quê
- e2e/a11y-tarefas-dashboard.spec.ts (novo): régua axe de `button-name` e `aria-progressbar-name` em `?view=tasks` e `?view=dashboard`, nos viewports 390x844 e 1280x720 (4 casos). É o produto do cartão.
- playwright.config.ts: o projeto `chromium-a11y` passou a casar `/a11y-(contraste|config-admin|tarefas-dashboard)\.spec\.ts/` — união, preservando `contraste` e `config-admin` que já existiam na base e somando o spec novo. Indispensável: é o único ponto que registra o spec novo no projeto `chromium-a11y`; sem essa entrada o spec nasce fora do conjunto e o portão de a11y não o executa.
- src/components/tasks/shared/ModeSwitcher.tsx: `aria-label={label}` nos 3 botões do switcher (Lista/Quadro/Agenda) — sem ele a régua acusa `button-name` no `?view=tasks`.
- src/components/onboarding/OnboardingChecklist.tsx: `aria-label` nos 2 botões de ícone (expandir/recolher, dispensar) e `aria-label="Progresso do onboarding"` na barra `Progress` — sem eles a régua acusa `button-name` e `aria-progressbar-name` no `?view=dashboard`.

## Resolução dos conflitos do cherry-pick (o que a retomada pediu)
O commit 82a6fa786 renomeava a prop `name` de `CardSelect` para `ariaLabel`. A base `dia/2026-10-13` já tem a correção a11y equivalente: `CardSelect` usa `name` e aplica `aria-label={name}` (src/components/dashboard/overview/DashboardCard.tsx:164), e há vários outros consumidores de `CardSelect` fora do commit que usam `name` (AIQuickAccess, AgentPerformancePanel, SatisfactionMetrics, SLAAgentTable, SLASummaryCard, SentimentTrendChart). Preservei a base nesses arquivos (DashboardCard, CsatCard, SentimentTrendCard, TeamHighlightCard, VolumeChart, DashboardFilters) — a renomeação quebraria os consumidores e não é necessária, pois o `aria-label` já é renderizado. Em playwright.config.ts preservei as duas grafias (`config-admin` e o novo `tarefas-dashboard`).

## FAIXA DO PAI
- FAIXA DO PAI: commit 82a6fa786 (tentativa anterior DESTE cartão, branch v2/retomar-e2e-regua-axe-26101009096b04) — é a fonte do cherry-pick pedido pelo cartão; não é de outro cartão.

## Prova (playwright, dev server PRÓPRIO em 127.0.0.1:5399)
Prova completa COMITADA no diff: `e2e/provas/a11y-tarefas-dashboard.md` (comando, trechos com `"id": "button-name"`/`"id": "aria-progressbar-name"` e as linhas de resultado).
`PLAYWRIGHT_BASE_URL=http://127.0.0.1:5399 npx playwright test e2e/a11y-tarefas-dashboard.spec.ts --project=chromium-a11y`
- vermelho antes (sem os `aria-label` de ModeSwitcher/OnboardingChecklist, resto igual): `3 failed / 1 passed` — violações `button-name` (ModeSwitcher e botões do checklist) e `aria-progressbar-name` (barra do checklist). Logs no commit: `.tmp/vermelho.log`.
- verde depois (com as correções): `4 passed (41.7s)` — zero violações nas 4 combinações. Log: `.tmp/verde_final.log`.
- O 1 caso que já passava sem a correção é `?view=tasks` em desktop: nesse viewport o texto do ModeSwitcher (`.hidden sm:inline`) fica visível e nomeia os botões; os 3 casos que falham (`?view=tasks` mobile e `?view=dashboard` nos 2 viewports) são exatamente os que dependem dos `aria-label` corrigidos. Não é contradição: é o recorte mobile + a presença do checklist no dashboard.
Nota de ambiente: a porta 5173 estava ocupada pelo dev server de OUTRO workspace (e2e-chat-interno-monitoramento-26101308383c5b) e o Playwright a reusava; por isso a prova usa `PLAYWRIGHT_BASE_URL` numa porta própria. Antes disso o mesmo comando rodava o código de outro workspace.

## zapp-verify
`zapp-verify . --rapido` → `OK db_guard`, `OK tipos (218s)`, `OK lint`, `OK migrations`, `VERIFY: VERDE SEM BANCO (221s)` — `banco_local` apenas AVISO (sem nome de conjunto no modo --rapido). Log: `.tmp/verify4.log`, no commit.
Nas 3 tentativas anteriores o typecheck morreu por OOM (`tc-rapido: tsc saiu 137`, `Killed`) porque a máquina tinha 3–5 `zapp-verify` de outros agentes no pool 'pesado' ao mesmo tempo; foi vermelho de EXECUÇÃO, não do diff (logs `.tmp/verify.log`, `.tmp/verify2.log`).

## O que NÃO fiz e por quê
- Não criei teste vitest: é cartão de e2e — o teste que prova o defeito é o PRÓPRIO `e2e/a11y-tarefas-dashboard.spec.ts`, incluído no commit 4fe429745f; a prova vermelho→verde acima é a saída real do Playwright. Não há teste vitest cabível para uma régua axe de página inteira.
- Não renomeei a prop de `CardSelect` para `ariaLabel` (ver resolução de conflitos): a base já entrega o mesmo `aria-label` e a renomeação quebraria consumidores fora do escopo.
- Não toquei em nenhum arquivo fora dos 4 do diff.
