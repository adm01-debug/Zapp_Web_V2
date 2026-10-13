Especialista: iris

## O que mudou e por quê
- src/components/inbox/useGlobalSearchData.ts: `ilike('content', ...)` (linhas 119/121), `ilike('transcription', ...)` e o `.or()` de contato passam a escapar o termo com `escapeLikeWildcards` (o `.or()` mantém `escapeOrFilterValue`). Antes, `_` e `%` digitados viravam curinga do LIKE e a busca casava tudo.
- src/components/omnichannel/OmnichannelInbox.tsx: `searchConversations` troca a sanitização própria (que só apagava `%,()\`) por `escapeOrFilterValue(`%${escapeLikeWildcards(trimmed)}%`)` — termo literal e valor entre aspas, como o cartão pede.
- src/components/inbox/ContactPurchasesPanel.tsx: `addPurchase` ganha o `else` que faltava — `log.error` e `toast.error('Não foi possível registrar. Tente novamente.')`. Antes a falha do insert era silenciosa (o diálogo fechava como se tivesse salvado).

## Prova
- vermelho antes: com o código antigo, `useGlobalSearchData` chamava `ilike('content', '%a_b%')` (sem escape) e `searchConversations` montava `.or('name.ilike.%a_b%,...')`; os testes novos esperam `%a\_b%` / `name.ilike."%a\_b%"` e falham nesse estado.
- verde depois: `npx vitest run src/components/inbox/__tests__/useGlobalSearchData.curingas.test.tsx src/components/inbox/__tests__/ContactPurchasesPanel.erro-gravacao.test.tsx src/components/omnichannel/__tests__/OmnichannelInbox.test.tsx` → `Test Files 3 passed (3); Tests 52 passed (52)`.
- verificação do cartão: `zapp-verify . --rapido` (rodada pelo fechar).

## Testes
- src/components/inbox/__tests__/useGlobalSearchData.curingas.test.tsx (novo): captura as chamadas reais de `ilike`/`or` — `_` e `%` saem escapados no conteúdo e na transcrição, e a busca de contato sai com o valor entre aspas.
- src/components/inbox/__tests__/ContactPurchasesPanel.erro-gravacao.test.tsx (novo): insert com erro → `toast.error` + `log.error`, sem `toast.success`; insert ok → sucesso.
- src/components/omnichannel/__tests__/OmnichannelInbox.test.tsx: acrescenta os casos `a_b` e `50%` no `.or()` e atualiza as três asserções existentes para a forma entre aspas `name.ilike."%Zeca%"` (mesma força, só reflete o filtro correto).

## O que NÃO fiz e por quê
- Não toquei em lib/postgrestFilters.ts nem lib/emailThreadQuery.ts: já exportam `escapeOrFilterValue` e `escapeLikeWildcards`; o cartão só cita os componentes.
