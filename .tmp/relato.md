Especialista: worker (telas) (area-front-componentes)

CARTÃO: SL-103 — Initial JS <= 300 KB (ponta dia/2026-10-08)

RESULTADO: a lacuna NÃO fecha dentro dos arquivos que o cartão permite. Feita a
correção mínima que o cartão nomeia (skip-link.tsx, `candidato mais fácil`), com
teste vermelho→verde, e medida a prova de que ela — sozinha — não move o número.
O resto do caminho é o "esforço G" do inventário e muda comportamento
(transições de rota, primitivos usados pelo ErrorBoundary) + decisão de chunking:
é de outro nível, não de worker. Segue o bloqueio com esta prova.

MEDIÇÃO DA PONTA (workspace do cartão, base dia/2026-10-08)
  $ bun run build && node scripts/ci/bundle-budget.mjs
  JS inicial:  342,6 KB gzip (13 chunks)   budget 341 KB  -> FALHA (gate VERMELHO)
  vendor-ui 107,5 KB · vendor-core 79,4 · index 68,3 · vendor-data 61,5 · vendor-utils 13,5
O doc de 03/10 mediu 337,8 KB: a ponta de hoje está 4,8 KB PIOR e já fora do teto.

PREMISSA DO CARTÃO (e do doc 03/10) NÃO SE CONFIRMA NA PONTA
O doc diz que navegação (`SidebarNavGroup.tsx`) e template de página
(`PageTemplate.tsx`) puxam o framer-motion para o first paint. Escrevi um
caminhador do fecho ESTÁTICO a partir de src/main.tsx (.tmp/closure-check.mjs,
import dinâmico ignorado): os dois arquivos NÃO estão no fecho estático (vivem em
chunks lazy de rota). Os importadores estáticos reais são só estes 5:
  src/components/ui/skip-link.tsx            (importado por src/App.tsx)
  src/components/ui/button.tsx               (importado por ErrorBoundary + HighContrastToggle)
  src/components/ui/card.tsx                 (idem)
  src/components/ui/accessible-toast.tsx     (importado por src/providers/AppProviders.tsx)
  src/components/transitions/RouteTransition.tsx (AnimatePresence mode="wait")
(`src/components/transitions/transitionVariants.ts` só faz `import type` → 0 byte de runtime.)

QUANTO PESA O framer-motion E QUAL É O TETO (medido, não estimado)
Experimento do próprio doc, refeito na ponta (grupo `vendor-motion` prioridade 85
em vite.config.ts, revertido depois):
  $ bun run build && node scripts/ci/bundle-budget.mjs
  vendor-motion = 43,0 KB gzip · JS inicial = 343,0 KB (14 chunks) -> pior 0,4 KB
Ou seja: mesmo tirando TODO importador estático, o initial cai no máximo 43,0 KB
  -> 343,0 − 43,0 = 300,0 KB: a meta de 300 KB fica com margem ZERO (e só se, além
dos 5 arquivos, o framer-motion sair do chunk vendor-ui, que é carregado no first
paint pelos primitivos do Radix — grupo em vite.config.ts linha 94).

O QUE FIZ (correção mínima, arquivo nomeado no cartão, NA MINHA ÁREA)
  M src/components/ui/skip-link.tsx (5+/13−)
    O aviso "Pressione Tab" era `motion.div` + `AnimatePresence` (initial opacity 0
    → animado por JS). Virou `div` com a animação que o projeto já tem
    (`motion-safe:animate-slide-down`), então o framer-motion sai do grafo inicial
    por este arquivo e o aviso passa a estar visível no PRIMEIRO QUADRO.
  A src/components/ui/__tests__/skip-link.test.tsx (novo, 5 testes)
PROVA VERMELHO→VERDE (componente real, evento real):
  $ git show HEAD:src/components/ui/skip-link.tsx > src/components/ui/skip-link.tsx
  $ npx vitest run src/components/ui/__tests__/skip-link.test.tsx
    -> 2 failed | 3 passed   (o aviso monta com `style="opacity: 0"` e não está visível)
  $ cp .tmp/skip-link.novo.tsx src/components/ui/skip-link.tsx && npx vitest run ...
    -> 5 passed
EFEITO NO BUNDLE: nenhum por enquanto — prova de que o caminho mínimo não fecha a lacuna
  $ bun run build && node scripts/ci/bundle-budget.mjs
    JS inicial: 342,6 KB (13 chunks) — IDÊNTICO ao de antes da correção.

O QUE FALTA (para o cartão ir a complexo/senior, não a worker)
1. Reescrever as animações de `button.tsx`, `card.tsx` (primitivos usados pelo
   ErrorBoundary) e `accessible-toast.tsx` sem framer-motion.
2. `RouteTransition.tsx`: `AnimatePresence mode="wait"` faz a animação de SAÍDA da
   rota — não existe equivalente só-CSS; é mudança de comportamento que precisa de
   teste por componente (o próprio doc 03/10 diz "não é correção mecânica").
3. Decisão de chunking em `vite.config.ts` (linha 94): tirar `framer-motion` do
   grupo `vendor-ui`, senão ele continua baixado no first paint junto do Radix.
4. Só com 1+2+3 o initial chega a ~300,0 KB — margem zero; e o teto de 341 KB de
   hoje pede, separadamente, pelo menos 1,6 KB.

VERIFICAÇÃO
  $ zapp-verify . --rapido
  OK db_guard · OK tipos · OK lint · OK migrations · VERIFY: VERDE (banco não
  verificado: sem nome de conjunto)  [log: ~/.local/state/zapp-verify/7f171fc3c0c7]
  $ git diff --stat (da correção): src/components/ui/skip-link.tsx 5+/13− + o teste novo.

LIMITAÇÃO CONHECIDA DA CORREÇÃO: o aviso perde a animação de SAÍDA (o
AnimatePresence desmontava com fade/y). A entrada e o auto-ocultar de 3 s seguem
iguais; sob `prefers-reduced-motion` o CSS global já zera a animação.

COMMIT: 829d10911 (perf(bundle): tira o framer-motion do skip-link (SL-103))
BRANCH: v2/sl-103-performance-initial-js-300kb-26100819357321 (base dia/2026-10-08)
