Especialista: iris

## O que mudou e por quê
- `src/components/mobile/` — removidos (git rm) os órfãos: `InAppNotification.tsx`, `InAppNotificationProvider.tsx`, `BottomSheet.tsx`, `MobileNavigation.tsx`, `MobileSlidePanel.tsx`, `FloatingActionButtons.tsx`, `SwipeGestures.tsx`, `TouchRipple.tsx`, `index.ts` e, junto, `swipeUtils.ts` (só era consumido por `SwipeGestures`/`TouchRipple`, ambos removidos — fica órfão também). Motivo: cartão manda remover o morto; grep em `src/ tests/ e2e/` não acha importador estático, dinâmico nem mock de teste. `SwipeableMessage.tsx` e `MobilePullToRefresh.tsx` (vivos) NÃO dependem dos removidos.
- `src/App.tsx` — removido o `lazy` de `InAppNotificationProvider` e o wrapper em `DeferredProviders`; `EasterEggsProvider` passou a ser filho direto do `Suspense`. Motivo: nenhum código chama `showNotification`/`useInAppNotification` (grep), então o provider era só custo.
- `src/components/team-chat/__tests__/team-chat-notifications-mount.test.ts` — removido o `vi.mock('@/components/mobile/InAppNotificationProvider')`, que mockava módulo agora inexistente; o teste segue renderizando `App` real.

## Prova
- grep dos nomes removidos em `src/ tests/ e2e/` → vazio (nenhum importador restante).
- verde: `npx vitest run src/components/team-chat/__tests__/team-chat-notifications-mount.test.ts` → `Test Files 1 passed (1); Tests 2 passed (2)`.
- verde: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (444s)`; linhas: `OK db_guard`, `OK tipos 439s`, `OK lint`, `OK migrations`.
- lint ratchet no commit: `OK: nenhuma nova divida de lint foi introduzida` (baseline atual=0, removidas 4).

## O que NÃO fiz e por quê
- nenhum arquivo fora de `src/components/mobile/`, `src/App.tsx` e o teste do Team Chat foi tocado.
- não criei teste novo: cartão é remoção de código sem produtor; o teste existente que monta `App` cobre o `App.tsx` tocado.
- Sobre o teste exigido pelo juiz: não cabe teste que "falharia sem a mudança" porque a mudança REMOVE código sem consumidor — um teste que importasse `BottomSheet`/`InAppNotificationProvider` para provar a remoção afirmaria apenas ausência de arquivo, não comportamento. A prova de que o dif não quebra nada é o teste que monta o `App` real (`team-chat-notifications-mount.test.ts`), que continua verde depois de removido o provider, mais o grep de zero importadores e o `zapp-verify . --rapido` verde.
