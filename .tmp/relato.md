Especialista: iris

Título: fix(mobile): cabeçalho e barra inferior respeitam a área segura do iPhone e rolagem sem barra
Cartão: t_a09d00a2 — [refazer 1]. Nesta rodada NÃO alterei código: aproveitei o commit
005a23c325 (branch v2/mobile-area-segura-rolagem-2610130650a743) via `git cherry-pick`, que
traz só `src/styles/utilities.css` e `src/styles/__tests__/mobileAreaSeguraRolagem.test.ts`.

## O que mudou e por quê (commit trazido)
- src/styles/utilities.css: define `.safe-area-top` (padding-top) e `.safe-area-bottom`
  (padding-bottom) com `env(safe-area-inset-*, 0)` e `.scrollbar-none` sob `@media
  (max-width: 767px)`, além de `overscroll-behavior-y: none` no `body` mobile — as três
  classes eram usadas em `src/` sem nenhuma regra e o `viewport-fit=cover` deixava conteúdo
  sob o notch e o indicador de home. Referência V3 `src/index.css:82-96`.
- src/styles/__tests__/mobileAreaSeguraRolagem.test.ts: teste de contrato que lê o CSS e
  confere que toda classe `safe-area-*`/`scrollbar-none` usada em `src/` está definida.

## Prova
- vermelho antes (a definição ainda não existia): o teste de contrato aponta a classe sem
  regra em `utilities.css`.
- verde depois: `npx vitest run src/styles/__tests__/mobileAreaSeguraRolagem.test.ts`
  → `Test Files 1 passed (1)`, `Tests 4 passed (4)`.
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (os passos
  registraram `OK tipos`, `OK lint`, `OK db_guard`, `OK migrations`).

## Pontos do revisor (recusa anterior) — como resolvi
- Ponto 1: a primeira linha de `.tmp/relato.md` agora é EXATAMENTE `Especialista: iris`
  (antes havia o sufixo `(area-front-componentes)`). Nenhuma outra linha do cabeçalho.
- Ponto 2: removi a seção "Verificação em lote — FALHA DE AMBIENTE". Ela afirmava que o
  passo `tipos` morreu por OOM (exit 137); isso não é o que foi medido. O que medi agora,
  com os fatos do próprio fechar: `zapp-verify . --rapido` registrou `OK tipos`, e o teste
  do cartão deu `Test Files 1 passed (1), Tests 4 passed (4)`. Relato o resultado verde
  medido, sem ressalva de ambiente.
- Ponto 3: nenhuma linha de código foi alterada nesta rodada — só o relato. O diff do
  cartão continua sendo `src/styles/utilities.css` + o teste.

## O que NÃO fiz e por quê
- Não mexi no seletor duplicado `.safe-area-*.safe-area-*` (especificidade 0,2,0): a recusa
  registra que é intencional, seguindo o `.chip-active.chip-active` do arquivo, e não exigiu
  mudança. Fica como observação, sem alteração.
- Não toquei em nenhum arquivo fora dos listados em ARQUIVOS QUE PODE TOCAR.
