Especialista: iris

## O que mudou e por quê
- `src/components/ui/chart.tsx`:
  1. o `data-chart` do `ChartContainer` passou a ser montado com o MESMO saneamento do seletor
     (`chartId = \`chart-${sanitizeCssIdent(id || uniqueId)}\``). Antes só o seletor dentro do
     `<style>` era saneado, então um `id` com aspas deixava `data-chart` e seletor diferentes e os
     custom properties não chegavam ao gráfico.
  2. o `.map` do `ChartStyle` agora calcula `safeKey = sanitizeCssIdent(key)` e
     `safeColor = sanitizeCssValue(color)` e devolve `null` quando qualquer um fica vazio — antes o
     `return color ? …` só olhava a cor de entrada e emitia a declaração inválida `--color-: ;`.
  3. os dois helpers `sanitizeCssIdent`/`sanitizeCssValue` subiram para antes do `ChartContainer`,
     evitando referência a `const` declarado abaixo. A API do `ChartContainer` não mudou.
- `src/components/ui/__tests__/chart.test.tsx`: 3 casos novos (chave vazia, cor vazia, `data-chart`
  sanitizado no DOM). O caso do `data-chart` renderiza o `ChartContainer` real.

## Prova
- vermelho antes: `npx vitest run src/components/ui/__tests__/chart.test.tsx` →
  `Tests  3 failed | 4 passed (7)` — falhavam `omite a declaração quando a chave fica vazia`,
  `omite a declaração quando a cor fica vazia` e `usa no data-chart do DOM o mesmo id sanitizado`
  (esta última: `expected 'chart-c"]}body{color:red}' to be 'chart-cbodycolorred'`; a de cor:
  `--color-a: ;` presente no HTML).
- verde depois: `npx vitest run src/components/ui/__tests__/chart.test.tsx` →
  `Test Files  1 passed (1); Tests  7 passed (7)`.
- `npx tsc --noEmit -p tsconfig.json` → sem erros (sem alteração de API, único consumidor
  `AIStatsWidget` passa sem `id`, cai no `uniqueId` → `sanitizeCssIdent('r0')` = `r0`, igual ao
  `.replace(/:/g,"")` anterior).

## Pontos do revisor (Ponto 1 — completar a tarefa)
- Ponto 1: as declarações vazias (`--color-x: ;`) — chave `;{}` e cor `<>`. Agora `safeKey`/`safeColor`
  vazios devolvem `null` em `src/components/ui/chart.tsx`. Provado por
  `omite a declaração quando a chave fica vazia após a limpeza` e
  `omite a declaração quando a cor fica vazia após a limpeza` → nenhum `--color-x:` no CSS.
- Ponto 2: o seletor precisa casar com o `data-chart`. O `ChartContainer` passou a usar
  `sanitizeCssIdent(id || uniqueId)` no `chartId`. Provado por
  `usa no data-chart do DOM o mesmo id sanitizado do seletor`: com `id='c"]}body{color:red}'` o
  `data-chart` é `chart-cbodycolorred` e o seletor é `[data-chart=chart-cbodycolorred]`.
- Ponto 3: casos novos que provam vermelho→verde — os três acima; a suíte foi de 4 para 7 casos.

## O que NÃO fiz e por quê
- Não exportei os helpers de saneamento: os testes provam pelo `ChartStyle` (já exportado) e pelo
  `ChartContainer` real, sem ampliar a API pública.
- Não mexi na regra de caracteres dos helpers (idêntica à do cabeçalho do próprio arquivo).
