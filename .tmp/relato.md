Especialista: iris

## O que mudou e por quê
- src/components/security/RateLimitRealtimeAlerts.tsx: `handleDismiss` agora só esconde o card quando o `update` confirma (`{ error }` checado); em falha mantém o card e mostra `toast.error` — antes escondia local e ignorava o erro, e o alerta "ressuscitava" no polling. O polling passou a usar `useVisiblePolling(fetchAlerts, 15_000)` (uma requisição por vez, pausa com aba oculta/offline) com erro tratado por estado próprio (`loadError`) e botão "Tentar de novo"; o `console.warn` do caminho de erro foi removido. Acessibilidade: `aria-label` no botão X (`Dispensar alerta: <título>`), contêiner com `role="alert"`/`aria-live="polite"`, e contador `+N alertas` / `Mostrar menos` (`aria-expanded`) para além dos 3 visíveis dos 10 carregados.
- src/components/security/SecurityView.tsx: o gate do painel passou de `isAdmin` para `isAdmin || isSupervisor`, alinhado ao `RateLimitDashboard.tsx` (que usa `isAdmin || isSupervisor` do `useUserRole`).
- src/components/security/__tests__/RateLimitRealtimeAlerts.test.tsx (novo): 6 testes sobre o componente REAL (mock só da borda supabase/sonner/som).
- src/components/security/__tests__/SecurityView.supervisor.test.tsx (novo): 3 testes do gate supervisor/admin/sem-papel.

## Prova
- vermelho antes (mutações propositais nas duas correções):
  - `npx vitest run .../RateLimitRealtimeAlerts.test.tsx .../SecurityView.supervisor.test.tsx` → `× falha ao dispensar mantém o card visível e avisa por toast` e `× supervisor vê o painel (paridade com RateLimitDashboard)`; `Tests 2 failed | 7 passed (9)`.
  - mutações revertidas com `patch` (sem `git stash`, que é global entre os worktrees).
- verde depois: `npx vitest run src/components/security/__tests__/RateLimitRealtimeAlerts.test.tsx src/components/security/__tests__/SecurityView.supervisor.test.tsx src/components/security/__tests__/SecurityView.a11y.test.tsx` → `Test Files 3 passed (3); Tests 11 passed (11)`.
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (279s)` (exit 0).
- typecheck do app isolado: `npx tsc -p tsconfig.app.json --noEmit` → exit 0.

## CRITÉRIO DE PRONTO, item a item
1. Falha ao dispensar mantém o card e avisa → teste "falha ao dispensar mantém o card visível e avisa por toast" (update mockado com `{ error }`; card ainda no DOM + `toast.error` chamado). Vermelho antes confirmado acima.
2. Aba oculta não consulta → teste "aba oculta não consulta o servidor" (`document.visibilityState='hidden'`; `supabase.from` nunca chamado). `useVisiblePolling` é o mesmo hook de `useRateLimitLogs`.
3. axe sem violações → teste "não tem violação de acessibilidade (axe)" sobre o contêiner renderizado. `aria-label` no X coberto em "expõe nome acessível no botão de dispensar".
4. Supervisor vê o painel → `SecurityView.supervisor.test.tsx`: supervisor sem admin vê; admin vê; sem papéis não vê.
5. `zapp-verify . --rapido` verde → linha acima.

## O que NÃO fiz e por quê
- Captura claro/escuro (item 4 de "O QUE FAZER"): o repositório não tem projeto Playwright visual para o módulo de segurança (existem `talkx-visual.spec.ts` e `email-navy-visual.spec.ts`, presos ao domínio deles) e montar um harness novo é escopo de e2e (worker (testes)); um dev server autenticado ad-hoc é barrado pela R1. O visual não mudou: todas as classes/tokens usados (bg-card, border-l-warning, text-warning, border-l-yellow-500 etc.) já estavam no arquivo e no projeto — nenhuma cor/efeito novo.
