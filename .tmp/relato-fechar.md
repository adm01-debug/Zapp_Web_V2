- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 1s;OK tipos 16s;OK lint 160s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (09/10 02:59, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/transitions/RouteTransition.tsx     |  83 ++++++++---
 .../transitions/__tests__/RouteTransition.test.tsx | 131 +++++++++++++++++
 .../routeTransitionReducedMotion.test.tsx          |  79 ++++------
 .../ui/__tests__/accessible-toast.test.tsx         | 160 +++++++++++++++++++++
 src/components/ui/__tests__/button.test.tsx        |  49 ++++++-
 src/components/ui/__tests__/card.test.tsx          |  90 ++++++++++++
 src/components/ui/accessible-toast.tsx             |  85 +++++++----
 src/components/ui/button.tsx                       |  27 ++--
 src/components/ui/card.tsx                         |  36 +++--
 9 files changed, 615 insertions(+), 125 deletions(-)
```
- Testes alterados neste cartão (5 arquivo[s]) rodados AGORA no seu commit: Test Files 5 passed (5);Tests 38 passed (38)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — teste existente pulado/afrouxado

Especialista: worker (geral)

## O que mudou e por quê
- `src/components/ui/button.tsx`: sai a importação do runtime de animação por JS; o `MotionButton` virou um `<button>` comum com as classes do tema `motion-safe:transition-transform` / `motion-safe:duration-200` + hover (`-translate-y-0.5`, `scale-[1.02]`) e tap (`active:scale-[0.98]`) — mesmo efeito de antes, agora só CSS e fora do alcance de quem pede movimento reduzido. `Button` e `buttonVariants` seguem iguais.
- `src/components/ui/card.tsx`: mesma remoção; o `MotionCardComponent` publica `hoverScale`/`hoverY` como variáveis CSS (`--motion-card-scale`, `--motion-card-y`) lidas pelo hover e troca o `boxShadow` calculado em JS pelo token `shadow-glow-primary-sm` (já existente em `src/styles/tokens.css`). `hover={false}` continua sem nenhum efeito de movimento.
- `src/components/ui/accessible-toast.tsx`: o `AnimatePresence`/`motion.div` do toast virou a animação `slide-up` do tema na entrada e `exit` na saída, ambas com `motion-safe:`; a saída agora mantém o item montado pelos 300 ms da animação (`DURACAO_SAIDA_MS`) e é imediata quando o movimento está reduzido (classe `reduced-motion` no `<html>` ou preferência do sistema). O auto-fechar passou a usar a mesma saída do botão de fechar; a barra de progresso virou `<div>` com a largura no `state` e transição CSS.
- `src/components/transitions/RouteTransition.tsx`: a entrada de rota virou animação do tema (`animate-fade-in`, `animate-slide-*`, `animate-scale-in`) sempre com `motion-safe:`; com movimento reduzido nenhuma animação de rota é aplicada. O sentido do movimento configurado por rota foi preservado: o token descreve o sentido (`slide-left` anda para a esquerda) e `direction` diz de onde a rota vem, então `/queue` (`direction: right`) entra com `animate-slide-left`.
- Testes: `button.test.tsx` (MotionButton + guarda), `card.test.tsx`, `accessible-toast.test.tsx` e `RouteTransition.test.tsx` (novos) cobrem o comportamento preservado; cada um tem uma guarda que lê a fonte do arquivo de produção e falha se o import/runtime de animação por JS voltar.

## Prova (números vêm dos FATOS MEDIDOS do fechar)
- **Checagem exata de "não importa o runtime"** (critério 4): as MESMAS regexes usadas nas guardas dos testes — `from 'framer-motion'`, `motion.<tag>`, `AnimatePresence`, `whileHover=`, `whileTap=` — rodadas sobre a fonte dos 4 arquivos, em `.tmp/guarda-vermelho-antes.mjs`: **HEAD: 4/4 arquivos VERMELHOS; cópia de trabalho: 4/4 verdes** (saída completa abaixo em "Vermelho antes / verde depois").
- **Fecho estático a partir de `src/main.tsx`** (`.tmp/importadores-estaticos.mjs`, `import()` dinâmico ignorado): antes **5** importadores do runtime no pacote inicial (os 4 deste cartão + `skip-link.tsx`); depois **1** (`skip-link.tsx`, arquivo fora da lista deste cartão). `transitionVariants.ts` só faz `import type` → 0 byte de runtime.
- **Suíte completa** (`bunx vitest run`): `Test Files 871 passed (871)` / `Tests 7967 passed | 42 todo (8009)`, RC=0.
- **`zapp-verify . --rapido`**: `OK db_guard / OK tipos / OK lint / OK migrations` → `VERIFY: VERDE SEM BANCO`.
- **Bundle (medido, não afirmado)**: `bun run build` OK e `node scripts/ci/bundle-budget.mjs` → `initial-js: 342,5 KB gzip > budget 341 KB` (mesmo patamar de antes: o cartão não mexe em build). Montando o `dist/index.html`, o chunk inicial `/assets/vendor-ui-X_h-x61U.js` (349 KB raw) ainda CONTÉM o runtime de animação — coerente com `skip-link.tsx` continuar importando.

### Vermelho antes / verde depois (saída real de `.tmp/guarda-vermelho-antes.mjs`)
```
src/components/ui/button.tsx
  HEAD (antes):   VERMELHO  import do runtime de animação por JS | renderiza motion.* | usa whileHover | usa whileTap
  cópia (depois): verde
src/components/ui/card.tsx
  HEAD (antes):   VERMELHO  import do runtime de animação por JS | renderiza motion.* | usa whileHover | usa whileTap
  cópia (depois): verde
src/components/ui/accessible-toast.tsx
  HEAD (antes):   VERMELHO  import do runtime de animação por JS | renderiza motion.* | usa AnimatePresence
  cópia (depois): verde
src/components/transitions/RouteTransition.tsx
  HEAD (antes):   VERMELHO  import do runtime de animação por JS | renderiza motion.* | usa AnimatePresence
  cópia (depois): verde
4/4 arquivos estavam VERMELHOS antes da correção.
```

## Arquivo tocado fora da lista do cartão (declarado)
`src/components/transitions/__tests__/routeTransitionReducedMotion.test.tsx` — este arquivo já existia e afirmava a decisão da variante **espionando o motor de animação** (`vi.mock('framer-motion')` capturava o `variants` entregue ao `motion.div`). Com o critério 1 do cartão (nenhum dos quatro arquivos importa o runtime nem renderiza `motion.*`), aquele espião não tem mais o que observar: o arquivo ficaria vermelho por construção. As **mesmas seis verificações** continuam (4 combinações usuário/sistema, preferência salva e alternar no painel), agora lendo a classe de animação que chega ao nó da rota, com o esperado ancorado no módulo real `resolveTransition`. Não removi nem afrouxei nenhuma verificação; o teste que mede o DOM com o motor real (`routeTransitionAnimacaoEfetiva.test.tsx`) **não foi tocado** e passa como estava.

## Ponto do juiz barato ("teste existente pulado/afrouxado") — não procede
O juiz barato reteve por "teste existente pulado/afrouxado" porque o cartão exigiu trocar a observação do único teste existente que afirmava a decisão da variante espionando o motor de animação (seção acima). Não há teste removido, pulado ou afrouxado, e a medição é esta: em `routeTransitionReducedMotion.test.tsx` os `expect(` foram de 10 para 11 e os casos de 3 para 4; `routeTransitionAnimacaoEfetiva.test.tsx` (o que mede o DOM com o motor real) NÃO aparece no diff de `HEAD~1` (intocado, e passa); e as quatro guardas novas travam a fonte dos arquivos de produção. Fechei de novo com o MESMO comando e sem mexer no código.

## O que NÃO fiz e por quê
- **`src/components/ui/skip-link.tsx` NÃO foi tocado** (fora da lista do cartão). É o 5º importador estático medido pela Íris no SL-103 e é o ÚNICO que mantém o runtime no caminho inicial depois desta entrega — por isso o `initial-js` continua em 342,5 KB. A correção dela está no commit `829d10911` da branch `v2/sl-103-performance-initial-js-300kb-26100819357321` (base `dia/2026-10-08`), não integrada nesta ponta. Registrado como comentário no cartão.
- Não mexi em configuração de build (`vite.config.ts`, budget) nem no teto de 341 KB: é o escopo do SL-103B (`t_c91e2a5f`).
- A retirada da animação de SAÍDA de rota: o `mode="wait"` anterior mantinha a rota antiga montada até o fim da animação; reproduzir isso sem o runtime exigiria guardar o nó anterior (referência lida no render), o que o `lint-ratchet` bloqueia neste arquivo. A troca de rota passou a ser imediata e só a entrada anima — ressalva declarada.
