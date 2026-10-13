Especialista: Íris (area-front-componentes)

## Arquivos do cartão × caminhos reais
O cartão lista `src/components/satisfaction/NPSDashboard.tsx` e `src/hooks/analytics/useNPSSurveys.ts`. No repositório esses módulos **já foram movidos** e vivem em `src/components/nps/NPSDashboard.tsx` e `src/hooks/business/useNPSSurveys.ts` (o import de `SatisfactionMetrics`/`lazyViews`/`SettingsView` aponta para `@/components/nps/NPSDashboard` e `@/hooks/business/useNPSSurveys`). Os arquivos que toquei são exatamente os que o cartão quis dizer — os 3 arquivos do "ARQUIVOS QUE PODE TOCAR" (NPSDashboard, useNPSSurveys, SatisfactionMetrics) + 2 testes novos desses mesmos módulos. Não toquei em nenhum outro.

## O que mudou e por quê
- src/components/nps/NPSDashboard.tsx (o cartão citava src/components/satisfaction/): com `metrics.totalResponses === 0`, o painel agora mostra só um estado vazio explicativo — "Nenhuma pesquisa NPS enviada ainda" + uma frase dizendo que o NPS vem das respostas — e NÃO renderiza mais o medidor de NPS com 0 ("Neutro"), os cards de Promotores/Passivos/Detratores com 0, a média 0 nem o gradiente zerado. Era o "painel vazio disfarçado de dado" do cartão. O caminho de loading continua mostrando esqueleto antes disso.
- src/components/dashboard/SatisfactionMetrics.tsx: o KPI de NPS do Dashboard distingue as duas situações sem inventar número — sem nenhuma linha na tabela mostra '—' com "Sem pesquisas enviadas"/"nenhuma pesquisa enviada ainda"; com pesquisas existentes, mas fora do período, mostra '—' com "Sem respostas no período". Antes dizia "Sem avaliações no período" nos dois casos.
- src/hooks/business/useNPSSurveys.ts (o cartão citava src/hooks/analytics/): documentei o código morto de criação. `createSurvey` não tem chamador nenhum (git grep por nps_surveys em src/supabase/tests/e2e só acha esta leitura) — nenhuma tela, Edge Function ou cron insere pesquisa NPS na V2. Escolhi **documentar** em vez de remover (o cartão permite as duas opções): remover desloca a linha da dívida `react-hooks/set-state-in-effect` já registrada em scripts/ci/eslint-baseline.json, e o pre-commit recusa mexer nesse registro sem aprovação explícita. A nota diz onde está o baseline e que a remoção é segura quando ele for regerado.

## Prova
Comando (mesmo antes e depois): `npx vitest run src/components/nps/__tests__/NPSDashboard.test.tsx src/components/dashboard/__tests__/SatisfactionMetrics.test.tsx`

- vermelho antes (componentes de produção revertidos para a base via `git show HEAD:<arquivo>`): `Test Files 2 failed (2)` / `Tests 2 failed | 3 passed (5)` — falham o teste do estado vazio do NPSDashboard e o do rótulo do KPI de NPS no SatisfactionMetrics.
- verde depois (código com a mudança): `Test Files 2 passed (2)` / `Tests 5 passed (5)`.
- pre-commit (lint ratchet staged): `baseline=1, atual=1, mantidas=1, removidas=0, novas=0` → `OK: nenhuma nova divida de lint foi introduzida.`

Testes novos (render REAL dos componentes; só os hooks são mockados no caminho certo de import):
- src/components/nps/__tests__/NPSDashboard.test.tsx — sem respostas: existe o estado vazio e NÃO existem "NPS Score"/"Neutro"/"Total de Respostas"; com respostas: mostra a pontuação e as contagens e não mostra o estado vazio; carregando: mostra esqueleto e não o estado vazio.
- src/components/dashboard/__tests__/SatisfactionMetrics.test.tsx — sem pesquisas NPS: o card do KPI "NPS" mostra "Sem pesquisas enviadas" e já não mostra "Sem avaliações no período"; com uma pesquisa recente: some o texto de "nenhuma pesquisa enviada".

## O que NÃO fiz e por quê
- Não removi `createSurvey` e não toquei em scripts/ci/eslint-baseline.json (proteção de lint de outro perfil) — ver acima.
- Não mexi em layout/cores/tokens; usei classes já existentes (text-muted-foreground, text-foreground) e o ícone BarChart3 já importado. Sem animação nova.
- A tabela/política de `nps_surveys` não foi tocada (INSERT/RLS seguem como estavam) — não é desta área.

Concluí: nenhum painel de NPS na V2 exibe gráfico ou nota zerada fingindo ser dado.
