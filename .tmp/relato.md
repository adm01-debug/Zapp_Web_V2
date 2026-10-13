Especialista: Íris (area-front-componentes)

## Como resolvi o motivo da retomada (conflito)
A ponta atual do workspace é dia/2026-10-13. Conferi o código ATUAL antes de mexer, conforme o cartão. O T75 já está na ponta pelo commit 0cfdeff5f3: item 1 (sem stagger no caminho do grid de KPIs), item 3 (fade de 150 ms do KPI sob useReducedMotion) e o whileTap/useReducedMotion do ActiveCallPanel. A ÚNICA parte do defeito ainda ausente era o pulso do item 2: `motion-safe:animate-pulse` no status em Tocando/Conectando. Corrigi só isso. Não fiz cherry-pick dos commits 5f82e8f053 / 6ec8aeacb (branch antiga): o conteúdo equivalente já entrou na ponta e trazê-los duplicaria o mesmo trecho.

## O que mudou e por quê
- src/components/calls/ActiveCallPanel.tsx: nova flag `pulsando` = (estado === 'ringing_out' || estado === 'connecting') e classe `motion-safe:animate-pulse` aplicada ao `tel-active-status` só nesses dois estados — fecha o item 2 do critério, com o gate de movimento no próprio Tailwind (o pulso é CSS, não framer-motion).
- src/components/calls/__tests__/ActiveCallPanel.test.tsx: novo `it.each` prova o pulso em ringing_out/connecting e a ausência dele em dialing, ringing_in e active, olhando a classe do elemento REAL que a tela pintou (sem mock de framer-motion neste arquivo).

## Prova
- Critério 1 (sem stagger no caminho do grid): `git grep -nE "staggerChildren" -- src/components/calls/CallsKpiGrid.tsx src/components/calls/CallKpiCard.tsx src/components/calls/ActiveCallPanel.tsx src/components/calls/TelefoniaView.tsx src/components/layout/PageHeader.tsx` → vazio (rc=1). O grid não usa SkeletonList nem PageTemplate: `git grep -nE "SkeletonList|PageTemplate" -- src/components/calls/CallsKpiGrid.tsx src/components/calls/TelefoniaView.tsx` → vazio (rc=1). Logo o 0.08 do SkeletonList e o 0.06 do PageTemplate não entram no caminho da Telefonia.
- Vermelho antes (sem a mudança no componente): `npx vitest run src/components/calls/__tests__/ActiveCallPanel.test.tsx` → `Test Files 1 failed (1); Tests 2 failed | 16 passed (18)`, com `AssertionError: expected 'text-sm font-medium text-muted-foregr…' to contain 'motion-safe:animate-pulse'` (falha nos casos ringing_out e connecting).
- Verde depois: `npx vitest run src/components/calls/__tests__/ActiveCallPanel.test.tsx` → `Test Files 1 passed (1); Tests 18 passed (18)`.
- T75 do módulo inteiro: `npx vitest run src/components/calls/__tests__/telefoniaMotion.test.tsx src/components/calls/__tests__/telefoniaContraste.test.tsx` → `Test Files 2 passed (2); Tests 31 passed (31)`.
- `zapp-verify . --rapido`: verde (verificação do fechar).

## Estados conferidos
- Todos os estados do painel seguem com rótulo próprio (dialing/ringing_out/ringing_in/connecting/active/...). O pulso aparece só em ringing_out e connecting; erro/carregando não se aplicam a este componente (painel de sessão, sem fetch).

## O que NÃO fiz e por quê
- Não trouxe os commits da branch antiga por cherry-pick: o equivalente já está na ponta (0cfdeff5f3); só faltava o pulso.
- Não toquei em SkeletonList.tsx nem em variants compartilhadas (fora da lista do cartão).
- Nenhum arquivo fora da lista "ARQUIVOS QUE PODE TOCAR" foi alterado.
