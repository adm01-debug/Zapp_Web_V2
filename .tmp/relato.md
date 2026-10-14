Especialista: Íris (area-front-componentes) — retomada do TL-045 (o pedido original nomeava worker (hooks) em apoio a telas; a retomada veio para iris)

## Como resolvi o motivo do cartão (conflito com a ponta)
- Workspace novo na ponta `dia/2026-10-13` (`338a420d1e`). Fiz o que o cartão manda: `git cherry-pick -n f52dcf81e`.
- Ele CONFLITA, e o conflito mostra a causa: em 11/10 o commit `3a50dd8eab` (TL-006, "MultiplixView em 3 regiões simultâneas") DELETOU `src/components/multiplix/MultiplixComposerDialog.tsx` e fundiu a composição na região 02 de `MultiplixView.tsx`, e reescreveu o `MultiplixMonitor.tsx`. Cherry-pick abortado (`git reset --hard HEAD`, nenhum estado de cherry-pick pendente).
- FAIXA DO PAI: nenhum commit do cartão anterior (`f52dcf81e` / branch `v2/tl-045-26100901258a03`) foi trazido por cherry-pick; o diff deste cartão é só meu (conferido em `git diff --stat 338a420d1e...HEAD`).

## A lacuna no código ATUAL (conferida antes de editar)
- `src/components/multiplix/MultiplixComposerDialog.tsx`: NÃO EXISTE MAIS. O que ele pedia JÁ ESTÁ RESOLVIDO no código atual, dentro de `MultiplixView.tsx`: nome acessível nos campos (`aria-label="Nome do disparo"` linha 721; `aria-label="Mensagem"` linha 731), nomes nos filtros (Público 488, Ramo 514, UF 546) e `aria-live="polite"` no contador (713). Nada a fazer lá — não toquei no arquivo.
- `src/components/multiplix/MultiplixMonitor.tsx`: a lacuna do F86 AINDA EXISTIA em 5 pontos (+1 caminho irmão). É o que este diff fecha.

## O que mudou e por quê (só o MultiplixMonitor.tsx e o teste dele)
- `MultiplixMonitor.tsx`
  1. Título do disparo (`<h2>`, linha ~391): `ref={headingRef} tabIndex={-1}` + efeito que foca o título quando `dispatch?.id` chega → a troca lista↔monitor (a lista é desmontada) não joga mais o foco no `<body>`.
  2. Filtro de status (`<SelectTrigger>`, ~510): `aria-label="Filtrar destinatários por status"` → o leitor de tela anunciava só o valor ("Todos").
  3. Barra de progresso (`<Progress>`, linha 404): `aria-label="Progresso do disparo"` → era o achado do axe (`aria-progressbar-name`).
  4. Contador anunciado: `<span role="status" aria-live="polite" aria-atomic="true" class="sr-only" data-testid="multiplix-progresso-live">` (linhas 408–416) com o MESMO texto que a tela mostra (%, processados, falhas, restantes) → os números mudam sozinhos por realtime sem ninguém tocar na tela.
  5. Lista de destinatários (linhas 532–536): `role="region" aria-label="Lista de destinatários" tabIndex={0}`; a lista de retornos (linha 138, mesmo `overflow-auto`): `role="region" aria-label="Lista de retornos" tabIndex={0}` → rolagem que o teclado não alcançava.
  6. `animate-pulse` → `motion-safe:animate-pulse` no "Enviando agora…" (regra permanente de reduced motion).
- `src/components/multiplix/__tests__/MultiplixMonitor.a11y.test.tsx` (novo): 9 testes que renderizam o componente REAL (Radix de verdade; só o canal de realtime e os hooks de dados são mockados, como no vizinho `MultiplixMonitor.recipients.test.tsx`).

## Caminhos do mesmo defeito (git grep em src/components/multiplix)
- `animate-pulse` sem `motion-safe:` → 0 restantes.
- `<SelectTrigger>` sem `aria-label` → 0 restantes.
- `<Progress>` sem `aria-label` → 0 restantes.
- `overflow-auto` sem foco próprio → 0 restantes (eram 2; ambos viraram região focável).

## Prova
- vermelho antes: `git show 338a420d1e:src/components/multiplix/MultiplixMonitor.tsx > src/components/multiplix/MultiplixMonitor.tsx && npx vitest run src/components/multiplix/__tests__/MultiplixMonitor.a11y.test.tsx` → `Tests 9 failed (9)`, com `Error: expect(received).toHaveNoViolations(expected)` / `"ARIA progressbar nodes must have an accessible name (aria-progressbar-name)"`.
- verde depois: `npx vitest run src/components/multiplix/__tests__/MultiplixMonitor.a11y.test.tsx` → `Test Files 1 passed (1); Tests 9 passed (9)`.
- sem regressão na pasta: `npx vitest run src/components/multiplix` → `Test Files 15 passed (15); Tests 68 passed (68)`.
- axe: 0 violações no documento (a regra `region` fica desligada como nos vizinhos, porque o monitor é renderizado fora de um landmark de página no teste; a varredura do axe é a mesma que cobre contraste — `color-contrast` roda e passa).

## Aviso do fechar (checagem automática)
- O `hermes-tarefa-fechar` avisou "MOVIMENTO: animação sem motion-safe" apontando o ARQUIVO DE TESTE. Não procede como animação: era a string de um seletor de teste. Mesmo assim tirei a string do teste (`[class*="animate-"]` no lugar de citar a classe) para o aviso não repetir; a asserção é a mesma (toda classe do DOM com `animate-` tem de trazer `motion-safe:`) e o teste continua verde (9/9).

## O que NÃO fiz e por quê
- Não toquei `MultiplixView.tsx`: a lacuna do composer já está resolvida lá (linhas 713/721/731), conforme a conferência acima.
- Sem DDL, Edge Function, migration ou dependência nova.
