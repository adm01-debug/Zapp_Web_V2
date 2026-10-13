Especialista: worker (design) (design-system-zapp)

## O que mudou e por quê
- `src/components/inbox/ai-tools/PeriodFilterSelector.tsx`: o botão "Remover filtro de data" (`aria-label="Remover filtro de data"`) ganhou `inline-flex min-h-11 min-w-11 items-center justify-center` — área de toque mínima de 44×44px (min-11 = 2.75rem = 44px), no lugar do `p-2` sobre um ícone de 14px. É o item 3 do cartão.
- `src/components/inbox/ai-tools/__tests__/a11y-ferramentas-ia.test.tsx`: o teste do botão de remover passou a travar o tamanho mínimo (`expect(limpar.className).toContain('min-h-11')` e `'min-w-11'`), como já se fazia para os atalhos do popover.

## Ponto 1 — branch antiga em cima da base atual
Os 3 commits da branch antiga (`b5f70e4fa5`, `e38907c334`, `e004b388f2`) foram trazidos por `git cherry-pick b5f70e4fa5^..e004b388f2` para esta branch `v2/a11y-ferramentas-ia-refazer1-...`, que parte da `dia/2026-10-13`. Cherry-pick limpo, sem conflito.

## Ponto 2 — item 3: botão de remover filtro com área de toque
Corrigido no componente e provado no teste (acima). O `scale-[0.7]` do gatilho sumiu: `grep -rn "scale-\[0.7\]" src/components/inbox/ai-tools/` não retorna linha; o teste "o popover não é mais reduzido por escala (scale-[0.7] removido)" passa.

## Prova
- vermelho antes: `npx vitest run src/components/inbox/ai-tools/__tests__/a11y-ferramentas-ia.test.tsx` (com a classe antiga `p-2`) → `AssertionError: expected 'shrink-0 rounded-full p-2 text-muted-…' to contain 'min-h-11'`; `Tests 1 failed | 12 passed (13)`
- verde depois: `npx vitest run src/components/inbox/ai-tools/__tests__/a11y-ferramentas-ia.test.tsx src/components/inbox/__tests__/ferramentas-ia.anuncio-estado.test.tsx` → `Test Files 2 passed (2); Tests 19 passed (19)`

Concluí.
