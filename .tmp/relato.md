Especialista: hugo

# Histórico de chamadas do contato: guarda de uuid e cancelamento da busca

## O que mudou e por quê
- `src/hooks/communication/useCalls.ts`: `getContactCalls` ganha `isValidUUID(...)` (novo helper exportado, mesmo padrão de `ehUuid` do sussurro) e passa o `AbortSignal` do chamador para a consulta (`.abortSignal(signal)`). Item 2 do cartão: id que não é uuid (link direto com JID) não vira consulta ao PostgREST — retorna lista vazia; e a busca que ficou para trás é cancelada, para a resposta velha não sobrescrever a nova. Quando a consulta mora numa query do React Query, o `signal` vem do `queryFn` (mesmo padrão de `useRateLimitLogs.abortSignal`).
- Caminho confirmado: o `getContactCalls` mora em `src/hooks/communication/useCalls.ts`, NÃO em `src/services/` (não existe cópia em services — `git grep getContactCalls` só aponta o hook e os testes).

## Prova
- vermelho ANTES: revertendo só o corpo de `getContactCalls` para a versão anterior (sem guarda e sem signal), `npx vitest run src/hooks/__tests__/useCalls.contato.test.ts` → `Test Files 1 failed (1); Tests 4 failed | 2 passed (6)` — falham "id não-uuid não chega ao banco", "liga o AbortSignal", "busca cancelada não devolve a resposta atrasada" e "signal já abortado nem consulta"; cada teste prende a linha que removi.
- verde DEPOIS: mesmo comando → `Test Files 1 passed (1); Tests 6 passed (6)`.
- Com os vizinhos de chamadas: `npx vitest run src/hooks/__tests__/useCalls.contato.test.ts src/hooks/__tests__/useCalls.test.ts src/components/calls/__tests__/TelefoniaView.painel.test.tsx src/components/calls/__tests__/calls-access.test.ts` → `Test Files 5 passed (5); Tests 39 passed | 2 todo (41)`.
- Verificação do cartão: `zapp-verify . --rapido` (rodada pelo fechar).

## Item 1 (erro de compra é visível) — já feito por cartão irmão, por isso não refiz
- Cartão irmão `t_8340c8d7` (iris), `estado: pronto` na fila do integrador (`~/hermes-workspaces/.v2-fila/2610130905f814.json`), branch `v2/busca-escape-curingas-erros-gravacao-2610130905f814`, commit `3310e20494`, altera `src/components/inbox/ContactPurchasesPanel.tsx`:
  `} else { // Sem isso a falha do insert era silenciosa: o diálogo fechava como se tivesse salvado. log.error('Falha ao registrar compra/proposta:', error); toast.error('Não foi possível registrar. Tente novamente.'); }`
  Cobri os 3 pontos do item 1: (a) erro de gravação vira `toast.error` pt-BR, (b) o diálogo só fecha no sucesso, então no erro o formulário mantém os dados digitados, (c) o sucesso já invalida a consulta (`contactPurchasesKey` + `contactCrm360Key`).
- Evidência lida no meu workspace: `git diff dia/2026-10-13..v2/busca-escape-curingas-erros-gravacao-2610130905f814 -- src/components/inbox/ContactPurchasesPanel.tsx` mostra exatamente o bloco `else` com `toast.error` acima (o cartão irmão nasceu do mesmo achado do doc 06 — PK-16 "feedback de erro no insert de compra").

## O que NÃO fiz e por quê
- Não toquei em `ContactPurchasesPanel.tsx` (componente, arquivo de outro cartão): o irmão `t_8340c8d7` já corrige ali o erro engolido e está pronto na fila; refazer duplicaria a correção e criaria conflito na integração. Por isso provei o item 1 pela branch do irmão, como o cartão manda.
- Não procurei um `createContactPurchase` para reescrever: ele não existe na V2 (`git grep createContactPurchase` não acha nada) — o insert de compra é inline no componente; o defeito apontado (erro sem aviso) é precisamente o que o irmão corrige.
