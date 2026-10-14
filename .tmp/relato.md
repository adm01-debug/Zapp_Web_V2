Especialista: Íris (area-front-componentes)

FAIXA DO PAI: commits 1ce045f86, 637882ee6 e 763807749 — são a reaplicação (cherry-pick) do trabalho anterior do MESMO cartão TL-177 (branch v2/t-0091315a-26101012249c1b, commit cc17859d1, e o commit 5ec3fbaaf/v2/t-bd501a84-2610090522c8c1 citados no corpo). Não são de outro cartão; entraram por cherry-pick porque o corpo do cartão pede a reaplicação controlada com resolução de conflito.

## O que mudou e por quê
- src/components/talkx/TalkXView.tsx: as onze telas do módulo deixaram de ser importadas de uma vez (import estático) e passaram a `lazyWithRetry(() => import('./TalkX…'))`, cada ponto de render com `<Suspense>` e o esqueleto do kit. É a correção X194 do cartão (carga sob demanda de cada aba). Na reaplicação preservei, do HEAD atual, o que a versão antiga não tinha: as chamadas `writeScreenRoute(...)`, o `SectionErrorBoundary` do Monitor ao vivo e do Analytics, e as props novas de `TalkXSegments` (`segmentIds`) e `TalkXTemplates` (`onOpenMonitor`) — nenhuma delas foi removida.
- src/components/talkx/__tests__/TalkXView.carregamento.test.tsx: teste novo que prova que importar o TalkXView não busca tela de nenhuma aba e que cada aba busca a sua só quando abre. Tem contador no factory de CADA tela lazy — Analytics, Segmentos, Templates, Ajuda, Construtor (wizard), Monitor ao vivo, Agendada, Em andamento, Supressão e Configurações (eram 4; ponto do juiz abaixo resolvido).
- src/components/talkx/__tests__/TalkXView.route.test.tsx: uma asserção trocada de `getByTestId('settings')` para `await findByTestId('settings')` — com a tela atrás de chunk a espera é assíncrona; não afrouxa, só espera o chunk resolver.
- docs/talkx/v4/DESEMPENHO.md: documento de desempenho do módulo (7 seções) com os números medidos do orçamento de bundle.

## Prova
- vermelho antes: `npx vitest run src/components/talkx/__tests__/TalkXView.carregamento.test.tsx` com o TalkXView SEM a mudança (versão da base) → `Tests 3 failed | 1 passed (4)` (ex.: `expect(buscas).toEqual(buscasNoImport)` falha — as telas já vinham no import estático).
- verde depois: `npx vitest run src/components/talkx/__tests__/TalkXView.carregamento.test.tsx src/components/talkx/__tests__/TalkXView.route.test.tsx` → `Test Files 2 passed (2); Tests 29 passed (29)`.
- typecheck do arquivo alterado: `tsc -p .tmp/tsconfig.iris.json --noEmit` (TalkXView.tsx + vite-env) → `RC=0`, zero diagnóstico no TalkXView.
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (142s)`; `OK tipos`, `OK lint`, `OK db_guard`, `OK migrations`.

## Ponto do juiz (Critério 3)
- Ponto 1: o teste contava buscas só de analytics, segments, templates e help; Construtor, Monitor, Agendada, Em andamento, Supressão e Configurações não tinham contador. Procede — estendi o teste: agora cada tela lazy tem contador (`wizard`, `monitor`, `scheduled`, `running`, `suppression`, `settings`) e as asserções usam `toEqual(...)` sobre o objeto inteiro (prova que nenhuma outra tela é buscada ao abrir uma aba). Prova no commit `test(talk-x): cobre todas as telas lazy no teste de carga sob demanda`.

## O que NÃO fiz e por quê
- Não reescrevi os números do DESEMPENHO.md: são do chunk medido pelo trabalho anterior e o cartão pede para reaplicar, não para remedir.
- A primeira tentativa de `zapp-verify` deu vermelho em `tipos` por OOM/`Killed 137` (máquina com load ~70, sem memória), não por erro de tipo; com o cache incremental semeado a mesma verificação passou (tipos OK).
- Não toquei em arquivo fora dos 4 permitidos pelo cartão.
