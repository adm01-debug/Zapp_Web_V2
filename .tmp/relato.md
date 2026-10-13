Especialista: worker (telas) — Íris (area-front-componentes)

## O que mudou e por quê
- `src/components/contacts/contactsMotion.ts` (novo): fonte única do movimento do módulo Contatos. Exporta as três durações do modelo (120, 220 e 550 ms, e o mesmo em segundos, que é a unidade do framer-motion), as curvas — `contactsEase.portrait` é o array `[0.2, 0.8, 0.2, 1]` equivalente a `cubic-bezier(.2,.8,.2,1)`, o literal do modelo — as variantes de entrada da ficha (opacity 0→1, y 12→0) e os helpers `contactsDurationsFor`, `contactsCarouselMotion`, `contactsFichaMotion` e `useContactsMotion()`.
- Reuso, sem duplicar: a curva padrão é o token global `zappMotion.ease.standard` de `src/lib/motion.ts` (importado, e o texto CSS é derivado dele), conforme o cartão manda. Nenhum nome de export se repete entre os dois arquivos.
- Critério de pronto: com `prefers-reduced-motion` ligado, TODAS as durações viram 0 (`contactsDurationsFor(true)`), o carrossel não anda (`autoplay: false`, rolagem 0 ms) e a ficha entra no estado final sem animar (`initial: false`, que o framer-motion aplica direto no primeiro paint).
- `src/components/contacts/__tests__/contactsMotion.test.ts` (novo): 13 casos, um por afirmação — durações em ms e em s, curva do retrato (texto e array com os mesmos 4 números), curva padrão reusada do token global, variantes da ficha (início e estado final), transição usando a duração do módulo, e o comportamento reduzido de durações, carrossel e ficha.

## Prova (vermelho antes, verde depois)
- Vermelho antes: `npx vitest run src/components/contacts/__tests__/contactsMotion.test.ts` com a versão ANTERIOR do módulo (a que está em `HEAD~1`, sem os helpers de reduced/carrossel) → `Test Files 1 failed (1)` / `Tests 7 failed | 6 passed (13)`, falhando exatamente os casos 4, 8, 9, 10, 11, 12 e 13.
- Verde depois: mesmo comando com o módulo novo → `Test Files 1 passed (1)` / `Tests 13 passed (13)`.
- Lint: `npx eslint` nos dois arquivos → sem saída (0 problemas) e o ratchet do pre-commit registrou `novas=0`.
- Tipos: `npx tsc --noEmit -p tsconfig.json` → nenhuma saída citando `contactsMotion`.

## Caminhos do mesmo defeito (git grep)
- `git grep -ln "contactsMotion\|contactsDurationsFor\|contactsCarouselMotion" -- src docs` → só os dois arquivos deste cartão. Nenhum outro arquivo em `src/` definia duração ou curva do módulo Contatos; a única outra ocorrência de `cubic-bezier(.2,.8,.2,1)` em `src/` é dentro do meu próprio arquivo (o resto é documentação de design, que é só referência).

## O que NÃO fiz e por quê
- Não alterei nenhum componente do módulo: os ARQUIVOS do cartão são só estes dois, e quem vai consumir o módulo é dos cartões RD-005/RD-006.
- Não toquei em `src/lib/motion.ts` (só reuso), não criei flag nova, dependência nova, nem cor literal, e não criei nada de exportar/importar/imprimir/compartilhar.
