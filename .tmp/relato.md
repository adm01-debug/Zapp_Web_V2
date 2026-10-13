Especialista: hugo

# Compras do contato: erro de gravação visível; chamadas do contato: guarda de uuid e cancelamento

## O que mudou e por quê
- `src/hooks/crm/useContactPurchases.ts`: novo `useCreateContactPurchase` (mutation de escrita). No erro do insert: `log.error` + `toast.error('Não foi possível registrar. Tente novamente.')` e a mutation rejeita — assim quem chama só fecha/limpa o formulário no `onSuccess`, e no erro os dados digitados permanecem. No sucesso invalida `contactPurchasesKey` (lista do painel) e `contactCrm360Key` (card 360 do contato). Antes o insert morava inline no painel e a falha era silenciosa (o diálogo fechava como se tivesse salvado).
- `src/hooks/communication/useCalls.ts`: `getContactCalls` ganha `isValidUUID(...)` (helper exportado, mesmo padrão de `ehUuid` do sussurro) e passa o `AbortSignal` do chamador para a consulta (`.abortSignal(signal)`). Id que não é uuid (link direto com JID do roteador) não vira consulta ao PostgREST (retorna lista vazia) e a busca que ficou para trás é cancelada — quando a consulta mora numa query do React Query, o `signal` vem do `queryFn` (mesmo padrão de `useRateLimitLogs`).
- Caminho confirmado: `getContactCalls` mora em `src/hooks/communication/useCalls.ts`, não em `src/services/`.

## Prova
- Compras — vermelho antes: removendo do hook o `if (error) throw error` e o `onError`, `npx vitest run src/hooks/crm/__tests__/useContactPurchases.criar.test.tsx` → `Tests 1 failed` (o toast de erro não era chamado e a mutation não rejeitava). Verde depois, com o hook completo: `Test Files 1 passed (1); Tests 3 passed (3)`.
- Chamadas — vermelho antes: revertendo só o corpo de `getContactCalls` para o anterior (sem guarda, sem signal), `npx vitest run src/hooks/__tests__/useCalls.contato.test.ts` → `Tests 4 failed` (id não-uuid ia ao banco; o signal não ligava; a resposta atrasada voltava). Verde depois: `Test Files 1 passed (1); Tests 6 passed (6)`.
- Juntos com os vizinhos: `npx vitest run src/hooks/crm/__tests__/useContactPurchases.criar.test.tsx src/hooks/crm/__tests__/useContactPurchases.test.tsx src/hooks/__tests__/useCalls.contato.test.ts src/hooks/__tests__/useCalls.test.ts` → `Test Files 5 passed (5); Tests 18 passed (18)`.
- Verificação: `zapp-verify . --rapido` (rodada pelo fechar).

## Testes
- `src/hooks/crm/__tests__/useContactPurchases.criar.test.tsx` (novo): erro do insert → `toast.error` pt-BR + `log.error`, sem invalidar, e a mutation rejeita; sucesso → invalida as duas consultas e nenhum toast de erro; `profileId` ausente grava `created_by` nulo.
- `src/hooks/__tests__/useCalls.contato.test.ts` (novo): id inválido não consulta; id válido consulta `calls` com o `eq` correto; o `AbortSignal` chega ao builder; busca cancelada não devolve a resposta atrasada; signal já abortado nem consulta; `isValidUUID`.

## O que NÃO fiz e por quê
- Não toquei em `src/components/inbox/ContactPurchasesPanel.tsx`: o cartão autorizou `src/hooks/`, `src/services/` e testes. O painel ainda faz o insert inline; o cartão irmão `t_8340c8d7` (iris, estado `pronto` na fila do integrador) acrescenta ali exatamente o `toast.error`. Meu hook é a API de escrita equivalente — o comportamento de erro visível é o mesmo.
